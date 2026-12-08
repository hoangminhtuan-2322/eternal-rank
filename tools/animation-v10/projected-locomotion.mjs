import {project,unproject,solveProjectedLeg,solveContourPose} from './projected-ik.mjs';
const H=1/120,TAU=2*Math.PI,sides=['left','right'];
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,k)=>a.map(v=>v*k),norm=a=>Math.hypot(...a);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>add(a,mul(sub(b,a),t));
const smooth=t=>t*t*t*(10+t*(-15+6*t));
const point=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
const turn=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));

// Experimental front-view depth hypothesis; the source image provides no measured Z.
// Reconstruct the same neutral projected joints, but let the knee hinge forward in
// a sagittal plane instead of deriving its pole from nearly collinear 2D points.
export function solveAnatomicalContourPose({neutral,pelvis,foot,lift=0,depth=0,pitch=0}){
 if(!neutral||!['hip','knee','foot'].every(k=>point(neutral[k]))||!point(pelvis)||!point(foot)||![lift,depth].every(Number.isFinite)||lift<0)throw Error('Invalid anatomical contour');
 const [h,k0,f]=['hip','knee','foot'].map(key=>unproject(neutral[key],0,pitch));
 const upper=norm(sub(k0,h)),lower=norm(sub(f,k0)),span=norm(sub(f,h));
 if(Math.min(upper,lower,span)<1e-8)throw Error('Degenerate contour');
 const k=unproject(neutral.knee,.20*Math.min(upper,lower),pitch);
 const axis=mul(sub(f,h),1/span),r=sub(k,h);
 const pole=sub(r,mul(axis,r.reduce((sum,v,j)=>sum+v*axis[j],0)));
 const p=unproject(pelvis,0,pitch),target=unproject(foot,depth,pitch);
 target[1]+=lift/Math.cos(pitch);
 return solveProjectedLeg({hip:add(h,p),foot:target,upper:norm(sub(k,h)),lower:norm(sub(f,k)),pole,pitch});
}

