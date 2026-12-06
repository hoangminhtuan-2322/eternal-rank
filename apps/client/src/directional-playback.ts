import {headingFor,selectFrame,type Heading,type Action,type Selection} from './directional-atlas.ts';

export type DirectionalInput={dx:number;dy:number;travel:number;running:boolean;scale:number;reduced:boolean;intent?:{x:number;y:number};dt?:number;committedIntent?:boolean;reset?:boolean;allowed?:boolean;guard?:boolean;attack?:number;dodge?:number};
export type DirectionalPose={heading:Heading;action:Action;phase:number};
/** Presentation-only state. A pre-rendered frame is not a continuous planted-foot rig. */
export class DirectionalPlayback{
 private heading:Heading='S';
 private phase=0;
 private pending:Heading|undefined;
 private heldMs=0;
 reset(){this.phase=0;this.heading='S';this.pending=undefined;this.heldMs=0;}
 private face(input:DirectionalInput){
  const aim=input.intent;
  if(!aim||input.attack!==undefined||input.dodge!==undefined){this.pending=undefined;this.heldMs=0;this.heading=headingFor(input.dx,input.dy,this.heading);return;}
  if(!aim.x&&!aim.y){this.pending=undefined;this.heldMs=0;return;}
  const next=headingFor(aim.x,aim.y,this.heading);
  if(input.committedIntent){this.heading=next;this.pending=undefined;this.heldMs=0;return;}
  // A diagonal chord commonly releases one key a tick earlier. Hold the
  // last diagonal briefly, but permit a deliberate cardinal turn after 100ms.
  if(this.heading.length===2&&next.length===1&&this.heading.includes(next)){
   if(this.pending!==next){this.pending=next;this.heldMs=0;}
   this.heldMs+=Math.max(0,Math.min(50,input.dt??0));
   if(this.heldMs<100)return;
  }
  this.heading=next;this.pending=undefined;this.heldMs=0;
 }
 sample(input:DirectionalInput):DirectionalPose|undefined{
  if(input.reset)this.reset();
  if(input.allowed===false||input.guard||input.reduced||input.reset||!Number.isFinite(input.travel)||!Number.isFinite(input.scale)||input.scale<=0)return undefined;
  this.face(input);
  if(input.dodge!==undefined&&Number.isFinite(input.dodge))return {heading:this.heading,action:'dodge',phase:input.dodge};
  if(input.attack!==undefined&&Number.isFinite(input.attack))return {heading:this.heading,action:'attack',phase:input.attack};
  if(input.travel<=.001)return {heading:this.heading,action:'idle',phase:0};
  const action=input.running?'run':'walk';
  // The atlas is exported at 1.05 px/model unit. Preserve phase when switching speed.
  this.phase=(this.phase+input.travel/((input.running?42:34)*1.05*input.scale))%1;
  return {heading:this.heading,action,phase:this.phase};
 }
}
export function resolveDirectional(index:ReadonlyMap<Action,ReadonlyMap<string,Selection>>,pose:DirectionalPose|undefined){
 if(!pose)return undefined;
 const frames=index.get(pose.action);
 return frames?selectFrame(frames,pose.heading,pose.action,pose.phase):undefined;
}
export function localDirectionalEnabled(flag:unknown,hostname:string){
 return flag==='1'&&['localhost','127.0.0.1','[::1]'].includes(hostname);
}
