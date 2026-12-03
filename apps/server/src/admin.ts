import type {FastifyInstance,FastifyRequest,FastifyReply} from 'fastify';
import {transaction,type Db,type Tx} from './db.ts';
import {canManage,validReason,type AdminScope} from '../../../packages/game-core/src/admin.ts';
import {levelFor} from '../../../packages/game-core/src/progression.ts';
import {seasonFor,seasonWindow} from '../../../packages/game-core/src/season.ts';
import {seasonClock} from './season-activity.ts';
import {closeOld} from './season.ts';
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export async function adminScope(tx:Tx,id:string):Promise<AdminScope|null>{
 const r=(await tx.query("SELECT u.role,s.scope FROM er.users u LEFT JOIN er.admin_staff s ON s.user_id=u.id WHERE u.id=$1 AND u.status='active'",[id])).rows[0];return !r?null:r.role==='admin'?'owner':r.scope??null;
}
export async function adminLock(tx:Tx){await tx.query('SELECT pg_advisory_xact_lock(874312)');}
export function installAdmin(api:FastifyInstance,db:Db|undefined,auth:(req:FastifyRequest,tx?:Tx)=>Promise<{id:string}|null>,sessionHash:(req:FastifyRequest)=>string|null){
 const limits=new Map<string,{n:number;until:number}>();
 async function route(req:FastifyRequest,reply:FastifyReply,action:Parameters<typeof canManage>[1],work:(tx:Tx,id:string,scope:AdminScope)=>Promise<{status?:number;body:unknown}>){
  const u=await auth(req);if(!u)return reply.code(401).send({error:'UNAUTHORIZED'});
  const t=Date.now();for(const [k,b] of limits)if(b.until<=t)limits.delete(k);let b=limits.get(u.id);if(!b){if(limits.size>=50)return reply.code(429).send({error:'TRY_LATER'});b={n:0,until:t+10000};limits.set(u.id,b);}if(++b.n>30)return reply.code(429).send({error:'TRY_LATER'});
  const result=await transaction(db!,async tx=>{
   await adminLock(tx);const fresh=await auth(req,tx);
   if(!fresh||fresh.id!==u.id)return {status:401,body:{error:'UNAUTHORIZED'}};
   const scope=await adminScope(tx,fresh.id);
   if(!scope||!canManage(scope,action))return {status:403,body:{error:'FORBIDDEN'}};
   return work(tx,u.id,scope);
  });return reply.code(result.status??200).send(result.body);
 }
 api.get('/admin/access',(req,reply)=>route(req,reply,'overview',async(_tx,_id,scope)=>({body:{scope}})));
 api.get('/admin/overview',(req,reply)=>route(req,reply,'overview',async(tx,_id,scope)=>{
  const row=(await tx.query(`SELECT
   (SELECT used FROM er.account_capacity WHERE id=1) AS used,
   (SELECT count(*)::int FROM er.users WHERE status='active') AS active,
   (SELECT count(*)::int FROM er.users WHERE status='suspended') AS suspended,
   (SELECT count(*)::int FROM er.characters) AS characters,
   (SELECT count(DISTINCT s.user_id)::int FROM er.sessions s JOIN er.users u ON u.id=s.user_id WHERE s.revoked_at IS NULL AND s.expires_at>now() AND u.status='active') AS valid_sessions,
   (SELECT max(version) FROM er.schema_migrations) AS schema,
   (SELECT COALESCE(sum(gold),0)::text FROM er.progression) AS wallet_gold,
   (SELECT COALESCE(sum(price),0)::text FROM er.market_orders WHERE status='open' AND (kind='buy' OR kind='auction' AND bidder_id IS NOT NULL)) AS escrow_gold,
   (SELECT COALESCE(sum(amount),0)::text FROM er.market_gold WHERE claimed_at IS NULL) AS pending_gold,
   (SELECT COALESCE(sum(price),0)::text FROM er.market_trades WHERE created_at>=now()-interval '24 hours') AS volume_24h,
   (SELECT COALESCE(sum(tax),0)::text FROM er.market_trades) AS tax_total,
   (SELECT count(*)::int FROM er.inventory_gear) AS gear,
   (SELECT count(*)::int FROM er.market_assets) AS escrow_assets,
   (SELECT count(*)::int FROM er.market_orders WHERE status='open') AS orders,
   (SELECT count(*)::int FROM er.market_trades WHERE created_at>=now()-interval '24 hours') AS trades_24h,
   (SELECT count(*)::int FROM er.reward_ledger WHERE created_at>=now()-interval '24 hours') AS rewards_24h,
   (SELECT count(*)::int FROM er.progress_battles WHERE active) AS active_battles,
   (SELECT count(*)::int FROM er.idle_runs WHERE claimed_at IS NULL) AS idle_runs,
   (SELECT count(*)::int FROM er.pvp_matches WHERE active) AS pvp_active,
   (SELECT count(*)::int FROM er.pvp_matches WHERE completed_at>=now()-interval '24 hours') AS pvp_24h,
   (SELECT count(*)::int FROM er.boss_clears WHERE cleared_at>=now()-interval '24 hours') AS bosses_24h,
   (SELECT count(*)::int FROM er.tower_clears WHERE cleared_at>=now()-interval '24 hours') AS floors_24h,
   (SELECT count(*)::int FROM er.invites WHERE redeemed_at IS NULL AND revoked_at IS NULL AND expires_at>now()) AS invites,
   (SELECT count(*)::int FROM er.season_archives) AS archived_seasons,
   (SELECT anchor_ms FROM er.season_clock WHERE id=1) AS anchor,
   floor(extract(epoch FROM now())*1000)::bigint AS ms`)).rows[0];
  const {anchor,ms,...metrics}=row;const now=Number(ms),window=seasonWindow(Number(anchor),seasonFor(Number(anchor),Math.max(Number(anchor),now)));
  const season=(await tx.query('SELECT COALESCE((SELECT hp FROM er.season_boss WHERE season=$1),3600) AS hp,(SELECT count(*)::int FROM er.season_scores WHERE season=$1 AND points>0) AS participants,(SELECT count(*)::int FROM er.season_raids WHERE season=$1 AND active AND deadline>now()) AS raids',[window.id])).rows[0];
  // Signals are aggregate counts, not accusations; no automatic sanctions.
  const signals=(await tx.query(`SELECT
   (SELECT count(*)::int FROM er.market_orders WHERE status='open' AND kind='auction' AND end_at<=now()) AS overdue_auctions,
   (SELECT count(*)::int FROM er.pvp_matches WHERE active AND deadline<=now()) AS overdue_pvp,
   (SELECT count(*)::int FROM (SELECT LEAST(seller_id,buyer_id),GREATEST(seller_id,buyer_id) FROM er.market_trades WHERE created_at>=now()-interval '24 hours' GROUP BY 1,2 HAVING count(*)>=5) q) AS repeated_trade_pairs,
   (SELECT count(*)::int FROM (SELECT character_id FROM er.reward_ledger WHERE created_at>=now()-interval '1 hour' GROUP BY character_id HAVING count(*)>=100) q) AS high_reward_rate,
   (SELECT count(*)::int FROM er.inventory_gear g JOIN er.market_assets a ON a.id=g.id) AS duplicate_asset_ids,
   (SELECT count(*)::int FROM er.market_orders o LEFT JOIN er.market_assets a ON a.id=o.asset_id WHERE o.status='open' AND o.kind<>'buy' AND (a.id IS NULL OR a.ready OR a.character_id<>o.owner_id)) AS escrow_mismatch`)).rows[0];
  return {body:{scope,asOf:now,capacity:50,metrics,season:{...window,...season},signals}};
 }));
 api.get('/admin/players',(req,reply)=>route(req,reply,'players',async(tx)=>({body:{rows:(await tx.query(`SELECT u.id,u.username,u.role,u.status,u.slot,u.created_at,s.scope,c.id AS character_id,c.name,c.class_id,COALESCE(p.exp,c.exp) AS exp FROM er.users u LEFT JOIN er.admin_staff s ON s.user_id=u.id LEFT JOIN er.characters c ON c.owner_id=u.id LEFT JOIN er.progression p ON p.character_id=c.id ORDER BY u.slot LIMIT 50`)).rows.map(({exp,...r})=>({...r,level:exp===null?null:levelFor(Number(exp))}))}})));
 api.get('/admin/invites',(req,reply)=>route(req,reply,'invites',async(tx)=>({body:{rows:(await tx.query("SELECT id,created_at,expires_at,CASE WHEN redeemed_at IS NOT NULL THEN 'redeemed' WHEN revoked_at IS NOT NULL THEN 'revoked' WHEN expires_at<=now() THEN 'expired' ELSE 'available' END AS status FROM er.invites ORDER BY created_at DESC,id LIMIT 100")).rows}})));
 api.get('/admin/audit',(req,reply)=>route(req,reply,'audit',async(tx)=>{
  const q=req.query as Record<string,unknown>;if(Object.keys(q).some(k=>k!=='before')||(q.before!==undefined&&(typeof q.before!=='string'||!(/^[1-9][0-9]{0,18}$/).test(q.before)||BigInt(q.before)>9223372036854775807n)))return {status:400,body:{error:'INVALID_INPUT'}};
  const rows=(await tx.query('SELECT id::text,actor_id,action,target_id,created_at,detail FROM er.audit_events WHERE ($1::bigint IS NULL OR id<$1::bigint) ORDER BY er.audit_events.id DESC LIMIT 51',[q.before??null])).rows;return {body:{rows:rows.slice(0,50),next:rows.length>50?rows[49].id:null}};
 }));
 for(const action of ['status','staff'] as const)api.post('/admin/players/:id/'+action,(req,reply)=>route(req,reply,action,async(tx)=>{
  const target=(req.params as {id?:unknown}).id,v=req.body&&typeof req.body==='object'&&!Array.isArray(req.body)?req.body as Record<string,unknown>:{};
  const value=v.value,reason=v.reason;
  const op=action==='status'?value==='suspended'?'suspend':value==='active'?'restore':null:value==='none'?'remove':value==='moderator'||value==='auditor'?'grant':null;
  if(!uuid(target)||Object.keys(v).length!==2||!op||!validReason(op,reason))return {status:400,body:{error:'INVALID_INPUT'}};
  // Finalize elapsed seasons before moderation changes archive eligibility.
  if(action==='status')await closeOld(tx,await seasonClock(tx));
  const result=(await tx.query('SELECT er.admin_change($1,$2,$3,$4,$5) AS code',[sessionHash(req),target,action,value,reason])).rows[0].code;
  return result==='OK'||result==='UNCHANGED'?{body:{ok:true,changed:result==='OK'}}:{status:result==='NOT_FOUND'?404:result==='INVALID_INPUT'?400:403,body:{error:result}};
 }));
}
