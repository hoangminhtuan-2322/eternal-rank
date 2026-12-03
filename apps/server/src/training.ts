import {randomUUID} from 'node:crypto';
import type {FastifyInstance,FastifyRequest} from 'fastify';
import type {Db} from './db.ts';
import {createCombat,advanceCombat,isHero,isWeapon,isEnemy,isAction,type CombatState,type CombatEvent,type Action} from '../../../packages/game-core/src/combat.ts';
type Session={id:string;state:CombatState;events:CombatEvent[];expires:number;lastAt:number;lastAction?:Action;lastSeq?:number};
const TTL=15*60*1000,MIN_ACTION_MS=250;
function payload(req:FastifyRequest){return req.body&&typeof req.body==='object'&&!Array.isArray(req.body)?req.body as Record<string,unknown>:{};}
function exact(v:Record<string,unknown>,keys:string[]){return Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));}
function view(s:Session){return {id:s.id,state:s.state,events:s.events,rewardsEnabled:false};}
export function installTraining(api:FastifyInstance,db:Db|undefined,auth:(req:FastifyRequest)=>Promise<{id:string}|null>){
 const sessions=new Map<string,Session>();
 const current=(id:string,now:number)=>{const s=sessions.get(id);if(s&&s.expires<=now){sessions.delete(id);return undefined;}return s;};
 api.post('/training/start',async(req,reply)=>{
  const user=await auth(req);if(!user)return reply.code(401).send({error:'UNAUTHORIZED'});
  const data=payload(req);
  if(!exact(data,['weapon','enemy'])||!isWeapon(data.weapon)||!isEnemy(data.enemy))return reply.code(400).send({error:'INVALID_INPUT'});
  const c=(await db!.query('SELECT class_id FROM er.characters WHERE owner_id=$1',[user.id])).rows[0];
  if(!c||!isHero(c.class_id))return reply.code(409).send({error:'CHARACTER_REQUIRED'});
  const now=Date.now();
  for(const [id,s] of sessions)if(s.expires<=now)sessions.delete(id);
  const old=current(user.id,now);
  if(old?.state.outcome==='active')return view(old);
  if(!old&&sessions.size>=50)return reply.code(503).send({error:'TRY_LATER'});
  const s:Session={id:randomUUID(),state:createCombat(c.class_id,data.weapon,data.enemy),events:[],expires:now+TTL,lastAt:now-MIN_ACTION_MS};
  sessions.set(user.id,s);return reply.code(201).send(view(s));
 });
 api.get('/training',async(req,reply)=>{
  const user=await auth(req);if(!user)return reply.code(401).send({error:'UNAUTHORIZED'});
  const s=current(user.id,Date.now());return s?view(s):reply.code(404).send({error:'TRAINING_NOT_FOUND'});
 });
 api.post('/training/action',async(req,reply)=>{
  const user=await auth(req);if(!user)return reply.code(401).send({error:'UNAUTHORIZED'});
  const data=payload(req);
  if(!exact(data,['id','seq','action'])||typeof data.id!=='string'||typeof data.seq!=='number'||!Number.isSafeInteger(data.seq)||data.seq<1||!isAction(data.action))return reply.code(400).send({error:'INVALID_INPUT'});
  const now=Date.now(),s=current(user.id,now);
  if(!s||s.id!==data.id)return reply.code(404).send({error:'TRAINING_NOT_FOUND'});
  // No await between sequence validation and state replacement: single-process atomic transition.
  if(data.seq===s.lastSeq&&data.action===s.lastAction)return view(s);
  if(data.seq!==s.state.turn+1)return reply.code(409).send({error:'STALE_ACTION'});
  if(now-s.lastAt<MIN_ACTION_MS)return reply.code(429).send({error:'TRY_LATER'});
  const next=advanceCombat(s.state,data.action);
  if(!next.ok)return reply.code(409).send({error:next.reason});
  s.state=next.state;s.events=next.events;s.lastSeq=data.seq;s.lastAction=data.action;s.lastAt=now;s.expires=now+TTL;
  return view(s);
 });
}
