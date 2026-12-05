import {retryJitter} from './network-sync.ts';
// Client-only request serialization. Never replay a mutation after an uncertain result.
export class BattleSyncGate<T=never> {
 private running:'read'|'write'|null=null;
 private deferred?:{intent:T;id:string;seq:number;at:number};
 private verified=false;
 private stopped=false;
 private failures=0;
 private retryAt=0;
 private readonly random:()=>number;
 constructor(random:()=>number=()=>0){this.random=random;}
 get ready(){return this.verified&&!this.stopped;}
 get reading(){return this.running==='read';}
 // Only a new, unsent user intent may wait behind a verified read, never a POST.
 deferDuringRead(intent:T,id:string,seq:number,now:number){
  if(!this.reading||!this.ready||this.deferred||!Number.isFinite(now))return false;
  this.deferred={intent,id,seq,at:now};return true;
 }
 takeDeferred(id:string|undefined,seq:number|undefined,active:boolean,now:number){
  const d=this.deferred;this.deferred=undefined;
  if(!d||this.running||!this.ready||!active||d.id!==id||d.seq!==seq||!Number.isFinite(now)||now<d.at||now-d.at>2000)return undefined;
  return d.intent;
 }
 begin(write:boolean,now:number,manual=false){
  if(this.running||(write&&!this.ready)||(!manual&&(this.stopped||now<this.retryAt)))return false;
  this.running=write?'write':'read';return true;
 }
 finish(result:'verified'|'uncertain'|'unauthorized',now:number){
  this.running=null;
  if(result!=='verified')this.deferred=undefined;
  this.verified=result==='verified';
  this.stopped=result==='unauthorized';
  if(result==='verified'){this.failures=0;this.retryAt=0;}
  else if(result==='uncertain'){this.failures=Math.min(5,this.failures+1);this.retryAt=now+retryJitter(this.failures-1,this.random(),1000,16000);}
 }
 shouldPoll(active:boolean,visible:boolean,now:number){return visible&&!this.running&&!this.stopped&&now>=this.retryAt&&(active||!this.verified);}
}
// A read started before a mutation or newer read must not overwrite its result.
export class ReadFence {
 private version=0;
 begin(){return ++this.version;}
 invalidate(){this.version++;}
 accepts(token:number){return token===this.version;}
}
// Use the live monotonic clock at dispatch, not the last React timer render.
export function freshBattleSnapshot(serverNow:number,deadline:number,receivedAt:number,localNow:number){
 if(![serverNow,deadline,receivedAt,localNow].every(Number.isFinite))return false;
 const age=localNow-receivedAt;
 return age>=0&&age<=2000&&serverNow+age<deadline;
}
