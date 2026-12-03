import {randomUUID} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import type {FastifyInstance,FastifyRequest,FastifyReply} from 'fastify';
import type {Db} from './db.ts';
import {isHero,isWeapon,isEnemy} from '../../../packages/game-core/src/combat.ts';
import {createSpatial,tickSpatial,commandSpatial,abandonSpatial,parseCommand,type SpatialState} from '../../../packages/game-core/src/spatial-combat.ts';
type Session={id:string;state:SpatialState;expires:number;last?:string};
const clock=()=>Math.floor(performance.now()),TTL=900000;
const body=(req:FastifyRequest)=>req.body&&typeof req.body==='object'&&!Array.isArray(req.body)?req.body as Record<string,unknown>:{};
const exact=(b:Record<string,unknown>,keys:string[])=>Object.keys(b).length===keys.length&&keys.every(k=>Object.hasOwn(b,k));
export function installSpatialTraining(api:FastifyInstance,db:Db|undefined,auth:(req:FastifyRequest)=>Promise<{id:string}|null>){
 const sessions=new Map<string,Session>(),limits=new Map<string,{n:number;until:number}>();
 const err=(reply:FastifyReply,status:number,error:string)=>reply.code(status).send({error});
 const view=(s:Session)=>({id:s.id,state:s.state,rewardsEnabled:false});
 async function identify(req:FastifyRequest,reply:FastifyReply){
  const user=await auth(req);if(!user){err(reply,401,'UNAUTHORIZED');return null;}
  const now=clock();for(const [id,v] of limits)if(v.until<=now)limits.delete(id);
  let b=limits.get(user.id);if(!b){if(limits.size>=50){err(reply,429,'TRY_LATER');return null;}b={n:0,until:now+10000};limits.set(user.id,b);}
  if(++b.n>45){err(reply,429,'TRY_LATER');return null;}return user;
 }
 function current(id:string,now:number){const s=sessions.get(id);if(!s)return undefined;if(s.expires<=now){sessions.delete(id);return undefined;}s.state=tickSpatial(s.state,now);return s;}
 api.post('/spatial-training/start',async(req,reply)=>{
  const u=await identify(req,reply);if(!u)return;const b=body(req);
  if(!exact(b,['weapon','enemy'])||!isWeapon(b.weapon)||!isEnemy(b.enemy))return err(reply,400,'INVALID_INPUT');
  const c=(await db!.query('SELECT class_id FROM er.characters WHERE owner_id=$1',[u.id])).rows[0];
  if(!c||!isHero(c.class_id))return err(reply,409,'CHARACTER_REQUIRED');
  const now=clock();for(const [id,s] of sessions)if(s.expires<=now)sessions.delete(id);
  const old=current(u.id,now);if(old?.state.outcome==='active')return view(old);
  if(!old&&sessions.size>=50)return err(reply,503,'TRY_LATER');
  const s:Session={id:randomUUID(),state:createSpatial(c.class_id,b.weapon,b.enemy,now),expires:now+TTL};sessions.set(u.id,s);return reply.code(201).send(view(s));
 });
 api.get('/spatial-training',async(req,reply)=>{
  const u=await identify(req,reply);if(!u)return;const s=current(u.id,clock());return s?view(s):err(reply,404,'TRAINING_NOT_FOUND');
 });
 api.post('/spatial-training/action',async(req,reply)=>{
  const u=await identify(req,reply);if(!u)return;const b=body(req),command=parseCommand(b.command);
  if(!exact(b,['id','seq','command'])||typeof b.id!=='string'||typeof b.seq!=='number'||!Number.isSafeInteger(b.seq)||b.seq<1||!command)return err(reply,400,'INVALID_INPUT');
  const now=clock(),s=current(u.id,now);if(!s||s.id!==b.id)return err(reply,404,'TRAINING_NOT_FOUND');
  const key=JSON.stringify(command);
  if(b.seq===s.state.seq&&s.last===key)return view(s);
  if(b.seq!==s.state.seq+1)return reply.code(409).send({error:'STALE_ACTION',...view(s)});
  const result=commandSpatial(s.state,command,now);s.state=result.state;
  if(!result.ok)return reply.code(409).send({error:result.reason,...view(s)});
  s.last=key;s.expires=now+TTL;return view(s);
 });
 api.post('/spatial-training/abandon',async(req,reply)=>{
  const u=await identify(req,reply);if(!u)return;const b=body(req);
  if(!exact(b,['id'])||typeof b.id!=='string')return err(reply,400,'INVALID_INPUT');
  const now=clock(),s=current(u.id,now);if(!s||s.id!==b.id)return err(reply,404,'TRAINING_NOT_FOUND');
  s.state=abandonSpatial(s.state,now);return view(s);
 });
}
