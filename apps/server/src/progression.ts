import type {FastifyInstance,FastifyRequest,FastifyReply} from 'fastify';
import {transaction,type Db,type Tx} from './db.ts';
import {readGear} from './economy.ts';
import {equipmentBonuses,equipmentPower,type Gear} from '../../../packages/game-core/src/economy.ts';
import {itemById} from '../../../packages/content/src/items.ts';
import {isHero,isWeapon,isEnemy,type WeaponId} from '../../../packages/game-core/src/combat.ts';
import {createSpatial,tickSpatial,commandSpatial,abandonSpatial,parseCommand,type SpatialState} from '../../../packages/game-core/src/spatial-combat.ts';
import {levelFor,availablePoints,combatPower,combatBonuses,applyReward,idleReward,allocate,ascend,rebirth,rewards,type Progress,type Reward} from '../../../packages/game-core/src/progression.ts';
type Row={gear:Gear[];character_id:string;exp:string;gold:string;attrs:Progress['attrs'];class_xp:number;weapon_xp:Progress['weaponXp'];skill_xp:Progress['skillXp'];realm:number;rebirth:number;unlocked:number;revision:number;class_id:string};
type Battle={id:string;state:SpatialState;last_command:string|null;active:boolean};
type Idle={id:string;zone:number;started_ms:string;minutes:number|null};
type Conflict={conflict:true;body:object};
class Problem extends Error{readonly code:string;readonly status:number;constructor(code:string,status=409){super(code);this.code=code;this.status=status;}}
const payload=(r:FastifyRequest)=>r.body&&typeof r.body==='object'&&!Array.isArray(r.body)?r.body as Record<string,unknown>:{};
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const progress=(r:Row):Progress=>({exp:Number(r.exp),gold:Number(r.gold),attrs:r.attrs,classXp:r.class_xp,weaponXp:r.weapon_xp,skillXp:r.skill_xp,realm:r.realm,rebirth:r.rebirth,unlocked:r.unlocked});
const profile=(r:Row)=>{const p=progress(r);return {...p,level:levelFor(p.exp),points:availablePoints(p),power:combatPower(p)+equipmentPower(equipmentBonuses(r.gear,itemById(r.gear.find(g=>g.equipped&&g.slot==='weapon')?.item_id)?.weapon??'sword')),revision:r.revision};};
const clock=async(tx:Tx)=>Number((await tx.query('SELECT floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS ms')).rows[0].ms);
async function lockProgress(tx:Tx,user:string):Promise<Row>{
 const c=(await tx.query('SELECT id,class_id FROM er.characters WHERE owner_id=$1',[user])).rows[0];
 if(!c)throw new Problem('CHARACTER_REQUIRED');
 await tx.query('INSERT INTO er.progression(character_id) VALUES($1) ON CONFLICT DO NOTHING',[c.id]);
 const r=(await tx.query('SELECT * FROM er.progression WHERE character_id=$1 FOR UPDATE',[c.id])).rows[0];return {...r,class_id:c.class_id,gear:await readGear(tx,c.id)};
}
async function save(tx:Tx,r:Row,p:Progress):Promise<Row>{
 const v=(await tx.query('UPDATE er.progression SET exp=$2,gold=$3,attrs=$4,class_xp=$5,weapon_xp=$6,skill_xp=$7,realm=$8,rebirth=$9,unlocked=$10,revision=revision+1 WHERE character_id=$1 RETURNING *',[r.character_id,p.exp,p.gold,JSON.stringify(p.attrs),p.classXp,JSON.stringify(p.weaponXp),JSON.stringify(p.skillXp),p.realm,p.rebirth,p.unlocked])).rows[0];return {...v,class_id:r.class_id,gear:r.gear};
}
async function activeBattle(tx:Tx,r:Row):Promise<Battle|undefined>{return (await tx.query('SELECT id,state,last_command,active FROM er.progress_battles WHERE character_id=$1 AND active',[r.character_id])).rows[0];}
async function activeIdle(tx:Tx,r:Row):Promise<Idle|undefined>{return (await tx.query('SELECT id,zone,floor(extract(epoch FROM started_at)*1000)::bigint AS started_ms,minutes FROM er.idle_runs WHERE character_id=$1 AND claimed_at IS NULL',[r.character_id])).rows[0];}
async function grant(tx:Tx,r:Row,source:'battle'|'idle',id:string,reward:Reward){
 const old=progress(r),next=applyReward(old,reward);
 const actual={...reward,exp:next.exp-old.exp,gold:next.gold-old.gold,classXp:next.classXp-old.classXp,weaponXp:reward.weapon?(next.weaponXp[reward.weapon]??0)-(old.weaponXp[reward.weapon]??0):0,skillXp:reward.weapon?(next.skillXp[reward.weapon]??0)-(old.skillXp[reward.weapon]??0):0};
 const inserted=await tx.query('INSERT INTO er.reward_ledger(character_id,source,source_id,reward) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING reward',[r.character_id,source,id,JSON.stringify(actual)]);
 if(!inserted.rowCount){const existing=(await tx.query('SELECT reward FROM er.reward_ledger WHERE character_id=$1 AND source=$2 AND source_id=$3',[r.character_id,source,id])).rows[0];if(!existing)throw Error('Reward source ownership mismatch');return {row:r,reward:existing.reward};}
 return {row:await save(tx,r,next),reward:actual};
}
async function finish(tx:Tx,r:Row,b:Battle,state:SpatialState){
 if(state.outcome==='active')return {row:r,reward:null};
 if(b.active){await tx.query('UPDATE er.progress_battles SET state=$2,active=false,completed_at=clock_timestamp() WHERE id=$1',[b.id,JSON.stringify(state)]);
  if(state.outcome==='victory'){const rule=rewards[state.enemy];return grant(tx,r,'battle',b.id,{...rule,weapon:state.weapon,skillXp:state.usedSkill?rule.skillXp:0});}
 }
 const previous=(await tx.query("SELECT reward FROM er.reward_ledger WHERE source='battle' AND source_id=$1 AND character_id=$2",[b.id,r.character_id])).rows[0];
 return {row:r,reward:previous?.reward??null};
}
const view=(id:string,state:SpatialState,reward:unknown=null)=>({id,state,rewardsEnabled:true,reward});
export function installProgression(api:FastifyInstance,db:Db|undefined,auth:(req:FastifyRequest)=>Promise<{id:string}|null>){
 const buckets=new Map<string,{n:number;until:number}>();
 async function route(req:FastifyRequest,reply:FastifyReply,work:(tx:Tx,r:Row,now:number)=>Promise<unknown>){
  const u=await auth(req);if(!u)return reply.code(401).send({error:'UNAUTHORIZED'});
  const t=Date.now();for(const [key,v] of buckets)if(v.until<=t)buckets.delete(key);
  let b=buckets.get(u.id);if(!b){if(buckets.size>=50)return reply.code(429).send({error:'TRY_LATER'});b={n:0,until:t+10000};buckets.set(u.id,b);}
  if(++b.n>45)return reply.code(429).send({error:'TRY_LATER'});
  try{const result=await transaction(db!,async tx=>{const r=await lockProgress(tx,u.id);return work(tx,r,await clock(tx));});if(result&&typeof result==='object'&&'conflict' in result)return reply.code(409).send((result as Conflict).body);return result;}
  catch(e){if(e instanceof Problem)return reply.code(e.status).send({error:e.code});throw e;}
 }
 api.get('/progression', (req,reply)=>route(req,reply,async(tx,r,now)=>{
  const b=await activeBattle(tx,r);if(b){const state=tickSpatial(b.state,Math.max(b.state.now,now));r=(await finish(tx,r,b,state)).row;}
  const i=await activeIdle(tx,r);
  const history=(await tx.query('SELECT source,source_id,reward,created_at FROM er.reward_ledger WHERE character_id=$1 ORDER BY created_at DESC LIMIT 10',[r.character_id])).rows;
  return {profile:profile(r),idle:i?{id:i.id,zone:i.zone,startedAt:Number(i.started_ms),...idleReward(i.zone,Number(i.started_ms),now)}:null,history};
 }));
 api.post('/progression/idle/start',(req,reply)=>route(req,reply,async(tx,r,now)=>{
  const v=payload(req);if(!exact(v,['zone'])||typeof v.zone!=='number'||!Number.isInteger(v.zone)||v.zone<0||v.zone>=3)throw new Problem('INVALID_INPUT',400);
  const b=await activeBattle(tx,r);if(b){const state=tickSpatial(b.state,Math.max(b.state.now,now));if(state.outcome==='active')throw new Problem('BATTLE_ACTIVE');r=(await finish(tx,r,b,state)).row;}
  const old=await activeIdle(tx,r);if(old)return {id:old.id,zone:old.zone,startedAt:Number(old.started_ms)};
  if(v.zone>=r.unlocked)throw new Problem('ZONE_LOCKED');
  const row=(await tx.query('INSERT INTO er.idle_runs(character_id,zone) VALUES($1,$2) RETURNING id,zone,floor(extract(epoch FROM started_at)*1000)::bigint AS started_ms',[r.character_id,v.zone])).rows[0];return {id:row.id,zone:row.zone,startedAt:Number(row.started_ms)};
 }));
 api.post('/progression/idle/claim',(req,reply)=>route(req,reply,async(tx,r,now)=>{
  const v=payload(req);if(!exact(v,['id'])||!uuid(v.id))throw new Problem('INVALID_INPUT',400);
  const i=(await tx.query('SELECT id,zone,floor(extract(epoch FROM started_at)*1000)::bigint AS started_ms,minutes FROM er.idle_runs WHERE id=$1 AND character_id=$2',[v.id,r.character_id])).rows[0] as Idle|undefined;
  if(!i)throw new Problem('NOT_FOUND',404);
  if(i.minutes!==null){const old=(await tx.query("SELECT reward FROM er.reward_ledger WHERE source='idle' AND source_id=$1 AND character_id=$2",[i.id,r.character_id])).rows[0];return {profile:profile(r),minutes:i.minutes,reward:old?.reward??null};}
  const result=idleReward(i.zone,Number(i.started_ms),now);
  await tx.query('UPDATE er.idle_runs SET claimed_at=clock_timestamp(),minutes=$2 WHERE id=$1',[i.id,result.minutes]);
  const g=await grant(tx,r,'idle',i.id,result.reward);return {profile:profile(g.row),minutes:result.minutes,reward:g.reward};
 }));
 for(const action of ['allocate','ascend','rebirth'] as const)api.post('/progression/'+action,(req,reply)=>route(req,reply,async(tx,r,now)=>{
  const v=payload(req);if(!exact(v,action==='allocate'?['revision','attribute','count']:['revision'])||!Number.isSafeInteger(v.revision))throw new Problem('INVALID_INPUT',400);
  const b=await activeBattle(tx,r);if(b){const state=tickSpatial(b.state,Math.max(b.state.now,now));if(state.outcome==='active')throw new Problem('BATTLE_ACTIVE');r=(await finish(tx,r,b,state)).row;}
  if(await activeIdle(tx,r))throw new Problem('IDLE_ACTIVE');
  if(v.revision!==r.revision)throw new Problem('STALE_PROGRESS');
  const p=progress(r),next=action==='allocate'?allocate(p,v.attribute,v.count):action==='ascend'?ascend(p):rebirth(p);
  if(!next)throw new Problem('REQUIREMENTS_NOT_MET');return {profile:profile(await save(tx,r,next))};
 }));
 api.post('/progression/battle/start',(req,reply)=>route(req,reply,async(tx,r,now)=>{
  const v=payload(req);if(!exact(v,['weapon','enemy'])||!isWeapon(v.weapon)||!isEnemy(v.enemy))throw new Problem('INVALID_INPUT',400);
  if(await activeIdle(tx,r))throw new Problem('IDLE_ACTIVE');
  const old=await activeBattle(tx,r);if(old){const state=tickSpatial(old.state,Math.max(old.state.now,now));if(state.outcome==='active')return view(old.id,state);r=(await finish(tx,r,old,state)).row;}
  if(rewards[v.enemy].unlock>r.unlocked+1)throw new Problem('ZONE_LOCKED');
  if(!isHero(r.class_id))throw Error('Invalid character class');
  const base= combatBonuses(progress(r),v.weapon as WeaponId),gear=equipmentBonuses(r.gear,v.weapon);for(const k of ['hp','mana','attack','skill','armor','resist'] as const)base[k]+=gear[k];
  const state=createSpatial(r.class_id,v.weapon,v.enemy,now,base);
  const b=(await tx.query('INSERT INTO er.progress_battles(character_id,state) VALUES($1,$2) RETURNING id',[r.character_id,JSON.stringify(state)])).rows[0];return view(b.id,state);
 }));
 api.get('/progression/battle',(req,reply)=>route(req,reply,async(tx,r,now)=>{
  const b=(await tx.query('SELECT id,state,last_command,active FROM er.progress_battles WHERE character_id=$1 ORDER BY active DESC,started_at DESC LIMIT 1',[r.character_id])).rows[0] as Battle|undefined;
  if(!b)throw new Problem('TRAINING_NOT_FOUND',404);
  const state=tickSpatial(b.state,Math.max(b.state.now,now)),done=await finish(tx,r,b,state);return view(b.id,state,done.reward);
 }));
 for(const action of ['action','abandon'] as const)api.post('/progression/battle/'+action,(req,reply)=>route(req,reply,async(tx,r,now)=>{
  const v=payload(req),c=action==='action'?parseCommand(v.command):null;
  if(!exact(v,action==='action'?['id','seq','command']:['id'])||!uuid(v.id)||action==='action'&&(!c||typeof v.seq!=='number'||!Number.isSafeInteger(v.seq)||v.seq<1))throw new Problem('INVALID_INPUT',400);
  const b=(await tx.query('SELECT id,state,last_command,active FROM er.progress_battles WHERE id=$1 AND character_id=$2',[v.id,r.character_id])).rows[0] as Battle|undefined;
  if(!b)throw new Problem('TRAINING_NOT_FOUND',404);
  let state=tickSpatial(b.state,Math.max(b.state.now,now));const key=JSON.stringify(c);
  if(state.outcome!=='active'){const done=await finish(tx,r,b,state);return view(b.id,state,done.reward);}
  if(action==='abandon')state=abandonSpatial(state,Math.max(state.now,now));
  else{
   if(v.seq===state.seq&&key===b.last_command)return view(b.id,state);
   if(v.seq!==state.seq+1)return {conflict:true,body:{error:'STALE_ACTION',...view(b.id,state)}};
   const result=commandSpatial(state,c,Math.max(state.now,now));state=result.state;
   if(!result.ok)return {conflict:true,body:{error:result.reason,...view(b.id,state)}};
  }
  const done=await finish(tx,r,b,state);
  if(state.outcome==='active')await tx.query('UPDATE er.progress_battles SET state=$2,last_command=$3 WHERE id=$1',[b.id,JSON.stringify(state),key]);
  return view(b.id,state,done.reward);
 }));
}
