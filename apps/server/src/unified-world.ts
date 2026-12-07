import {randomUUID} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {gzip} from 'node:zlib';
import {promisify} from 'node:util';
import type {FastifyInstance,FastifyRequest,FastifyReply} from 'fastify';
import type {Db} from './db.ts';
import {fixedWindowLimiter} from './rate-limit.ts';
import {WorldEngine,parseWorldInput,TICK_MS,type WorldSnapshot} from '../../../packages/game-core/src/world-sync.ts';
import {encodeCombat} from '../../../packages/game-core/src/combat-delta.ts';
import {encodeWorldPacket} from '../../../packages/game-core/src/world-delta.ts';
import {parseOpenAction,type CombatView} from '../../../packages/game-core/src/open-world-combat.ts';
import {parseInteraction} from '../../../packages/game-core/src/world-interaction.ts';
import {readWorldCharacter} from './world-loadout.ts';
import type {HeroClass} from '../../../packages/game-core/src/exploration.ts';
const clock=()=>performance.now();
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const body=(req:FastifyRequest):Record<string,unknown>=>req.body&&typeof req.body==='object'&&!Array.isArray(req.body)?req.body as Record<string,unknown>:{};
const exact=(b:Record<string,unknown>,keys:string[])=>Object.keys(b).length===keys.length&&keys.every(k=>Object.hasOwn(b,k));
const fail=(r:FastifyReply,status:number,error:string)=>r.code(status).send({error});
const statusFor=(error:string)=>error==='WORLD_FULL'?503:error==='WORLD_EXPIRED'?404:409;
/** Opt-in, process-local world. No durable mutation and no gameplay reward authority. */
export function installUnifiedWorld(api:FastifyInstance,db:Db|undefined,auth:(req:FastifyRequest)=>Promise<{id:string}|null>,sessionHash:(req:FastifyRequest)=>string|null){
 if(process.env.ER_UNIFIED_WORLD!=='1'||!db)return;
 const combatEnabled=process.env.ER_OPEN_WORLD_COMBAT==='1';
 const interactiveEnabled=combatEnabled&&process.env.ER_INTERACTIVE_WORLD==='1';
 const engine=new WorldEngine(clock(),combatEnabled?randomUUID():undefined,interactiveEnabled);
 const limit=fixedWindowLimiter(512,1000,clock);
 const admission=fixedWindowLimiter(1,1000,clock);
 let verifying=0,compressing=0;
 const compress=promisify(gzip);
 async function sendSnapshot(req:FastifyRequest,reply:FastifyReply,snapshot:WorldSnapshot,baseline:WorldSnapshot|undefined,requestedBase:number,combat?:CombatView,combatBase?:CombatView){
  const world=encodeWorldPacket(snapshot,baseline,requestedBase);
  const data=JSON.stringify(combat?{world,combat:encodeCombat(combat,combatBase,baseline?.ack??-1,requestedBase,snapshot.ack)}:world);
  const accepted=(req.headers['accept-encoding']||'').split(',').some(part=>{const [name,...params]=part.trim().toLowerCase().split(';');return name==='gzip'&&!params.some(p=>/^\s*q\s*=\s*0(?:\.0*)?\s*$/.test(p));});
  reply.header('Vary','Origin, Accept-Encoding').type('application/json; charset=utf-8');
  if(!accepted||data.length<1024||compressing>=4)return reply.send(Buffer.from(data));
  compressing++;
  try{const bytes=await compress(data,{level:1});return reply.header('Content-Encoding','gzip').send(bytes);}
  catch{return reply.send(Buffer.from(data));}finally{compressing--;}
 }
 const timer=setInterval(()=>engine.advance(clock()),TICK_MS);timer.unref();
 api.addHook('onResponse',async(req,reply)=>{
  if(req.method==='POST'&&reply.statusCode>=200&&reply.statusCode<300&&req.routeOptions.url==='/api/logout'){const session=sessionHash(req);if(session)engine.revokeSession(session);}
 });
 api.addHook('preClose',async()=>{clearInterval(timer);engine.clear();});
 async function verify(req:FastifyRequest,reply:FastifyReply,work:(owner:string)=>Promise<unknown>){
  if(verifying>=3)return fail(reply,429,'TRY_LATER');
  verifying++;
  try{const user=await auth(req);if(!user)return fail(reply,401,'UNAUTHORIZED');return await work(user.id);}
  finally{verifying--;}
 }
 api.post('/world/join',async(req,reply)=>{
  const session=sessionHash(req),b=body(req);
  if(!session)return fail(reply,401,'UNAUTHORIZED');
  if(!exact(b,['client'])||!uuid(b.client))return fail(reply,400,'INVALID_INPUT');
  if(admission('world',600)||limit('join:'+session,2))return fail(reply,429,'TRY_LATER');
  const client=b.client;
  return verify(req,reply,async owner=>{
   const row=combatEnabled?await readWorldCharacter(db,owner):undefined;
   const basic=combatEnabled?undefined:(await db.query('SELECT id,name,class_id FROM er.characters WHERE owner_id=$1',[owner])).rows[0];
   const identity=row??(basic&&['berserker','ranger','elementalist'].includes(basic.class_id)?{owner,id:basic.id,name:basic.name,kind:basic.class_id as HeroClass}:undefined);
   if(!identity)return fail(reply,409,'CHARACTER_REQUIRED');
   const result=engine.join(identity,session,client,randomUUID(),clock());
   return result.ok?{...result.value,...(combatEnabled?{combat:engine.combatView(result.value.lease,session,clock())}:{})}:fail(reply,statusFor(result.error),result.error);
  });
 });
 api.post('/world/input',async(req,reply)=>{
  const session=sessionHash(req),b=body(req);
  if(!session)return fail(reply,401,'UNAUTHORIZED');
  if(!(exact(b,['lease','seq','mask','run','base'])||(combatEnabled&&exact(b,['lease','seq','mask','run','base','action'])))||!uuid(b.lease)||typeof b.base!=='number'||!Number.isSafeInteger(b.base)||b.base<0)return fail(reply,400,'INVALID_INPUT');
  const lease=b.lease,input=parseWorldInput({seq:b.seq,mask:b.mask,run:b.run});
  const action=Object.hasOwn(b,'action')?parseOpenAction(b.action):undefined;
  if(!input||(Object.hasOwn(b,'action')&&!action))return fail(reply,400,'INVALID_INPUT');
  if(admission('world',600))return fail(reply,429,'TRY_LATER');
  const binding=engine.binding(lease,session,clock());
  if(!binding)return fail(reply,404,'WORLD_EXPIRED');
  if(limit('input:'+session,10))return fail(reply,429,'TRY_LATER');
  const requestedBase=b.base;
  const exchange=()=>{const now=clock(),baseline=engine.baseline(lease,session,now),combatBase=engine.combatBaseline(lease,session,now);const result=engine.exchange(lease,session,input,now,action);return result.ok?sendSnapshot(req,reply,result.value,baseline,requestedBase,combatEnabled?engine.combatBaseline(lease,session,now):undefined,combatBase):fail(reply,statusFor(result.error),result.error);};
  if(clock()-binding.verified<5000)return exchange();
  // Cache identity only for position, never rewards. Revalidate at most 5s after successful auth.
  if(verifying>=3)return fail(reply,429,'TRY_LATER');
  verifying++;
  try{
   const user=await auth(req);
   if(!user||user.id!==binding.owner){engine.revoke(lease,session,clock());return fail(reply,401,'UNAUTHORIZED');}
   if(!engine.verify(lease,session,user.id,clock()))return fail(reply,404,'WORLD_EXPIRED');
   // Do not occupy the database admission slot while waiting for compression.
   return exchange();
  }finally{verifying--;}
 });
 if(interactiveEnabled)api.post('/world/interact',async(req,reply)=>{
  const session=sessionHash(req),b=body(req);
  if(!session)return fail(reply,401,'UNAUTHORIZED');
  if(!exact(b,['lease','landmark','verb'])||!uuid(b.lease))return fail(reply,400,'INVALID_INPUT');
  const input=parseInteraction({landmark:b.landmark,verb:b.verb});if(!input)return fail(reply,400,'INVALID_INPUT');
  const lease=b.lease;if(admission('world',600)||limit('interact:'+session,2))return fail(reply,429,'TRY_LATER');
  if(!engine.binding(lease,session,clock()))return fail(reply,404,'WORLD_EXPIRED');
  // Unlike movement, NPC interactions require fresh authentication. No durable grants.
  return verify(req,reply,async owner=>{
   const fresh=input.verb==='refresh-loadout'?await readWorldCharacter(db,owner):undefined;
   const result=engine.interact(lease,session,owner,input,clock(),fresh);
   return result.ok?result.value:fail(reply,result.error==='WORLD_EXPIRED'?404:409,result.error);
  });
 });
 api.post('/world/leave',async(req,reply)=>{
  const session=sessionHash(req),b=body(req);
  if(!session)return fail(reply,401,'UNAUTHORIZED');
  if(!exact(b,['lease'])||!uuid(b.lease))return fail(reply,400,'INVALID_INPUT');
  if(admission('world',600))return fail(reply,429,'TRY_LATER');
  if(!engine.binding(b.lease,session,clock()))return {ok:true};
  if(limit('leave:'+session,2))return fail(reply,429,'TRY_LATER');
  engine.leave(b.lease,session,clock());return {ok:true};
 });
}
