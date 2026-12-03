import {randomUUID} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import type {FastifyInstance,FastifyRequest,FastifyReply} from 'fastify';
import type {Db} from './db.ts';
import {isHero,isWeapon,isEnemy,isAction,type Action} from '../../../packages/game-core/src/combat.ts';
import {createActive,tickActive,actActive,abandonActive,type ActiveState} from '../../../packages/game-core/src/active-combat.ts';
type Session={id:string;state:ActiveState;expires:number;lastSeq?:number;lastAction?:Action};
const TTL=15*60*1000;
const clock=()=>Math.floor(performance.now());
const data=(req:FastifyRequest)=>req.body&&typeof req.body==='object'&&!Array.isArray(req.body)?req.body as Record<string,unknown>:{};
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
export function installActiveTraining(api:FastifyInstance,db:Db|undefined,auth:(req:FastifyRequest)=>Promise<{id:string}|null>){
 const sessions=new Map<string,Session>();
 const limits=new Map<string,{count:number;until:number}>();
 function limit(id:string,now:number){for(const [key,b] of limits)if(b.until<=now)limits.delete(key);let b=limits.get(id);if(!b){if(limits.size>=50)return true;b={count:0,until:now+10000};limits.set(id,b);}return ++b.count>35;}
 function current(id:string,now:number){const s=sessions.get(id);if(s&&s.expires<=now){sessions.delete(id);return undefined;}return s;}
 const view=(s:Session)=>({id:s.id,state:s.state,rewardsEnabled:false});
 const error=(reply:FastifyReply,code:number,name:string)=>reply.code(code).send({error:name});
 async function identify(req:FastifyRequest,reply:FastifyReply){
  const user=await auth(req);if(!user){error(reply,401,'UNAUTHORIZED');return null;}
  if(limit(user.id,clock())){error(reply,429,'TRY_LATER');return null;}return user;
 }
 api.post('/active-training/start',async(req,reply)=>{
  const user=await identify(req,reply);if(!user)return;
  const v=data(req);if(!exact(v,['weapon','enemy'])||!isWeapon(v.weapon)||!isEnemy(v.enemy))return error(reply,400,'INVALID_INPUT');
  const c=(await db!.query('SELECT class_id FROM er.characters WHERE owner_id=$1',[user.id])).rows[0];
  if(!c||!isHero(c.class_id))return error(reply,409,'CHARACTER_REQUIRED');
  const now=clock();for(const [id,s] of sessions)if(s.expires<=now)sessions.delete(id);
  const old=current(user.id,now);if(old){old.state=tickActive(old.state,now);if(old.state.outcome==='active')return view(old);}
  if(!old&&sessions.size>=50)return error(reply,503,'TRY_LATER');
  const s:Session={id:randomUUID(),state:createActive(c.class_id,v.weapon,v.enemy,now),expires:now+TTL};
  sessions.set(user.id,s);return reply.code(201).send(view(s));
 });
 api.get('/active-training',async(req,reply)=>{
  const user=await identify(req,reply);if(!user)return;
  const now=clock(),s=current(user.id,now);if(!s)return error(reply,404,'TRAINING_NOT_FOUND');
  s.state=tickActive(s.state,now);return view(s);
 });
 api.post('/active-training/action',async(req,reply)=>{
  const user=await identify(req,reply);if(!user)return;
  const v=data(req);if(!exact(v,['id','seq','action'])||typeof v.id!=='string'||typeof v.seq!=='number'||!Number.isSafeInteger(v.seq)||v.seq<1||!isAction(v.action))return error(reply,400,'INVALID_INPUT');
  const now=clock(),s=current(user.id,now);if(!s||s.id!==v.id)return error(reply,404,'TRAINING_NOT_FOUND');
  s.state=tickActive(s.state,now);
  if(v.seq===s.lastSeq&&v.action===s.lastAction)return view(s);
  if(v.seq!==s.state.seq+1)return reply.code(409).send({error:'STALE_ACTION',...view(s)});
  const r=actActive(s.state,v.action,now);s.state=r.state;
  if(!r.ok)return reply.code(409).send({error:r.reason,...view(s)});
  s.lastSeq=v.seq;s.lastAction=v.action;s.expires=now+TTL;return view(s);
 });
 api.post('/active-training/abandon',async(req,reply)=>{
  const user=await identify(req,reply);if(!user)return;
  const v=data(req);if(!exact(v,['id'])||typeof v.id!=='string')return error(reply,400,'INVALID_INPUT');
  const now=clock(),s=current(user.id,now);if(!s||s.id!==v.id)return error(reply,404,'TRAINING_NOT_FOUND');
  s.state=abandonActive(s.state,now);return view(s);
 });
}
