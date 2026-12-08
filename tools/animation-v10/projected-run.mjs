import {project,solveContourPose} from './projected-ik.mjs';
const sides=['left','right'];
const smooth=t=>t*t*t*(10+t*(-15+6*t));
// Offline constant-speed forward run in source-art units, not game movement.
// Flight occurs twice per cycle; the pelvis follows a bounded ballistic arc.
export function projectedRun({time,neutral,stride=44,period=.72,support=.42,lift=10,pitch=Math.PI/7,yaw=0}){
 if(![time,stride,period,support,lift,pitch,yaw].every(Number.isFinite)||time<0||stride<=0||period<=0||support<=0||support>=.5||lift<=0||pitch<0||pitch>=Math.PI/3)throw Error('Invalid run');
 if(!neutral||!sides.every(s=>['hip','knee','foot'].every(k=>Array.isArray(neutral[s]?.[k])&&neutral[s][k].length===2&&neutral[s][k].every(Number.isFinite))))throw Error('Invalid contour');
 const cycle=time/period,phase=cycle%1,half=phase%0.5,air=half>=support;
 const t=air?(half-support)/(.5-support):0;
 const flight=air?4*3*t*(1-t):0;
 const direction=[Math.sin(yaw),Math.cos(yaw)],rootXZ=direction.map(v=>v*cycle*stride),root=project([rootXZ[0],0,rootXZ[1]],pitch);
 const pelvis=[1.5*Math.sin(2*Math.PI*phase),8+1.5*Math.cos(4*Math.PI*phase)-flight];
 const legs={};
 for(const [i,side] of sides.entries()){
  const n=neutral[side],offset=i*.5,clock=cycle+offset,step=Math.floor(clock),p=clock-step,planted=p<support;
  const swing=planted?0:(p-support)/(1-support),anchor=(step-offset+support/2+smooth(swing))*stride;
  const rel=anchor-cycle*stride,depth=rel*direction[1],raise=planted?0:lift*Math.sin(Math.PI*swing)**2;
  const foot=[n.foot[0]+rel*direction[0],n.foot[1]+depth*Math.sin(pitch)];
  const pose=solveContourPose({neutral:n,pelvis,foot,depth,lift:raise,yaw,bend:.18+.72*Math.min(1,raise/lift),pitch});
  if(!pose.accepted)return {accepted:false,reason:pose.reason,side};
  legs[side]={...pose,planted,step,lift:raise,worldFoot:pose.screen.foot.map((x,i)=>x+root[i])};
 }
 return {accepted:true,airborne:!legs.left.planted&&!legs.right.planted,flight,root,rootXZ,pelvis,legs,armSway:1.4*Math.cos(2*Math.PI*phase),shoulder:-.045*Math.cos(2*Math.PI*phase)};
}
