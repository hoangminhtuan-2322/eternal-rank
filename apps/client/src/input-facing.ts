import type {Direction,Point} from '../../../packages/game-core/src/exploration.ts';

const vector=(directions:ReadonlySet<Direction>):Point=>({
 x:Number(directions.has('right'))-Number(directions.has('left')),
 y:Number(directions.has('down'))-Number(directions.has('up')),
});
const diagonal=(p:Point)=>!!p.x&&!!p.y;
const cardinal=(p:Point)=>!!p.x!==!!p.y;

/** Presentation intent, independent of simulation delta and keyboard aliases.
 * A release-only chord retains its facing until the remaining key produces
 * deliberate travel. New presses take effect immediately. */
export class InputFacing{
 private aim:Point={x:0,y:1};
 private previous:Point={x:0,y:0};
 private pending:Point|undefined;
 private distance=0;
 reset(){this.aim={x:0,y:1};this.previous={x:0,y:0};this.pending=undefined;this.distance=0;}
 change(directions:ReadonlySet<Direction>,pressed:boolean){
  const next=vector(directions),prev=this.previous;
  this.previous=next;
  if(next.x===prev.x&&next.y===prev.y)return;
  if(!next.x&&!next.y){this.pending=undefined;this.distance=0;return;}
  if(!pressed&&diagonal(this.aim)&&cardinal(next)&&(next.x===this.aim.x||next.y===this.aim.y)){
   this.pending=next;this.distance=0;return;
  }
  this.aim=next;this.pending=undefined;this.distance=0;
 }
 /** Use actual displacement along the remaining key, not wall-clock delay. */
 sample(dx:number,dy:number):Point{
  if(this.pending&&Number.isFinite(dx)&&Number.isFinite(dy)){
   this.distance+=Math.max(0,dx*this.pending.x+dy*this.pending.y);
   if(this.distance>=16){this.aim=this.pending;this.pending=undefined;this.distance=0;}
  }
  return {...this.aim};
 }
}
