import {WORLD,canStand,stepWalk,type Direction,type Point} from '../../../packages/game-core/src/exploration.ts';
import type {WorldPlayer} from '../../../packages/game-core/src/world-sync.ts';
const HORIZON=250,MAX_ERROR=48,MAX_LEAD=70;
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
function safeSegment(a:Point,b:Point){
 const steps=Math.max(1,Math.ceil(distance(a,b)/2));
 for(let i=1;i<=steps;i++)if(!canStand({x:a.x+(b.x-a.x)*i/steps,y:a.y+(b.y-a.y)*i/steps}))return false;
 return true;
}
/** Visual prediction only. Latest-input protocol is not a replayable command log. */
export class LocalPrediction{
 private authority:Point|undefined;
 private state:{position:Point;velocity:Point}|undefined;
 private displayed:Point|undefined;
 private offset:Point={x:0,y:0};
 private confirmedAt=0;
 private last=0;
 confirm(player:WorldPlayer,now:number,reset=false){
  const p={x:player.x,y:player.y};
  const old=this.displayed;
  this.authority=p;this.state={position:p,velocity:{x:player.vx,y:player.vy}};
  this.confirmedAt=this.last=now;
  this.offset=!reset&&old&&distance(old,p)<=MAX_ERROR&&safeSegment(p,old)?{x:old.x-p.x,y:old.y-p.y}:{x:0,y:0};
  this.displayed={x:p.x+this.offset.x,y:p.y+this.offset.y};
 }
 sample(now:number,dirs:ReadonlySet<Direction>,running:boolean,enabled:boolean):Point|undefined{
  if(!this.authority||!this.state)return;
  if(!enabled){this.stop();return {...this.authority};}
  const end=Math.min(now,this.confirmedAt+HORIZON),dt=Math.max(0,Math.min(50,end-this.last));
  this.last=Math.max(this.last,end);
  if(dt>0)this.state=stepWalk(this.state,dirs,dt,running);
  const p=this.state.position;
  const retention=Math.exp(-dt/85);
  this.offset={x:this.offset.x*retention,y:this.offset.y*retention};
  let result={x:p.x+this.offset.x,y:p.y+this.offset.y};
  if(distance(result,this.authority)>MAX_LEAD||!safeSegment(p,result)||!safeSegment(this.displayed??this.authority,result)){
   result=p;this.offset={x:0,y:0};
  }
  if(distance(result,this.authority)>MAX_LEAD||!canStand(result)){result={...this.authority};this.state={position:result,velocity:{x:0,y:0}};}
  this.displayed=result;return {...result};
 }
 stop(){if(this.authority){this.state={position:{...this.authority},velocity:{x:0,y:0}};this.displayed={...this.authority};this.offset={x:0,y:0};this.last=this.confirmedAt+HORIZON;}}
 clear(){this.authority=undefined;this.state=undefined;this.displayed=undefined;this.offset={x:0,y:0};}
}
