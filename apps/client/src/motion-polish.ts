// Presentation only: bounded turns, pose blending and actual render cadence.
export type HeadingVector={x:number;y:number};
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
export function turnHeading(current:HeadingVector,target:HeadingVector,dt:number,reset=false):HeadingVector{
 const length=Math.hypot(target.x,target.y);
 if(!Number.isFinite(length)||length<.001)return current;
 const aim=Math.atan2(target.y,target.x);
 if(reset||!Number.isFinite(current.x)||!Number.isFinite(current.y)||Math.hypot(current.x,current.y)<.001)return {x:Math.cos(aim),y:Math.sin(aim)};
 const angle=Math.atan2(current.y,current.x),diff=Math.atan2(Math.sin(aim-angle),Math.cos(aim-angle));
 const step=clamp(Number.isFinite(dt)?dt:0,0,100)*Math.PI/180*1.8;
 const next=angle+clamp(diff,-step,step);
 return {x:Math.cos(next),y:Math.sin(next)};
}
export type BodyPose={sx:number;sy:number;angle:number;alpha:number};
export function blendBodyPose(previous:BodyPose,target:BodyPose,dt:number,reduced:boolean):BodyPose{
 if(reduced)return target;
 const weight=1-Math.exp(-clamp(Number.isFinite(dt)?dt:0,0,100)/45);
 return {sx:previous.sx+(target.sx-previous.sx)*weight,sy:previous.sy+(target.sy-previous.sy)*weight,angle:previous.angle+(target.angle-previous.angle)*weight,alpha:target.alpha};
}
export class RenderCadence{
 private last:number|undefined;
 private samples:number[]=[];
 private elapsed=0;
 sample(now:number,visible:boolean){
  if(!visible||!Number.isFinite(now)||this.last===undefined||now<=this.last||now-this.last>1000){this.last=visible&&Number.isFinite(now)?now:undefined;this.samples=[];this.elapsed=0;return;}
  const delta=now-this.last;this.last=now;this.samples.push(delta);this.elapsed+=delta;
  if(this.elapsed<1000&&this.samples.length<240)return;
  const sorted=[...this.samples].sort((a,b)=>a-b),n=sorted.length;
  const result={count:n,fps:n*1000/this.elapsed,p50:sorted[Math.ceil(n*.5)-1],p95:sorted[Math.ceil(n*.95)-1],max:sorted[n-1]};
  this.samples=[];this.elapsed=0;return result;
 }
}
