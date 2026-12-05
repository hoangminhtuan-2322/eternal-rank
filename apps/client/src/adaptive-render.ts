// Presentation-only budget. Never controls simulation, battle cues or reward logic.
export type FrameLimit=0|30|60|120;
export function boundedFrameDelta(delta:number,max:number){
 return Number.isFinite(delta)?Math.min(max,Math.max(0,delta)):0;
}
export function sameMembers<T>(a:ReadonlySet<T>,b:ReadonlySet<T>){
 return a.size===b.size&&[...a].every(value=>b.has(value));
}
export function cameraNeeded(first:boolean,visible:boolean,localMotion=false){
 return first||visible||localMotion;
}
export class AdaptiveDecorations{
 private start:number|undefined;
 private last:number|undefined;
 private frames=0;
 private slow=0;
 private healthy=0;
 private multiplier:1|2=1;
 sample(time:number,visible:boolean,limit:FrameLimit):1|2{
  if(!visible||!Number.isFinite(time)||this.last===undefined||time<this.last||time-this.last>2000){
   this.start=visible&&Number.isFinite(time)?time:undefined;
   this.last=this.start;this.frames=0;this.slow=0;this.healthy=0;this.multiplier=1;
   return this.multiplier;
  }
  this.last=time;this.frames++;
  const elapsed=time-this.start!;
  if(elapsed<1000)return this.multiplier;
  const fps=this.frames*1000/elapsed;
  this.frames=0;this.start=time;
  // A 60Hz screen is healthy even when the requested cap is 120 or automatic.
  const target=limit===30?30:60;
  if(fps<target*.75){this.slow++;this.healthy=0;}
  else if(fps>=target*.9){this.healthy++;this.slow=0;}
  else{this.slow=0;this.healthy=0;}
  if(this.slow>=3)this.multiplier=2;
  if(this.healthy>=5)this.multiplier=1;
  return this.multiplier;
 }
}
