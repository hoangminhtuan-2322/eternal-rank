import {maskFromDirections,type WorldSnapshot,type WorldPlayer,type WorldJoin} from '../../../packages/game-core/src/world-sync.ts';
import {decodeWorldPacket} from '../../../packages/game-core/src/world-delta.ts';
import type {CombatView,OpenAction} from '../../../packages/game-core/src/open-world-combat.ts';
import {validCombat,decodeCombat} from '../../../packages/game-core/src/combat-delta.ts';
import {landmarks,validTrialQuest,type InteractionInput,type InteractionView} from '../../../packages/game-core/src/world-interaction.ts';
import {LocalPrediction} from './world-prediction.ts';
import {WORLD_INPUT_POLL_MS,urgentInputDelay,inputIntentChanged} from './world-input-cadence.ts';
import {canStand,type Direction,type Point} from '../../../packages/game-core/src/exploration.ts';
export type WorldConnection='connecting'|'online'|'reconnecting'|'in-use'|'unauthorized';
const api=(import.meta.env?.VITE_API_URL||'http://localhost:3001').replace(/\/$/,'')+'/api/world';
const validPlayer=(v:WorldPlayer)=>v&&typeof v.id==='string'&&typeof v.name==='string'&&['berserker','ranger','elementalist'].includes(v.kind)&&canStand(v)&&Number.isFinite(v.vx)&&Number.isFinite(v.vy);
function valid(v:WorldSnapshot):boolean{return !!v&&Number.isSafeInteger(v.tick)&&v.tick>=0&&Number.isSafeInteger(v.ack)&&v.ack>=0&&validPlayer(v.self)&&Array.isArray(v.peers)&&v.peers.length<=49&&v.peers.every(validPlayer)&&Number.isInteger(v.online)&&v.online>=1&&v.online<=50;}
export class WorldBuffer{
 private previous:WorldSnapshot|undefined;
 private current:WorldSnapshot|undefined;
 private arrived=0;
 private interval=200;
 push(snapshot:WorldSnapshot,now:number,reset=false){
  if(!valid(snapshot))throw Error('INVALID_WORLD_SNAPSHOT');
  if(!reset&&this.current&&(snapshot.tick<this.current.tick||snapshot.ack<this.current.ack))throw Error('STALE_WORLD_SNAPSHOT');
  const rendered=reset?undefined:this.sample(now);
  this.previous=!reset&&this.current&&rendered?{...this.current,self:{...this.current.self,...rendered.self},peers:rendered.peers}:undefined;
  this.current=snapshot;
  this.interval=Math.max(100,Math.min(500,now-this.arrived));this.arrived=now;
 }
 clear(){this.previous=undefined;this.current=undefined;}
 latest(){return this.current;}
 sample(now:number):{self:Point;peers:WorldPlayer[]}|undefined{
  if(!this.current)return;
  const c=this.current,p=this.previous,t=p?Math.max(0,Math.min(1,(now-this.arrived)/this.interval)):1;
  const blend=(next:WorldPlayer,old:WorldPlayer|undefined):WorldPlayer=>{
   if(!old||old.id!==next.id)return next;
   const x=old.x+(next.x-old.x)*t,y=old.y+(next.y-old.y)*t;
   return canStand({x,y})?{...next,x,y}:next;
  };
  return {self:blend(c.self,p?.self),peers:now-this.arrived>1200?[]:c.peers.map(v=>blend(v,p?.peers.find(o=>o.id===v.id)))};
 }
}
export function connectWorld(options:{expectCombat?:boolean;expectInteractive?:boolean;combat?:(v:CombatView|undefined)=>void;input:()=>ReadonlySet<Direction>;running:()=>boolean;status:(s:WorldConnection)=>void;clearInput:()=>void;snapshot:(s:WorldSnapshot)=>void}){
 const buffer=new WorldBuffer(),prediction=new LocalPrediction(),client=crypto.randomUUID();
 let connected=false,base=0,combat:CombatView|undefined;
 let pending:{action:OpenAction;until:number}|undefined;
 let interactionController:AbortController|undefined;
 let pollIdle:Promise<void>=Promise.resolve();
 let portalSync=false;
 function checkCombat(v:unknown,id:string):CombatView|undefined{if(options.expectCombat!==undefined&&options.expectCombat!==(v!==undefined))throw Error('COMBAT_FLAG_MISMATCH');if(v===undefined)return;if(!validCombat(v)||v.selfId!==id||(options.expectInteractive!==undefined&&options.expectInteractive!==!!v.fieldQuest))throw Error('INVALID_COMBAT');return v;}
 function receiveCombat(v:CombatView|undefined){combat=v;portalSync=false;options.combat?.(v);}
 const available=()=>!document.hidden&&navigator.onLine!==false;
 function report(s:WorldConnection){connected=s==='online';if(!connected){interactionController?.abort();prediction.stop();pending=undefined;options.combat?.(undefined);}options.status(s);}
 let alive=true,lease='',seq=0,timer=0,controller:AbortController|undefined,failures=0,terminal=false;
 let polling=false,dueAt=Infinity,lastStarted=-Infinity,sentMask=0,sentRun=false;
 const intent=()=>{const mask=maskFromDirections(portalSync||combat?.hp===0?new Set<Direction>():options.input());return {mask,run:mask!==0&&!portalSync&&combat?.hp!==0&&options.running()};};
 const schedulePoll=(delay:number)=>{if(!alive||terminal)return;clearTimeout(timer);dueAt=performance.now()+delay;timer=window.setTimeout(()=>{dueAt=Infinity;void poll();},delay);};
 const wantsFlush=()=>{const v=intent();return !portalSync&&combat?.hp!==0&&(inputIntentChanged(v.mask,v.run,sentMask,sentRun)||!!pending&&pending.until>=performance.now());};
 const wakeInput=()=>{if(!alive||terminal||!connected||!lease||!available()||interactionController||polling||!wantsFlush())return;const now=performance.now(),delay=urgentInputDelay(now,lastStarted);if(now+delay<dueAt)schedulePoll(delay);};
 const post=async(path:string,body:object)=>{
  const c=new AbortController();controller=c;
  const timeout=window.setTimeout(()=>c.abort(),2500);
  try{const response=await fetch(api+path,{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:c.signal});return {status:response.status,value:await response.json()};}
  finally{clearTimeout(timeout);if(controller===c)controller=undefined;}
 };
 async function poll(){
  if(!alive||terminal||polling)return;
  if(interactionController){schedulePoll(50);return;}
  // Even a portal/interact retry must honor the minimum input-start gap.
  if(lease){const wait=urgentInputDelay(performance.now(),lastStarted);if(wait>0){schedulePoll(wait);return;}}
  polling=true;
  let settle!:()=>void;pollIdle=new Promise<void>(resolve=>{settle=resolve;});
  let delay=WORLD_INPUT_POLL_MS;
  try{
   if(!available()){options.clearInput();report('reconnecting');delay=1000;return;}
   if(!lease){
    const r=await post('/join',{client});if(!alive)return;
    if(r.status===401){report('unauthorized');terminal=true;return;}
    if(r.status===409&&r.value?.error==='WORLD_IN_USE'){report('in-use');delay=1800;return;}
    if(r.status!==200)throw Error('JOIN');
    const joined=r.value as WorldJoin;if(typeof joined.lease!=='string'||!valid(joined.snapshot))throw Error('INVALID_JOIN');
    const accepted=checkCombat(joined.combat,joined.snapshot.self.id),now=performance.now();
    buffer.push(joined.snapshot,now,true);prediction.confirm(joined.snapshot.self,now,true);
    lease=joined.lease;seq=joined.snapshot.ack;base=0;sentMask=0;sentRun=false;receiveCombat(accepted);options.snapshot(joined.snapshot);
   }else{
    const {mask,run}=intent();
    const action=!portalSync&&pending&&pending.until>=performance.now()?pending.action:undefined;pending=undefined;
    lastStarted=performance.now();sentMask=mask;sentRun=run;
    const r=await post('/input',{lease,seq:++seq,mask,run,base,...(action?{action}:{})});if(!alive)return;
    if(r.status===401){options.clearInput();report('unauthorized');terminal=true;return;}
    if(r.status===404||r.value?.error==='STALE_INPUT'){lease='';base=0;options.clearInput();report('reconnecting');delay=500;return;}
    if(r.status!==200)throw Error('SYNC');
    const envelope=r.value&&!Array.isArray(r.value)&&typeof r.value==='object'&&Object.hasOwn(r.value,'world');
    const snapshot=decodeWorldPacket(envelope?r.value.world:r.value,base?buffer.latest():undefined);
    if(!snapshot||snapshot.ack!==seq){base=0;throw Error('INVALID_WIRE');}
    const decoded=envelope?decodeCombat(r.value.combat,base?combat:undefined,base,seq):undefined;
    if(envelope&&(!decoded||decoded.selfId!==snapshot.self.id)){base=0;throw Error('COMBAT_IDENTITY');}
    const accepted=checkCombat(decoded,snapshot.self.id),now=performance.now();
    const regionChanged=accepted?.epoch!==combat?.epoch;
    if(regionChanged){options.clearInput();pending=undefined;}
    buffer.push(snapshot,now,regionChanged);prediction.confirm(snapshot.self,now,regionChanged||!connected||accepted?.hp===0);
    receiveCombat(accepted);base=snapshot.ack;options.snapshot(snapshot);
   }
   failures=0;if(available())report('online');else{options.clearInput();report('reconnecting');}
  }catch{if(alive){base=0;options.clearInput();report('reconnecting');delay=Math.min(2000,250*2**Math.min(++failures,3));}}
  finally{polling=false;settle();if(alive&&!terminal){schedulePoll(delay);wakeInput();}}
 }
 const suspend=()=>{if(alive&&!terminal&&!available()){options.clearInput();report('reconnecting');controller?.abort();}};
 window.addEventListener('offline',suspend);document.addEventListener('visibilitychange',suspend);
 report('connecting');void poll();
 return {buffer,async interact(input:InteractionInput):Promise<{ok:true;value:InteractionView}|{ok:false;error:string}>{
  if(!alive||!connected||!available()||!combat?.hp||!lease||interactionController||portalSync)return {ok:false,error:'WORLD_UNAVAILABLE'};
  const currentLease=lease,c=new AbortController();interactionController=c;pending=undefined;options.clearInput();
  const timeout=window.setTimeout(()=>c.abort(),2500);
  try{
   // Do not overlap a movement/action exchange with a portal or merchant transaction.
   await pollIdle;
   if(!alive||!connected||!available()||lease!==currentLease||c.signal.aborted)return {ok:false,error:'WORLD_UNAVAILABLE'};
   if(input.verb==='enter-dungeon'||input.verb==='exit-dungeon')portalSync=true;
   const response=await fetch(api+'/interact',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({lease:currentLease,...input}),signal:c.signal});const v=await response.json();
   if(!alive||!connected||lease!==currentLease||c.signal.aborted)return {ok:false,error:'WORLD_UNAVAILABLE'};
   if(!response.ok)return {ok:false,error:typeof v.error==='string'?v.error:'INTERACTION_FAILED'};
   const l=landmarks.find(l=>l.id===input.landmark),q=v.quest;
   if(!l||v.landmark!==l.id||v.window!==l.window||!validTrialQuest(q)||(options.expectInteractive&& !['surface','dungeon'].includes(v.region))||(input.verb==='enter-dungeon'&&v.region!=='dungeon')||(input.verb==='exit-dungeon'&&v.region!=='surface'))return {ok:false,error:'INVALID_INTERACTION'};
   return {ok:true,value:v as InteractionView};
  }catch{return {ok:false,error:'WORLD_UNAVAILABLE'};}finally{clearTimeout(timeout);if(interactionController===c)interactionController=undefined;}
 },action(action:OpenAction){if(!connected||!available()||!combat||!combat.hp||pending||interactionController||portalSync)return false;pending={action,until:performance.now()+400};wakeInput();return true;},notifyInput(){wakeInput();},cancelAction(){pending=undefined;},sample(now:number){const view=buffer.sample(now);if(!view)return;const self=prediction.sample(now,options.input(),options.running(),connected&&available()&&!portalSync&&combat?.hp!==0);return {self:self??view.self,peers:connected&&available()?view.peers:[],combat:connected&&available()?combat:undefined};},dispose(){alive=false;interactionController?.abort();window.removeEventListener('offline',suspend);document.removeEventListener('visibilitychange',suspend);clearTimeout(timer);controller?.abort();if(lease)void fetch(api+'/leave',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({lease}),keepalive:true}).catch(()=>{});buffer.clear();prediction.clear();}};
}
