import type {FastifyInstance,FastifyRequest,FastifyReply} from 'fastify';
import {transaction,type Db,type Tx} from './db.ts';
import {gearSelect} from './leaderboard-peaks.ts';
import {boards,boardById,rankRows,publicPower,publicLevel,progressFromRow,type BoardId,type RankedInput} from '../../../packages/game-core/src/leaderboard.ts';
import {periodFor,WEEK} from '../../../packages/game-core/src/quest-tower.ts';
import type {Gear} from '../../../packages/game-core/src/economy.ts';
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
type Player={id:string;name:string;classId:string;level:number;exp:number;power:number;realm:number;rebirth:number;tower:number;towerMs:number;boss:number;pvpPower:number|null;pvpBalanced:number|null;equipment:{itemId:string;upgrade:number;slot:string}[]};
type MetricRow={character_id:string;metric:BoardId;period:string;score:string;tie:string};
type Period='all'|'week';
async function players(tx:Tx):Promise<Player[]>{
 const rows=(await tx.query(`SELECT c.id,c.name,c.class_id,p.*, ${gearSelect} AS gear,
 COALESCE(t.floor,0) AS tower,COALESCE(t.ms,0) AS tower_ms,COALESCE(b.n,0) AS boss,
 pp.rating AS pvp_power,pb.rating AS pvp_balanced
 FROM er.characters c JOIN er.users u ON u.id=c.owner_id AND u.status='active'
 LEFT JOIN er.progression p ON p.character_id=c.id
 LEFT JOIN (SELECT character_id,max(floor) AS floor,sum(elapsed_ms) AS ms FROM er.tower_clears GROUP BY character_id) t ON t.character_id=c.id
 LEFT JOIN (SELECT character_id,count(*) AS n FROM er.boss_clears GROUP BY character_id) b ON b.character_id=c.id
 LEFT JOIN er.pvp_profiles pp ON pp.character_id=c.id AND pp.mode='power'
 AND EXISTS(SELECT 1 FROM er.pvp_matches m WHERE NOT m.active AND m.mode='power' AND (m.challenger=c.id OR m.defender=c.id))
 LEFT JOIN er.pvp_profiles pb ON pb.character_id=c.id AND pb.mode='balanced'
 AND EXISTS(SELECT 1 FROM er.pvp_matches m WHERE NOT m.active AND m.mode='balanced' AND (m.challenger=c.id OR m.defender=c.id))
 ORDER BY c.id LIMIT 50`)).rows;
 return rows.map(r=>{const p=progressFromRow(r),gear=r.gear as Gear[];return {id:r.id,name:r.name,classId:r.class_id,level:publicLevel(p),exp:p.exp,power:publicPower(p,gear),realm:p.realm,rebirth:p.rebirth,tower:Number(r.tower),towerMs:Number(r.tower_ms),boss:Number(r.boss),pvpPower:r.pvp_power,pvpBalanced:r.pvp_balanced,equipment:gear.map(g=>({itemId:g.item_id,upgrade:g.upgrade,slot:g.slot}))};});
}
async function weekly(tx:Tx,from:number,to:number):Promise<MetricRow[]>{
 // Each row is an authoritative completed event, grouped by its server UTC week.
 const w=(column:string)=>"((extract(epoch FROM date_trunc('week',"+column+" AT TIME ZONE 'UTC'))*1000)::bigint)";
 const range=(column:string)=>column+">=to_timestamp($1::double precision/1000) AND "+column+"<to_timestamp($2::double precision/1000)";
 const sql=`
 SELECT character_id,'level' AS metric,${w('created_at')} AS period,sum((reward->>'exp')::numeric)::text AS score,'0' AS tie
 FROM er.reward_ledger WHERE ${range('created_at')} GROUP BY character_id,period HAVING sum((reward->>'exp')::numeric)>0
 UNION ALL SELECT character_id,'power',period,score::text,'0' FROM er.leaderboard_peaks WHERE metric='power' AND period>=$1 AND period<$2
 UNION ALL SELECT character_id,'tower',${w('cleared_at')},count(*)::text,sum(elapsed_ms)::text FROM er.tower_clears WHERE ${range('cleared_at')} GROUP BY character_id,3
 UNION ALL SELECT character_id,'boss',${w('cleared_at')},count(*)::text,'0' FROM er.boss_clears WHERE ${range('cleared_at')} GROUP BY character_id,3
 UNION ALL SELECT character_id,'pvp_'||mode,period,sum(delta)::text,'0' FROM (
 SELECT challenger AS character_id,mode,${w('completed_at')} AS period,(receipt->>'challengerDelta')::int AS delta FROM er.pvp_matches WHERE NOT active AND ${range('completed_at')}
 UNION ALL SELECT defender,mode,${w('completed_at')},(receipt->>'defenderDelta')::int FROM er.pvp_matches WHERE NOT active AND ${range('completed_at')}
 ) p GROUP BY character_id,mode,period`;
 return (await tx.query(sql,[from,to])).rows;
}
const identity=(p:Player)=>({id:p.id,name:p.name,classId:p.classId});
function allRows(ps:Player[],id:BoardId):RankedInput[]{
 return ps.flatMap(p=>{
  const score=id==='level'?p.level:id==='power'?p.power:id==='tower'?p.tower:id==='boss'?p.boss:id==='pvp_power'?p.pvpPower:p.pvpBalanced;
  if(score===null||((id==='tower'||id==='boss')&&score===0))return [];
  return [{...identity(p),score,tie:id==='tower'?p.towerMs:id==='level'?-p.exp:0}];
 });
}
function weekRows(ps:Player[],data:MetricRow[],id:BoardId,period:number):RankedInput[]{
 const map=new Map(ps.map(p=>[p.id,p]));
 return data.flatMap(r=>{const p=map.get(r.character_id);return p&&r.metric===id&&Number(r.period)===period?[{...identity(p),score:Number(r.score),tie:Number(r.tie)}]:[];});
}
const ranked=(rows:RankedInput[])=>rankRows(rows).map(({tie,...r})=>({...r,...(tie>0?{timeMs:tie}:{})}));
export function installLeaderboard(api:FastifyInstance,db:Db|undefined,auth:(req:FastifyRequest)=>Promise<{id:string}|null>){
 const limits=new Map<string,{n:number;until:number}>();
 async function route(req:FastifyRequest,reply:FastifyReply,work:(tx:Tx,viewer:string,now:number)=>Promise<unknown>){
  reply.header('Cache-Control','no-store');const u=await auth(req);if(!u)return reply.code(401).send({error:'UNAUTHORIZED'});
  const t=Date.now();for(const [key,b] of limits)if(b.until<=t)limits.delete(key);let b=limits.get(u.id);if(!b){if(limits.size>=50)return reply.code(429).send({error:'TRY_LATER'});b={n:0,until:t+10000};limits.set(u.id,b);}if(++b.n>30)return reply.code(429).send({error:'TRY_LATER'});
  const result=await transaction(db!,async tx=>{
   await tx.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
   const c=(await tx.query("SELECT c.id FROM er.characters c JOIN er.users u ON u.id=c.owner_id AND u.status='active' WHERE c.owner_id=$1",[u.id])).rows[0];
   if(!c)return {status:409,body:{error:'CHARACTER_REQUIRED'}};
   const now=Number((await tx.query('SELECT floor(extract(epoch FROM transaction_timestamp())*1000)::bigint AS ms')).rows[0].ms);
   return {status:200,body:await work(tx,c.id,now)};
  });
  if(result.body===null)return reply.code(404).send({error:'CHARACTER_NOT_FOUND'});
  return reply.code(result.status).send(result.body);
 }
 api.get('/leaderboard',(req,reply)=>{
  const q=req.query as Record<string,unknown>,board=boardById(q.board??'level'),period=q.period??'all';
  if(!board||(period!=='all'&&period!=='week')||Object.keys(q).some(k=>k!=='board'&&k!=='period'))return reply.code(400).send({error:'INVALID_INPUT'});
  return route(req,reply,async(tx,viewer,now)=>{
   const start=periodFor('week',now),ps=await players(tx),rows=period==='all'?allRows(ps,board.id):weekRows(ps,await weekly(tx,start,start+WEEK),board.id,start);
   const results=ranked(rows);return {board:board.id,period:period as Period,weekStart:start,weekEnd:start+WEEK,asOf:now,viewerRank:results.find(r=>r.id===viewer)?.rank??null,rows:results};
  });
 });
 api.get('/leaderboard/profile/:id',(req,reply)=>{
  const {id} =req.params as {id:unknown};if(!uuid(id))return reply.code(400).send({error:'INVALID_INPUT'});
  return route(req,reply,async(tx,_viewer,now)=>{
   const ps=await players(tx),p=ps.find(p=>p.id===id.toLowerCase());
   if(!p)return null;
   const start=periodFor('week',now),data=await weekly(tx,start,start+WEEK);
   // Deliberate allowlist; no account identifiers, inventory IDs, Gold, credentials, private history or AI defense.
   const {exp,...profile}=p;
   const style=(await tx.query('SELECT title_season,title,appearance_season,appearance FROM er.season_style WHERE character_id=$1',[p.id])).rows[0]??{title_season:null,title:null,appearance_season:null,appearance:null};
   return {...profile,style,ranks:boards.map(b=>({board:b.id,all:ranked(allRows(ps,b.id)).find(r=>r.id===p.id)?.rank??null,week:ranked(weekRows(ps,data,b.id,start)).find(r=>r.id===p.id)?.rank??null}))};
  });
 });
 api.get('/leaderboard/hall',(req,reply)=>route(req,reply,async(tx,_viewer,now)=>{
  const start=periodFor('week',now),ps=await players(tx),data=await weekly(tx,start-4*WEEK,start);
  return {weeks:Array.from({length:4},(_,i)=>{const weekStart=start-(i+1)*WEEK;return {weekStart,weekEnd:weekStart+WEEK,champions:boards.map(b=>({board:b.id,rows:ranked(weekRows(ps,data,b.id,weekStart)).filter(r=>r.rank===1)}))};})};
 }));
}
