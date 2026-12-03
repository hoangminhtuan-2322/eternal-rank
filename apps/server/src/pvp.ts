import {randomInt} from 'node:crypto';
import type {FastifyInstance,FastifyRequest,FastifyReply} from 'fastify';
import {transaction,type Db,type Tx} from './db.ts';
import {isMode,isTactic,fighter,createDuel,advanceDuel,chooseDefense,ratingDelta,canUse,DAILY_CAP,RATING_WINDOW,MATCH_MS,modes,type Mode,type Duel,type Tactic} from '../../../packages/game-core/src/pvp.ts';
import {isHero,isWeapon,type WeaponId} from '../../../packages/game-core/src/combat.ts';
import {combatBonuses,initialProgress,type Progress} from '../../../packages/game-core/src/progression.ts';
import {equipmentBonuses,type Gear} from '../../../packages/game-core/src/economy.ts';
import {periodFor} from '../../../packages/game-core/src/quest-tower.ts';
class Problem extends Error{readonly code:string;readonly status:number;constructor(code:string,status=409){super(code);this.code=code;this.status=status;}}
const body=(r:FastifyRequest)=>r.body&&typeof r.body==='object'&&!Array.isArray(r.body)?r.body as Record<string,unknown>:{};
const exact=(b:Record<string,unknown>,keys:string[])=>Object.keys(b).length===keys.length&&keys.every(k=>Object.hasOwn(b,k));
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
type Match={id:string;request_id:string;challenger:string;defender:string;mode:Mode;weapon:WeaponId;state:Duel;defense_tactic:Tactic;challenger_rating:number;defender_rating:number;active:boolean;deadline:Date;created_at:Date;receipt:unknown};
const view=(m:Match,id:string)=>({id:m.id,role:m.challenger===id?'challenger':'defender',mode:m.mode,active:m.active,deadline:m.deadline,createdAt:m.created_at,state:m.state,receipt:m.receipt});
async function snapshot(tx:Tx,id:string,mode:Mode,weapon:WeaponId){
 const r=(await tx.query("SELECT c.name,c.class_id,p.*,COALESCE((SELECT jsonb_agg(jsonb_build_object('id',g.id,'item_id',g.item_id,'slot',g.slot,'upgrade',g.upgrade,'equipped',g.equipped)) FROM er.inventory_gear g WHERE g.character_id=c.id AND g.equipped),'[]'::jsonb) AS gear FROM er.characters c JOIN er.users u ON u.id=c.owner_id LEFT JOIN er.progression p ON p.character_id=c.id WHERE c.id=$1 AND u.status='active'",[id])).rows[0];
 if(!r||!isHero(r.class_id))throw new Problem('OPPONENT_UNAVAILABLE');
 const p:Progress=r.character_id?{exp:Number(r.exp),gold:Number(r.gold),attrs:r.attrs,classXp:r.class_xp,weaponXp:r.weapon_xp,skillXp:r.skill_xp,realm:r.realm,rebirth:r.rebirth,unlocked:r.unlocked}:initialProgress();
 const b=combatBonuses(p,weapon),g=equipmentBonuses(r.gear as Gear[],weapon);
 for(const k of ['hp','mana','attack','skill','armor','resist'] as const)b[k]+=g[k];
 return fighter(mode,r.name,r.class_id,weapon,b);
}
async function saveMatch(tx:Tx,m:Match,s:Duel){
 if(s.result==='active')return (await tx.query('UPDATE er.pvp_matches SET state=$2 WHERE id=$1 AND active RETURNING *',[m.id,JSON.stringify(s)])).rows[0] as Match;
 const delta=ratingDelta(m.challenger_rating,m.defender_rating,s.result);
 const receipt={result:s.result,challengerBefore:m.challenger_rating,defenderBefore:m.defender_rating,challengerAfter:m.challenger_rating+delta.a,defenderAfter:m.defender_rating+delta.b,challengerDelta:delta.a,defenderDelta:delta.b};
 for(const [id,before,after] of [[m.challenger,m.challenger_rating,receipt.challengerAfter],[m.defender,m.defender_rating,receipt.defenderAfter]] as const){
  const r=await tx.query('UPDATE er.pvp_profiles SET rating=$4 WHERE character_id=$1 AND mode=$2 AND rating=$3',[id,m.mode,before,after]);if(r.rowCount!==1)throw Error('Rating snapshot conflict');
 }
 const r=await tx.query('UPDATE er.pvp_matches SET state=$2,active=false,completed_at=clock_timestamp(),receipt=$3 WHERE id=$1 AND active RETURNING *',[m.id,JSON.stringify(s),JSON.stringify(receipt)]);if(r.rowCount!==1)throw Error('Match already completed');return r.rows[0] as Match;
}
async function expire(tx:Tx,now:number){const rows=(await tx.query('SELECT * FROM er.pvp_matches WHERE active AND deadline<=to_timestamp($1::double precision/1000) ORDER BY id',[now])).rows as Match[];for(const m of rows)await saveMatch(tx,m,{...m.state,result:'expired'});}
async function active(tx:Tx,id:string){return (await tx.query('SELECT * FROM er.pvp_matches WHERE active AND (challenger=$1 OR defender=$1) LIMIT 1',[id])).rows[0] as Match|undefined;}
export function installPvp(api:FastifyInstance,db:Db|undefined,auth:(req:FastifyRequest)=>Promise<{id:string}|null>){
 const limits=new Map<string,{count:number;until:number}>();
 async function route(req:FastifyRequest,reply:FastifyReply,work:(tx:Tx,id:string,now:number)=>Promise<unknown>){
  const user=await auth(req);if(!user)return reply.code(401).send({error:'UNAUTHORIZED'});
  const time=Date.now();for(const [k,v] of limits)if(v.until<=time)limits.delete(k);let b=limits.get(user.id);if(!b){if(limits.size>=50)return reply.code(429).send({error:'TRY_LATER'});b={count:0,until:time+10000};limits.set(user.id,b);}if(++b.count>45)return reply.code(429).send({error:'TRY_LATER'});
  try{const result=await transaction<{ok:true;value:unknown}|{ok:false;code:string;status:number}>(db!,async tx=>{
   // Single short transaction lock for the 50-account private arena. No network or sleeps inside.
   await tx.query('SELECT pg_advisory_xact_lock(874309)');
   const c=(await tx.query("SELECT c.id FROM er.characters c JOIN er.users u ON u.id=c.owner_id WHERE c.owner_id=$1 AND u.status='active'",[user.id])).rows[0];if(!c)throw new Problem('CHARACTER_REQUIRED');
   const now=Number((await tx.query('SELECT floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS ms')).rows[0].ms);
   await expire(tx,now);
   // Commit expiry independently of ordinary request rejection (no partial command changes).
   await tx.query('SAVEPOINT pvp_command');
   try{return {ok:true,value:await work(tx,c.id,now)};}catch(e){if(!(e instanceof Problem))throw e;await tx.query('ROLLBACK TO SAVEPOINT pvp_command');return {ok:false,code:e.code,status:e.status};}
  });return result.ok?result.value:reply.code(result.status).send({error:result.code});}catch(e){if(e instanceof Problem)return reply.code(e.status).send({error:e.code});throw e;}
 }
 api.get('/pvp',(req,reply)=>route(req,reply,async(tx,id)=>{
  const rows=(await tx.query('SELECT mode,enabled,weapon,tactic,rating FROM er.pvp_profiles WHERE character_id=$1',[id])).rows;
  const m=await active(tx,id);
  const history=(await tx.query('SELECT * FROM er.pvp_matches WHERE NOT active AND (challenger=$1 OR defender=$1) ORDER BY created_at DESC,id DESC LIMIT 20',[id])).rows as Match[];
  return {profiles:modes.map(mode=>rows.find(r=>r.mode===mode)??{mode,enabled:false,weapon:'sword',tactic:'attack',rating:1000}),active:m?view(m,id):null,history:history.map(h=>({id:h.id,mode:h.mode,role:h.challenger===id?'challenger':'defender',opponent:h.challenger===id?h.state.b.name:h.state.a.name,result:h.state.result,receipt:h.receipt,createdAt:h.created_at})),dailyCap:DAILY_CAP,ratingWindow:RATING_WINDOW};
 }));
 api.post('/pvp/profile',(req,reply)=>route(req,reply,async(tx,id)=>{
  const v=body(req);if(!exact(v,['mode','enabled','weapon','tactic'])||!isMode(v.mode)||typeof v.enabled!=='boolean'||!isWeapon(v.weapon)||!isTactic(v.tactic))throw new Problem('INVALID_INPUT',400);
  if(await active(tx,id))throw new Problem('MATCH_ACTIVE');
  const p=(await tx.query('INSERT INTO er.pvp_profiles(character_id,mode,enabled,weapon,tactic) VALUES($1,$2,$3,$4,$5) ON CONFLICT(character_id,mode) DO UPDATE SET enabled=EXCLUDED.enabled,weapon=EXCLUDED.weapon,tactic=EXCLUDED.tactic RETURNING mode,enabled,weapon,tactic,rating',[id,v.mode,v.enabled,v.weapon,v.tactic])).rows[0];return p;
 }));
 api.post('/pvp/start',(req,reply)=>route(req,reply,async(tx,id,now)=>{
  const v=body(req);if(!exact(v,['requestId','mode','weapon'])||!uuid(v.requestId)||!isMode(v.mode)||!isWeapon(v.weapon))throw new Problem('INVALID_INPUT',400);
  const old=(await tx.query('SELECT * FROM er.pvp_matches WHERE challenger=$1 AND request_id=$2',[id,v.requestId])).rows[0] as Match|undefined;
  if(old){if(old.mode!==v.mode||old.weapon!==v.weapon)throw new Problem('REQUEST_CONFLICT');return view(old,id);}
  if(await active(tx,id))throw new Problem('MATCH_ACTIVE');
  const p=(await tx.query('SELECT * FROM er.pvp_profiles WHERE character_id=$1 AND mode=$2 AND enabled',[id,v.mode])).rows[0];if(!p)throw new Problem('OPT_IN_REQUIRED');
  const day=periodFor('day',now);
  const count=Number((await tx.query('SELECT count(*)::int n FROM er.pvp_matches WHERE day=$2 AND (challenger=$1 OR defender=$1)',[id,day])).rows[0].n);if(count>=DAILY_CAP)throw new Problem('DAILY_CAP');
  const candidates=(await tx.query("SELECT p.* FROM er.pvp_profiles p JOIN er.characters c ON c.id=p.character_id JOIN er.users u ON u.id=c.owner_id WHERE p.enabled AND p.mode=$2 AND p.character_id<>$1 AND u.status='active' AND abs(p.rating-$3)<=$4 AND NOT EXISTS(SELECT 1 FROM er.pvp_matches m WHERE m.active AND (m.challenger=p.character_id OR m.defender=p.character_id)) AND NOT EXISTS(SELECT 1 FROM er.pvp_matches m WHERE m.day=$5 AND m.mode=$2 AND LEAST(m.challenger,m.defender)=LEAST($1::uuid,p.character_id) AND GREATEST(m.challenger,m.defender)=GREATEST($1::uuid,p.character_id)) AND (SELECT count(*) FROM er.pvp_matches m WHERE m.day=$5 AND (m.challenger=p.character_id OR m.defender=p.character_id))<$6 ORDER BY abs(p.rating-$3),p.character_id LIMIT 49",[id,v.mode,p.rating,RATING_WINDOW,day,DAILY_CAP])).rows;
  if(!candidates.length)throw new Problem('NO_OPPONENT');
  const gap=Math.abs(candidates[0].rating-p.rating),near=candidates.filter(c=>Math.abs(c.rating-p.rating)===gap),op=near[randomInt(near.length)];
  const a=await snapshot(tx,id,v.mode,v.weapon),b=await snapshot(tx,op.character_id,v.mode,op.weapon),s=createDuel(v.mode,a,b);
  const m=(await tx.query('INSERT INTO er.pvp_matches(request_id,challenger,defender,mode,weapon,day,state,defense_tactic,challenger_rating,defender_rating,deadline) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,to_timestamp($11::double precision/1000)) RETURNING *',[v.requestId,id,op.character_id,v.mode,v.weapon,day,JSON.stringify(s),op.tactic,p.rating,op.rating,now+MATCH_MS])).rows[0] as Match;return view(m,id);
 }));
 api.get('/pvp/match/:id',(req,reply)=>route(req,reply,async(tx,id)=>{
  const match=(req.params as {id:unknown}).id;if(!uuid(match))throw new Problem('INVALID_INPUT',400);
  const m=(await tx.query('SELECT * FROM er.pvp_matches WHERE id=$1 AND (challenger=$2 OR defender=$2)',[match,id])).rows[0] as Match|undefined;if(!m)throw new Problem('MATCH_NOT_FOUND',404);return view(m,id);
 }));
 for(const kind of ['action','abandon'] as const)api.post('/pvp/'+kind,(req,reply)=>route(req,reply,async(tx,id)=>{
  const v=body(req);if(!exact(v,kind==='action'?['id','seq','action']:['id'])||!uuid(v.id)||kind==='action'&&(!isTactic(v.action)||typeof v.seq!=='number'||!Number.isSafeInteger(v.seq)||v.seq<1))throw new Problem('INVALID_INPUT',400);
  const m=(await tx.query('SELECT * FROM er.pvp_matches WHERE id=$1 AND challenger=$2',[v.id,id])).rows[0] as Match|undefined;if(!m)throw new Problem('MATCH_NOT_FOUND',404);
  if(!m.active)return view(m,id);
  if(kind==='abandon')return view(await saveMatch(tx,m,{...m.state,result:'abandoned'}),id);
  const last=m.state.frames.at(-1);if(v.seq===m.state.round&&last?.action===v.action)return view(m,id);
  if(v.seq!==m.state.round+1)throw new Problem('STALE_ACTION');
  if(!isTactic(v.action)||!canUse(m.state.left,v.action))throw new Problem('SKILL_UNAVAILABLE');
  const next=advanceDuel(m.state,v.action,chooseDefense(m.state.right,m.defense_tactic,randomInt(100)));if(!next)throw Error('Invalid server duel state');
  return view(await saveMatch(tx,m,next),id);
 }));
}
