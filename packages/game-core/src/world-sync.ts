import {WORLD,stepWalk,type Direction,type Point,type HeroClass} from './exploration.ts';
import {OpenWorldCombat,parseOpenAction,type OpenAction,type CombatView} from './open-world-combat.ts';
import {arrivalSpawn,interactionError,landmarks,parseInteraction,transitionTrial,trialQuest,type TrialState,type InteractionView,type InteractionError} from './world-interaction.ts';
import {DUNGEON_GATE} from './shared-dungeon.ts';
import type {WorldLoadout} from './world-loadout.ts';
export const WORLD_CAP=50,TICK_MS=50,INPUT_TTL=650,PRESENCE_TTL=5000,RESUME_TTL=30000,INTEREST_RADIUS=650;
export type WorldInput={seq:number;mask:number;run:boolean};
export type WorldPlayer={id:string;name:string;kind:HeroClass;x:number;y:number;vx:number;vy:number};
export type WorldSnapshot={tick:number;ack:number;self:WorldPlayer;peers:WorldPlayer[];online:number};
export type WorldJoin={lease:string;snapshot:WorldSnapshot;combat?:CombatView};
export const directionsFromMask=(mask:number):ReadonlySet<Direction>=>new Set((['up','down','left','right'] as const).filter((_,i)=>!!(mask&(1<<i))));
export const maskFromDirections=(dirs:ReadonlySet<Direction>)=>['up','down','left','right'].reduce((mask,d,i)=>mask|(dirs.has(d as Direction)?1<<i:0),0);
export function parseWorldInput(value:unknown):WorldInput|undefined{
 if(!value||typeof value!=='object'||Array.isArray(value))return;
 const v=value as Record<string,unknown>;
 if(Object.keys(v).length!==3||typeof v.seq!=='number'||!Number.isSafeInteger(v.seq)||v.seq<1||typeof v.mask!=='number'||!Number.isInteger(v.mask)||v.mask<0||v.mask>15||typeof v.run!=='boolean')return;
 return {seq:v.seq,mask:v.mask,run:v.run};
}
type Identity={owner:string;id:string;name:string;kind:HeroClass;loadout?:WorldLoadout};
type Entry={identity:Identity;session:string;client:string;lease:string;position:Point;velocity:Point;input:WorldInput;seen:number;inputAt:number;verified:number;present:boolean;baseline?:WorldSnapshot;combatBaseline?:CombatView;trial?:TrialState;region:'surface'|'dungeon'};
type Result<T>={ok:true;value:T}|{ok:false;error:'WORLD_FULL'|'WORLD_IN_USE'|'WORLD_EXPIRED'|'STALE_INPUT'};
export class WorldEngine{
 private readonly actors=new Map<string,Entry>();
 private last:number;
 private ticks=0;
 private readonly combat?:OpenWorldCombat;
 private readonly interactive:boolean;
 private dungeon?:OpenWorldCombat;
 private dungeonSerial=0;
 private readonly epoch?:string;
 constructor(now=0,combatEpoch?:string,interactive=false){this.last=now;this.interactive=interactive;this.epoch=combatEpoch;if(combatEpoch)this.combat=new OpenWorldCombat(combatEpoch,interactive);}
 private fighter(e:Entry){return {...e.position,id:e.identity.id,kind:e.identity.kind,loadout:e.identity.loadout};}
 private combatFor(e:Entry){return e.region==='dungeon'?this.dungeon:this.combat;}
 private viewCombat(e:Entry,now:number){const p=this.fighter(e),v=this.combatFor(e)?.view(p,now);return v&&this.interactive?{...v,fieldQuest:trialQuest(e.trial,e.region==='dungeon'?this.combat!.ore(p,now):v.ore)}:v;}
 private releaseEmptyDungeon(){if(this.dungeon&&![...this.actors.values()].some(e=>e.region==='dungeon')){this.dungeon.clear();this.dungeon=undefined;}}
 private activeFighters(now:number,region:Entry['region']='surface'){return [...this.actors.values()].filter(e=>e.region===region&&(this.live(e,now)||!!this.combat&&e.position.y>=900&&now-e.seen<PRESENCE_TTL)).map(e=>this.fighter(e));}
 combatView(lease:string,session:string,now:number):CombatView|undefined{const b=this.binding(lease,session,now);const e=b&&this.actors.get(b.owner);return e&&this.viewCombat(e,now);}
 get size(){return this.actors.size;}
 private live(e:Entry,now:number){return e.present&&now-e.seen<PRESENCE_TTL;}
 private stop(e:Entry){e.input={seq:e.input.seq,mask:0,run:false};e.velocity={x:0,y:0};}
 advance(now:number){
  if(!Number.isFinite(now)||now<this.last)return;
  // Drop accumulated stall time rather than grant burst movement after a stalled server.
  if(now-this.last>100)this.last=now-100;
  while(this.last+TICK_MS<=now){
   this.last+=TICK_MS;this.ticks++;
   for(const [owner,e] of this.actors){
    if(this.last-e.seen>=RESUME_TTL){this.actors.delete(owner);continue;}
    if(!this.live(e,this.last)||this.last-e.inputAt>=INPUT_TTL){this.stop(e);continue;}
    if(this.combat&&!this.combatFor(e)?.alive(this.fighter(e),this.last)){this.stop(e);continue;}
    const state=stepWalk(e,directionsFromMask(e.input.mask),TICK_MS,e.input.run);
    e.position=state.position;e.velocity=state.velocity;
   }
   if(this.combat){
    const ids=new Set([...this.actors.values()].map(e=>e.identity.id));this.releaseEmptyDungeon();
    for(const region of ['surface','dungeon'] as const){const c=region==='surface'?this.combat:this.dungeon;if(!c)continue;c.retain(ids);c.tick(this.activeFighters(this.last,region),this.last,TICK_MS,id=>{for(const e of this.actors.values())if(e.identity.id===id&&e.region===region){e.position={...(region==='dungeon'?DUNGEON_GATE:WORLD.spawn)};this.stop(e);break;}});}
   }
  }
 }
 private player(e:Entry):WorldPlayer{
  return {id:e.identity.id,name:e.identity.name,kind:e.identity.kind,x:e.position.x,y:e.position.y,vx:e.velocity.x,vy:e.velocity.y};
 }
 private snapshot(e:Entry,now:number):WorldSnapshot{
  const peers:WorldPlayer[]=[];let online=0;
  for(const p of this.actors.values()){
   if(!this.live(p,now))continue;online++;
   if(p!==e&&p.region===e.region&&(p.position.x-e.position.x)**2+(p.position.y-e.position.y)**2<=INTEREST_RADIUS**2)peers.push(this.player(p));
  }
  return {tick:this.ticks,ack:e.input.seq,self:this.player(e),peers,online};
 }
 join(identity:Identity,session:string,client:string,lease:string,now:number):Result<WorldJoin>{
  this.advance(now);
  const prior=this.actors.get(identity.owner);
  if(prior&&this.live(prior,now)){
   if(prior.session!==session||prior.client!==client||prior.identity.id!==identity.id)return {ok:false,error:'WORLD_IN_USE'};
   prior.verified=now;
   return {ok:true,value:{lease:prior.lease,snapshot:this.snapshot(prior,now)}};
  }
  if(!prior&&this.actors.size>=WORLD_CAP)return {ok:false,error:'WORLD_FULL'};
  const position=prior?.identity.id===identity.id?{...prior.position}:this.interactive?arrivalSpawn([...this.actors.values()].map(e=>e.position)):{...WORLD.spawn};
  const e:Entry={identity:{...identity,loadout:prior?.identity.id===identity.id?prior.identity.loadout??identity.loadout:identity.loadout},session,client,lease,position,velocity:{x:0,y:0},input:{seq:0,mask:0,run:false},seen:now,inputAt:now,verified:now,present:true,region:prior?.identity.id===identity.id?prior.region:'surface',trial:prior?.identity.id===identity.id?prior.trial:undefined};
  this.actors.set(identity.owner,e);
  return {ok:true,value:{lease,snapshot:this.snapshot(e,now)}};
 }
 binding(lease:string,session:string,now:number){
  this.advance(now);
  for(const e of this.actors.values())if(e.lease===lease&&e.session===session&&this.live(e,now))return {owner:e.identity.owner,verified:e.verified};
 }
 verify(lease:string,session:string,owner:string,now:number){
  const e=this.actors.get(owner);
  if(!e||e.lease!==lease||e.session!==session||!this.live(e,now))return false;
  e.verified=now;return true;
 }
 baseline(lease:string,session:string,now:number):WorldSnapshot|undefined{
  const b=this.binding(lease,session,now);return b?this.actors.get(b.owner)?.baseline:undefined;
 }
 combatBaseline(lease:string,session:string,now:number):CombatView|undefined{const b=this.binding(lease,session,now);return b?this.actors.get(b.owner)?.combatBaseline:undefined;}
 exchange(lease:string,session:string,input:WorldInput,now:number,action?:OpenAction):Result<WorldSnapshot>{
  const binding=this.binding(lease,session,now);
  if(!binding)return {ok:false,error:'WORLD_EXPIRED'};
  const e=this.actors.get(binding.owner)!;
  if(!parseWorldInput(input)||input.seq<=e.input.seq||input.seq-e.input.seq>64)return {ok:false,error:'STALE_INPUT'};
  e.input={...input};e.inputAt=now;e.seen=now;
  if(action&&this.combat&&parseOpenAction(action))this.combatFor(e)?.act(this.fighter(e),action,now,new Set([...this.actors.values()].filter(p=>p.region===e.region&&this.live(p,now)).map(p=>p.identity.id)));
  const value=this.snapshot(e,now);e.baseline=value;e.combatBaseline=this.viewCombat(e,now);return {ok:true,value};
 }
 interact(lease:string,session:string,owner:string,request:unknown,now:number,fresh?:Identity):{ok:true;value:InteractionView}|{ok:false;error:InteractionError|'WORLD_EXPIRED'}{
  const b=this.binding(lease,session,now);if(!b||b.owner!==owner)return {ok:false,error:'WORLD_EXPIRED'};
  const input=parseInteraction(request);if(!input||!this.combat||!this.interactive)return {ok:false,error:'INVALID_INTERACTION'};
  const e=this.actors.get(owner)!,p=this.fighter(e),c=this.combatFor(e)!;
  if(e.region==='dungeon'&&input.landmark!=='gate')return {ok:false,error:'WRONG_REGION'};
  const error=interactionError(e.position,c.alive(p,now),input.landmark);if(error)return {ok:false,error};
  const ore=this.combat.ore(p,now);
  if((input.verb==='enter-dungeon'||input.verb==='exit-dungeon')&&e.position.y>=900)return {ok:false,error:'OUT_OF_RANGE'};
  if(input.verb==='refresh-loadout'){
   if(e.region!=='surface'||!fresh||fresh.owner!==owner||fresh.id!==e.identity.id||fresh.kind!==e.identity.kind||!fresh.loadout)return {ok:false,error:'LOADOUT_UNAVAILABLE'};
   this.combat.refreshLoadout(p,fresh.loadout);this.dungeon?.refreshLoadout(p,fresh.loadout);e.identity={...e.identity,loadout:{...fresh.loadout}};
  }else if(input.verb==='enter-dungeon'){
   if(e.region!=='surface')return {ok:false,error:'WRONG_REGION'};
   if(this.dungeon?.dungeonView(now)?.status==='cleared')return {ok:false,error:'DUNGEON_CLOSED'};
   if(!this.dungeon)this.dungeon=new OpenWorldCombat(this.epoch+'-d'+(++this.dungeonSerial),false,true);
   e.region='dungeon';this.stop(e);
  }else if(input.verb==='exit-dungeon'){
   if(e.region!=='dungeon')return {ok:false,error:'WRONG_REGION'};
   e.region='surface';this.stop(e);this.releaseEmptyDungeon();
  }else{
   const next=transitionTrial(e.trial,ore,input.verb);if(next.error)return {ok:false,error:next.error};e.trial=next.state;
  }
  this.stop(e);e.verified=now;
  return {ok:true,value:{landmark:input.landmark,window:landmarks.find(l=>l.id===input.landmark)!.window,quest:trialQuest(e.trial,ore),region:e.region}};
 }
 leave(lease:string,session:string,now:number){
  const binding=this.binding(lease,session,now);if(!binding)return false;
  const e=this.actors.get(binding.owner)!;this.stop(e);e.present=false;e.seen=now;return true;
 }
 revoke(lease:string,session:string,now:number){
  const binding=this.binding(lease,session,now);if(binding){if(this.combat){const e=this.actors.get(binding.owner)!;this.stop(e);e.present=false;}else this.actors.delete(binding.owner);}
 }
 revokeSession(session:string){for(const [owner,e] of this.actors)if(e.session===session){if(this.combat){this.stop(e);e.present=false;}else this.actors.delete(owner);}}
 clear(){this.actors.clear();this.combat?.clear();this.dungeon?.clear();this.dungeon=undefined;}
}