// Offline front-contour trial only. Source-art units, not gameplay speed.
// World anchors (x,z) are immutable throughout support. New artwork views are
// not inferred from heading. The supplied contour remains a provisional S view.
export class ProjectedLocomotion {
 constructor(neutral,pitch=Math.PI/7,allowFlight=false,anatomical=false){
  if(typeof anatomical!=='boolean')throw Error('Invalid anatomical option');
  this.anatomical=anatomical;
  if(typeof allowFlight!=='boolean')throw Error('Invalid flight option');
  this.allowFlight=allowFlight;
  if(!neutral||!sides.every(s=>['hip','knee','foot'].every(k=>point(neutral[s]?.[k])))||!Number.isFinite(pitch)||pitch<0||pitch>=Math.PI/3)throw Error('Invalid contour/camera');
  this.neutral=structuredClone(neutral);this.pitch=pitch;this.accumulator=0;
  this.state={root:[0,0],velocity:[0,0],yaw:0,run:0,pelvis:[0,3],arm:0,shoulder:0,feet:Object.fromEntries(sides.map(s=>[s,{anchor:[neutral[s].foot[0],0],swing:null,step:0}])),last:'right'};
  if(this.anatomical){this.state.yawTarget=0;this.state.yawRate=0;}
  this.pose=this.solve(this.state);if(!this.pose.accepted)throw Error('Unreachable neutral pose');
 }
 solve(s){
  const legs={},world=project([s.root[0],0,s.root[1]],this.pitch);
  for(const side of sides){
   const f=s.feet[side],n=this.neutral[side],sw=f.swing,t=sw?clamp(sw.age/sw.duration,0,1):0;
   const anchor=sw?mix(sw.from,sw.to,smooth(t)):f.anchor;
   const lift=sw?sw.lift*Math.sin(Math.PI*t)**2:0,rel=sub(anchor,s.root);
   const foot=[rel[0],n.foot[1]+rel[1]*Math.sin(this.pitch)];
   const p=(this.anatomical?solveAnatomicalContourPose:solveContourPose)({neutral:n,pelvis:s.pelvis,foot,depth:rel[1],lift,yaw:s.yaw,bend:.18+.72*Math.min(1,lift/7),pitch:this.pitch});
   if(!p.accepted)return {accepted:false,reason:p.reason,side};
   legs[side]={...p,anchor:[...anchor],worldFoot:add(p.screen.foot,world),planted:!sw,lift,step:f.step};
  }
  return {accepted:true,root:world,worldRoot:[...s.root],velocity:[...s.velocity],speed:norm(s.velocity),yaw:s.yaw,run:s.run,pelvis:[...s.pelvis],armSway:s.arm,shoulder:s.shoulder,legs};
 }
 tick(direction,running){
  const old=this.state,s=structuredClone(old),len=norm(direction),aim=len>1?mul(direction,1/len):direction;
  const target=mul(aim,running?62:34),a=1-Math.exp(-H/(len>0?.14:.10));
  s.velocity=mix(s.velocity,target,a);if(!len&&norm(s.velocity)<.4)s.velocity=[0,0];
  const speed=norm(s.velocity);s.run+=(clamp((speed-34)/28,0,1)-s.run)*(1-Math.exp(-H/.12));
  if(this.anatomical){
   if(len>0)s.yawTarget=Math.atan2(aim[0],aim[1]);
   const error=turn(s.yaw,s.yawTarget),desired=clamp(error/.14,-TAU,TAU);
   s.yawRate+=(desired-s.yawRate)*(1-Math.exp(-H/.075));
   // Prevent crossing the target in the current direction; no snap on reversal.
   let step=s.yawRate*H;
   if(step*error>0&&Math.abs(step)>Math.abs(error)){step=error;s.yawRate=0;}
   s.yaw+=step;
  }else if(len>0)s.yaw+=clamp(turn(s.yaw,Math.atan2(aim[0],aim[1])),-TAU*H,TAU*H);
  s.root=add(s.root,mul(s.velocity,H));
  const rest=side=>add(s.root,[this.neutral[side].foot[0],0]);
  for(const side of sides){const f=s.feet[side];if(f.swing){f.swing.age+=H;if(f.swing.age+1e-10>=f.swing.duration){f.anchor=f.swing.to;f.swing=null;}}}
  const active=sides.filter(k=>s.feet[k].swing);
  const first=active.length===1?s.feet[active[0]].swing:null;
  const canOverlap=this.allowFlight&&running&&speed>56&&s.run>.8&&first&&first.age>=.76*first.duration;
  if(!active.length||canOverlap){
   const errors=Object.fromEntries(sides.map(k=>[k,norm(sub(s.feet[k].anchor,rest(k)))]));
   const alternate=s.last==='left'?'right':'left';
   const side=canOverlap?(active[0]==='left'?'right':'left'):errors[alternate]+2>=errors[s.last]?alternate:s.last;
   const threshold=speed>1?6+3*s.run:1.3;
   if(errors[side]>threshold){
    const f=s.feet[side],duration=.34-.11*s.run;
    const to=add(rest(side),mul(s.velocity,duration+.10));
    f.swing={from:[...f.anchor],to,age:0,duration,lift:speed>1?6+5*s.run:3};f.step++;s.last=side;
   }
  }
  const sw=sides.find(k=>s.feet[k].swing),swing=sw?s.feet[sw].swing:null;
  const wave=swing?Math.sin(Math.PI*clamp(swing.age/swing.duration,0,1)):0;
  const sign=sw==='left'?-1:sw==='right'?1:0;
  const flight=this.allowFlight?Math.min(...sides.map(k=>{const f=s.feet[k].swing;return f?Math.sin(Math.PI*clamp(f.age/f.duration,0,1)):0;})):0;
  const effort=clamp(speed/34,0,1),targetPelvis=[sign*2.8*wave*effort,3+(2+1.4*s.run)*effort+(1.8+1.2*s.run)*wave-3*flight];
  s.pelvis=mix(s.pelvis,targetPelvis,1-Math.exp(-H/.065));
  s.arm+=(sign*wave*effort*(1+.45*s.run)-s.arm)*(1-Math.exp(-H/.075));
  s.shoulder+=(-.035*s.arm-s.shoulder)*(1-Math.exp(-H/.09));
  const pose=this.solve(s);
  // Never commit an unreachable root or swap support feet. Failure stalls the
  // offline trial, explicitly reported; do not use this as authoritative motion.
  if(!pose.accepted)return pose;
  this.state=s;this.pose=pose;return pose;
 }
 advance(dt,direction=[0,0],running=false){
  if(!Number.isFinite(dt)||dt<0||dt>.1||!point(direction)||typeof running!=='boolean')throw Error('Invalid locomotion input');
  this.accumulator+=dt;let rejected=0,reason;
  while(this.accumulator+1e-10>=H){this.accumulator=Math.max(0,this.accumulator-H);const p=this.tick(direction,running);if(!p.accepted){rejected++;reason=p.reason;}}
  return {...structuredClone(this.pose),rejected,...(reason?{reason}:{})};
 }
}
