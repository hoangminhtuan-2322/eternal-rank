import {project,solveContourPose} from './projected-ik.mjs';
const TAU=2*Math.PI;
const smooth=t=>t*t*t*(10+t*(-15+6*t));
const sides=['left','right'];
// Offline steady forward walking trial, measured in source-art pixels.
// A fixed world-Z anchor during stance; quintic swing to next anchor.
// No inferred hidden anatomy, no game physics or authoritative movement.
export function projectedGait({time,neutral,stride=32,period=.9,support=.62,lift=7,pitch=Math.PI/7}){
 if(![time,stride,period,support,lift,pitch].every(Number.isFinite)||time<0||stride<=0||period<=0||support<=.5||support>=1||lift<0||pitch<0||pitch>=Math.PI/3)throw Error('Invalid gait');
 if(!neutral||!sides.every(s=>['hip','knee','foot'].every(k=>Array.isArray(neutral[s]?.[k])&&neutral[s][k].length===2&&neutral[s][k].every(Number.isFinite))))throw Error('Invalid neutral contour');
 const cycle=time/period,rootZ=cycle*stride,root=project([0,0,rootZ],pitch),phase=cycle%1;
 const pelvis=[2.2*Math.cos(TAU*(phase-support/2)),5+2.5*Math.cos(2*TAU*(phase-support/2))];
 const legs={};
 for(const [i,side] of sides.entries()){
  const n=neutral[side],offset=i*.5,clock=cycle+offset,step=Math.floor(clock),p=clock-step,planted=p<support;
  const t=planted?0:(p-support)/(1-support),anchorZ=(step-offset+support/2+smooth(t))*stride,depth=anchorZ-rootZ,raise=planted?0:lift*Math.sin(Math.PI*t)**2;
  const foot=[n.foot[0],n.foot[1]+depth*Math.sin(pitch)];
  const pose=solveContourPose({neutral:n,pelvis,foot,depth,lift:raise,bend:Math.min(1,.35+raise/Math.max(lift,1)),pitch});
  if(!pose.accepted)return {accepted:false,side,reason:pose.reason};
  legs[side]={...pose,planted,step,anchorZ,lift:raise,worldFoot:[pose.screen.foot[0]+root[0],pose.screen.foot[1]+root[1]]};
 }
 return {accepted:true,root,rootZ,pelvis,legs,armSway:Math.cos(TAU*phase)};
}
