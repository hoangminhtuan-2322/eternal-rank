import type {FastifyInstance,FastifyRequest,FastifyReply} from 'fastify';
import {transaction,type Db,type Tx} from './db.ts';
import {seasonClock,addSeasonScore} from './season-activity.ts';
import {seasonWindow,seasonRewards,createRaid,raidTurn,isMove,cosmeticById,COMMUNITY_HP,ATTEMPT_CAP,DUEL_MS,type RaidState} from '../../../packages/game-core/src/season.ts';
class Problem extends Error{readonly status:number;constructor(code:string,status=409){super(code);this.status=status;}}
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const body=(r:FastifyRequest)=>r.body&&typeof r.body==='object'&&!Array.isArray(r.body)?r.body as Record<string,unknown>:{};
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const validSeason=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=1&&x<=2147483647;
type Clock=Awaited<ReturnType<typeof seasonClock>>;
type Raid={id:string;character_id:string;season:number;state:RaidState;active:boolean;deadline:Date;credited:number};
const view=(r:Raid)=>({id:r.id,season:r.season,state:r.state,active:r.active,deadline:r.deadline,credited:r.credited});
export async function closeOld(tx:Tx,c:Clock){
 // Serialize closure with all score writes. No late score can enter a closed season.
 const rows=(await tx.query('SELECT DISTINCT s.season FROM er.season_scores s LEFT JOIN er.season_archives a ON a.season=s.season WHERE s.season<$1 AND a.season IS NULL ORDER BY s.season',[c.id])).rows;
 for(const {season} of rows){
  await tx.query('INSERT INTO er.season_archives(season,boss_defeated) VALUES($1,COALESCE((SELECT hp=0 FROM er.season_boss WHERE season=$1),false))',[season]);
  await tx.query(`INSERT INTO er.season_results(season,character_id,name,rank,points,event_wins,damage)
   SELECT s.season,s.character_id,c.name,rank() OVER (ORDER BY s.points DESC)::int,s.points,s.event_wins,s.damage
   FROM er.season_scores s JOIN er.characters c ON c.id=s.character_id JOIN er.users u ON u.id=c.owner_id AND u.status='active'
   WHERE s.season=$1 AND s.points>0`,[season]);
 }
 await tx.query("UPDATE er.season_raids SET active=false,state=jsonb_set(state,'{result}','\"expired\"'::jsonb) WHERE active AND (season<$1 OR deadline<=to_timestamp($2::double precision/1000))",[c.id,c.now]);
}
const scoreRow=(r:any)=>({id:r.character_id,name:r.name,rank:r.rank,points:Number(r.points),eventWins:Number(r.event_wins),damage:r.damage});
async function bossHp(tx:Tx,season:number){return (await tx.query('SELECT hp FROM er.season_boss WHERE season=$1',[season])).rows[0]?.hp??COMMUNITY_HP;}
async function ranking(tx:Tx,season:number,archived:boolean){
 const sql=archived?`SELECT r.* FROM er.season_results r JOIN er.characters c ON c.id=r.character_id JOIN er.users u ON u.id=c.owner_id AND u.status='active' WHERE r.season=$1 ORDER BY r.rank,r.character_id LIMIT 50`:`SELECT s.*,c.name,rank() OVER (ORDER BY s.points DESC)::int AS rank FROM er.season_scores s JOIN er.characters c ON c.id=s.character_id JOIN er.users u ON u.id=c.owner_id AND u.status='active' WHERE s.season=$1 AND s.points>0 ORDER BY rank,s.character_id LIMIT 50`;
 return (await tx.query(sql,[season])).rows.map(scoreRow);
}
async function owned(tx:Tx,id:string){return (await tx.query('SELECT season,cosmetic FROM er.season_cosmetics WHERE character_id=$1 ORDER BY season DESC,cosmetic',[id])).rows;}
async function overview(tx:Tx,id:string,c:Clock){
 const rows=await ranking(tx,c.id,false),hp=await bossHp(tx,c.id),items=await owned(tx,id);
 const history=(await tx.query('SELECT r.*,a.boss_defeated FROM er.season_results r JOIN er.season_archives a ON a.season=r.season WHERE r.character_id=$1 ORDER BY r.season DESC',[id])).rows;
 const backlog=history.flatMap(r=>seasonRewards(Number(r.points),r.rank,Number(r.event_wins),r.damage,r.boss_defeated).filter(k=>!items.some(x=>x.season===r.season&&x.cosmetic===k)).map(cosmetic=>({season:r.season,cosmetic})));
 const raid=(await tx.query('SELECT * FROM er.season_raids WHERE character_id=$1 AND season=$2 ORDER BY active DESC,created_at DESC,id DESC LIMIT 1',[id,c.id])).rows[0] as Raid|undefined;
 const attempts=(await tx.query('SELECT count(*)::int n FROM er.season_raids WHERE character_id=$1 AND season=$2',[id,c.id])).rows[0].n;
 const style=(await tx.query('SELECT title_season,title,appearance_season,appearance FROM er.season_style WHERE character_id=$1',[id])).rows[0]??{title_season:null,title:null,appearance_season:null,appearance:null};
 return {window:{id:c.id,start:c.start,end:c.end,eventStart:c.eventStart},asOf:c.now,rows,mine:rows.find(r=>r.id===id)??null,boss:{hp,maxHp:COMMUNITY_HP,attempts,cap:ATTEMPT_CAP},raid:raid?view(raid):null,backlog,owned:items,style};
}
export function installSeason(api:FastifyInstance,db:Db|undefined,auth:(req:FastifyRequest)=>Promise<{id:string}|null>){
 const limits=new Map<string,{n:number;until:number}>();
 async function route(req:FastifyRequest,reply:FastifyReply,work:(tx:Tx,id:string,c:Clock)=>Promise<unknown>){
  reply.header('Cache-Control','no-store');const u=await auth(req);if(!u)return reply.code(401).send({error:'UNAUTHORIZED'});
  const t=Date.now();for(const [k,b] of limits)if(b.until<=t)limits.delete(k);let b=limits.get(u.id);if(!b){if(limits.size>=50)return reply.code(429).send({error:'TRY_LATER'});b={n:0,until:t+10000};limits.set(u.id,b);}if(++b.n>45)return reply.code(429).send({error:'TRY_LATER'});
  try{const result=await transaction<{ok:true;value:unknown}|{ok:false;code:string;status:number}>(db!,async tx=>{
   const c=await seasonClock(tx);const r=(await tx.query("SELECT c.id FROM er.characters c JOIN er.users u ON u.id=c.owner_id WHERE c.owner_id=$1 AND u.status='active'",[u.id])).rows[0];
   if(!r)throw new Problem('CHARACTER_REQUIRED');
   await closeOld(tx,c);await tx.query('SAVEPOINT season_command');
   try{return {ok:true,value:await work(tx,r.id,c)};}catch(e){if(!(e instanceof Problem))throw e;await tx.query('ROLLBACK TO SAVEPOINT season_command');return {ok:false,code:e.message,status:e.status};}
  });return result.ok?result.value:reply.code(result.status).send({error:result.code});}catch(e){if(e instanceof Problem)return reply.code(e.status).send({error:e.message});throw e;}
 }
 api.get('/season',(req,reply)=>route(req,reply,(tx,id,c)=>overview(tx,id,c)));
 api.get('/season/history/:season',(req,reply)=>route(req,reply,async(tx,_id,c)=>{
  const raw=(req.params as {season:string}).season,n=Number(raw);if(!/^[1-9][0-9]*$/.test(raw)||!validSeason(n)||n>=c.id)throw new Problem('INVALID_SEASON',400);
  const archive=(await tx.query('SELECT boss_defeated,closed_at FROM er.season_archives WHERE season=$1',[n])).rows[0];
  return {window:seasonWindow(c.anchor,n),bossDefeated:archive?.boss_defeated??false,rows:await ranking(tx,n,true)};
 }));
 api.post('/season/raid/start',(req,reply)=>route(req,reply,async(tx,id,c)=>{
  const v=body(req);if(!exact(v,['requestId'])||!uuid(v.requestId))throw new Problem('INVALID_INPUT',400);
  const old=(await tx.query('SELECT * FROM er.season_raids WHERE character_id=$1 AND request_id=$2',[id,v.requestId])).rows[0] as Raid|undefined;if(old)return view(old);
  const active=(await tx.query('SELECT * FROM er.season_raids WHERE character_id=$1 AND season=$2 AND active',[id,c.id])).rows[0] as Raid|undefined;if(active)throw new Problem('RAID_ACTIVE');
  if(await bossHp(tx,c.id)===0)throw new Problem('BOSS_DEFEATED');
  const n=(await tx.query('SELECT count(*)::int n FROM er.season_raids WHERE character_id=$1 AND season=$2',[id,c.id])).rows[0].n;if(n>=ATTEMPT_CAP)throw new Problem('ATTEMPT_CAP');
  const r=(await tx.query('INSERT INTO er.season_raids(character_id,season,request_id,state,deadline) VALUES($1,$2,$3,$4,to_timestamp($5::double precision/1000)) RETURNING *',[id,c.id,v.requestId,JSON.stringify(createRaid()),Math.min(c.end,c.now+DUEL_MS)])).rows[0] as Raid;return view(r);
 }));
 for(const action of ['action','abandon'] as const)api.post('/season/raid/'+action,(req,reply)=>route(req,reply,async(tx,id,c)=>{
  const v=body(req);if(!exact(v,action==='action'?['id','seq','move']:['id'])||!uuid(v.id)||action==='action'&&(!isMove(v.move)||typeof v.seq!=='number'||!Number.isSafeInteger(v.seq)||v.seq<1))throw new Problem('INVALID_INPUT',400);
  const r=(await tx.query('SELECT * FROM er.season_raids WHERE id=$1 AND character_id=$2',[v.id,id])).rows[0] as Raid|undefined;if(!r)throw new Problem('RAID_NOT_FOUND',404);if(!r.active)return view(r);
  let s:RaidState;
  if(action==='abandon')s={...r.state,result:'abandoned'};
  else{
   if(v.seq===r.state.round&&r.state.frames.at(-1)?.move===v.move)return view(r);
   if(v.seq!==r.state.round+1)throw new Problem('STALE_ACTION');
   if(!isMove(v.move))throw new Problem('INVALID_INPUT',400);const next=raidTurn(r.state,v.move);if(!next)throw new Problem('MOVE_UNAVAILABLE');s=next;
  }
  let credited=0;
  if(s.result==='complete'||s.result==='defeat'){
   await tx.query('INSERT INTO er.season_boss(season) VALUES($1) ON CONFLICT DO NOTHING',[c.id]);
   const hp=await bossHp(tx,c.id);credited=Math.min(hp,s.damage);
   if(credited){await tx.query('UPDATE er.season_boss SET hp=hp-$2 WHERE season=$1',[c.id,credited]);await addSeasonScore(tx,id,c.id,Math.max(1,Math.floor(credited/10)),0,credited);}
  }
  const saved=(await tx.query('UPDATE er.season_raids SET state=$2,active=$3,credited=$4 WHERE id=$1 RETURNING *',[r.id,JSON.stringify(s),s.result==='active',credited])).rows[0] as Raid;return view(saved);
 }));
 api.post('/season/claim',(req,reply)=>route(req,reply,async(tx,id,c)=>{
  const v=body(req);if(!exact(v,['season','cosmetic'])||!validSeason(v.season)||v.season>=c.id||!cosmeticById(v.cosmetic))throw new Problem('INVALID_INPUT',400);
  const row=(await tx.query('SELECT r.*,a.boss_defeated FROM er.season_results r JOIN er.season_archives a ON a.season=r.season WHERE r.character_id=$1 AND r.season=$2',[id,v.season])).rows[0];
  if(!row||!seasonRewards(Number(row.points),row.rank,Number(row.event_wins),row.damage,row.boss_defeated).some(k=>k===v.cosmetic))throw new Problem('NOT_EARNED');
  await tx.query('INSERT INTO er.season_cosmetics(character_id,season,cosmetic) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[id,v.season,v.cosmetic]);return {season:v.season,cosmetic:v.cosmetic};
 }));
 api.post('/season/style',(req,reply)=>route(req,reply,async(tx,id,_c)=>{
  const v=body(req);if(!exact(v,['kind','season','cosmetic'])||(v.kind!=='title'&&v.kind!=='appearance'))throw new Problem('INVALID_INPUT',400);
  if(v.cosmetic===null?v.season!==null:!validSeason(v.season)||cosmeticById(v.cosmetic)?.kind!==v.kind)throw new Problem('INVALID_INPUT',400);
  if(v.cosmetic!==null&&!(await tx.query('SELECT 1 FROM er.season_cosmetics WHERE character_id=$1 AND season=$2 AND cosmetic=$3',[id,v.season,v.cosmetic])).rowCount)throw new Problem('NOT_OWNED');
  // Column names selected from constant allowlist, never from request text.
  const sql=v.kind==='title'?'INSERT INTO er.season_style(character_id,title_season,title) VALUES($1,$2,$3) ON CONFLICT(character_id) DO UPDATE SET title_season=EXCLUDED.title_season,title=EXCLUDED.title RETURNING *':'INSERT INTO er.season_style(character_id,appearance_season,appearance) VALUES($1,$2,$3) ON CONFLICT(character_id) DO UPDATE SET appearance_season=EXCLUDED.appearance_season,appearance=EXCLUDED.appearance RETURNING *';
  const r=(await tx.query(sql,[id,v.season,v.cosmetic])).rows[0];return {title_season:r.title_season,title:r.title,appearance_season:r.appearance_season,appearance:r.appearance};
 }));
}
