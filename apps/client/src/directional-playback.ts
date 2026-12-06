import {headingFor,selectFrame,type Heading,type Action,type Selection} from './directional-atlas.ts';

export type DirectionalInput={dx:number;dy:number;travel:number;running:boolean;scale:number;reduced:boolean;reset?:boolean;allowed?:boolean;guard?:boolean;attack?:number;dodge?:number};
export type DirectionalPose={heading:Heading;action:Action;phase:number};
/** Presentation-only state. A pre-rendered frame is not a continuous planted-foot rig. */
export class DirectionalPlayback{
 private heading:Heading='S';
 private phase=0;
 reset(){this.phase=0;this.heading='S';}
 sample(input:DirectionalInput):DirectionalPose|undefined{
  if(input.reset)this.reset();
  if(input.allowed===false||input.guard||input.reduced||input.reset||!Number.isFinite(input.travel)||!Number.isFinite(input.scale)||input.scale<=0)return undefined;
  this.heading=headingFor(input.dx,input.dy,this.heading);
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
