// Client-only request serialization. Never replay a mutation after an uncertain result.
export class BattleSyncGate {
 private running=false;
 private verified=false;
 private stopped=false;
 private failures=0;
 private retryAt=0;
 get ready(){return this.verified&&!this.stopped;}
 begin(write:boolean,now:number,manual=false){
  if(this.running||(write&&!this.ready)||(!manual&&(this.stopped||now<this.retryAt)))return false;
  this.running=true;return true;
 }
 finish(result:'verified'|'uncertain'|'unauthorized',now:number){
  this.running=false;
  this.verified=result==='verified';
  this.stopped=result==='unauthorized';
  if(result==='verified'){this.failures=0;this.retryAt=0;}
  else if(result==='uncertain'){this.failures=Math.min(5,this.failures+1);this.retryAt=now+1000*2**(this.failures-1);}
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
