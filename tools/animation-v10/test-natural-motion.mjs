import {ProjectedLocomotion,solveAnatomicalContourPose} from './projected-locomotion.mjs';
// UGW06.3.4 S artwork visible estimates, root [128,374]. Depth remains a hypothesis.
const neutral={right:{hip:[-16,-198],knee:[-25,-129],foot:[-34,-25]},left:{hip:[17,-198],knee:[25,-129],foot:[34,-25]}};
const pitch=Math.PI/7,H=1/120;
const assert=(ok,label)=>{if(!ok)throw Error(label);};
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const S=[[0,1,0,240],[0,1,1,360],[0,0,0,180]];
const T=[[0,1,0,180],[1,1,0,120],[1,0,0,120],[0,-1,1,180],[-1,0,1,180],[0,0,0,180]];
function trace(mode,seq,C=ProjectedLocomotion){
 const c=new C(neutral,pitch,true,mode);
 let prev=c.pose,oldRate=0,reject=0,drift=0,stance=0,flight=0,maxAcceleration=0,boneError=0;
 const samples=[],reference={};
 for(const [x,z,run,n] of seq)for(let j=0;j<n;j++){
  const p=c.advance(H,[x,z],!!run);reject+=p.rejected;
  const rate=(p.yaw-prev.yaw)/H;maxAcceleration=Math.max(maxAcceleration,Math.abs(rate-oldRate)/H);oldRate=rate;
  for(const side of ['left','right']){
   const leg=p.legs[side],old=prev.legs[side],[h,k,f]=['hip','knee','foot'].map(key=>leg.screen[key]);
   const t=(k[1]-h[1])/(f[1]-h[1]),lat=Math.abs(k[0]-(h[0]+t*(f[0]-h[0])));
   assert(Number.isFinite(lat),'finite knee');samples.push(lat);
   const lens=[dist(leg.hip,leg.knee),dist(leg.knee,leg.foot)];
   reference[side]??=lens;boneError=Math.max(boneError,...lens.map((v,i)=>Math.abs(v-reference[side][i])));
   if(leg.planted&&old.planted&&leg.step===old.step){stance++;drift=Math.max(drift,dist(leg.worldFoot,old.worldFoot));}
  }
  if(Object.values(p.legs).every(l=>!l.planted&&l.lift>0))flight++;
  prev=p;
 }
 samples.sort((a,b)=>a-b);
 return {reject,maxLat:samples.at(-1),p95:samples[Math.ceil(samples.length*.95)-1],drift,stance,flight,maxAcceleration,boneError,finalSpeed:c.pose.speed,root:c.pose.worldRoot,yaw:c.pose.yaw};
}
function verify(){
 for(const n of Object.values(neutral)){
  const p=solveAnatomicalContourPose({neutral:n,pelvis:[0,0],foot:n.foot,pitch});
  assert(p.accepted,'neutral accepted');
  for(const key of ['hip','knee','foot'])assert(dist(p.screen[key],n[key])<1e-9,'neutral projection preserved');
 }
 const results={};
 for(const [name,seq] of [['straight',S],['turns',T]]){
  const old=trace(false,seq),next=trace(true,seq);results[name]={old,next};
  assert(old.reject===0&&next.reject===0,'no rejected steps');
  assert(next.p95<old.p95*.25,'knee P95 improvement');
  assert(next.drift<1e-8&&next.stance===old.stance&&next.flight===old.flight,'support and flight');
  assert(next.boneError<1e-8&&dist(next.root,old.root)<1e-8&&next.finalSpeed===0,'bones and root');
  if(name==='turns')assert(next.maxAcceleration<old.maxAcceleration*.25,'angular acceleration');
 }
 const independent=[];
 for(let j=0;j<10;j++){
  const seq=Array.from({length:8},(_,k)=>{const angle=((j+k*3)%8)*Math.PI/4;return [Math.sin(angle),Math.cos(angle),k%2,120+j*3];}).concat([[0,0,0,180]]);
  const r=trace(true,seq);assert(r.reject===0&&r.drift<1e-8&&r.boneError<1e-8&&r.finalSpeed===0,'independent trajectory '+j);independent.push(r);
 }
 assert(new Set(independent.map(r=>JSON.stringify(r.root))).size===10,'distinct trajectories');
 let invalid=false;try{new ProjectedLocomotion(neutral,pitch,true,1);}catch{invalid=true;}assert(invalid,'invalid option rejected');
 return {...results,independent};
}
const evidence=verify();
console.log(JSON.stringify(evidence,null,2));
