import test from 'node:test';
import assert from 'node:assert/strict';
import {HEADINGS,ACTIONS,CLASSES,samplePose,blendPose} from './pose.mjs';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8);
function check(kind,p){
 for(const l of p.legs){
  near(distance(l.hip,l.knee),23);near(distance(l.knee,l.ankle),23);
  assert.ok(l.ankle.z>=4-1e-8);
 }
 for(const a of p.arms){near(distance(a.shoulder,a.elbow),15);near(distance(a.elbow,a.hand),16);}
 near(Math.hypot(p.weapon.axis.x,p.weapon.axis.y,p.weapon.axis.z),1);
 near(distance(p.weapon.grip,p.arms[1].hand),0);
 if(kind==='berserker'){
  near(distance(p.weapon.support,{x:p.weapon.grip.x-7*p.weapon.axis.x,y:p.weapon.grip.y-7*p.weapon.axis.y,z:p.weapon.grip.z-7*p.weapon.axis.z}),0);
 }
}
test('all eight headings, six actions and three classes keep anatomical bone lengths and grip',()=>{
 for(const k of CLASSES)for(const h of HEADINGS)for(const a of ACTIONS)for(let i=0;i<=120;i++)check(k,samplePose(k,h,a,i/120));
});
test('every action pair and opposite heading blends with fixed bone lengths',()=>{
 for(const k of CLASSES)for(const h of HEADINGS)for(const a of ACTIONS)for(const b of ACTIONS)for(let i=0;i<=20;i++){
  check(k,blendPose(k,{heading:h,action:a,phase:.37},{heading:HEADINGS[(HEADINGS.indexOf(h)+4)%8],action:b,phase:.63},i/20));
 }
});
test('transition endpoints agree with authored poses and yaw takes shortest path',()=>{
 const a={heading:'SW',action:'walk',phase:.33},b={heading:'S',action:'attack',phase:.5};
 for(const k of CLASSES){
  const start=blendPose(k,a,b,0),end=blendPose(k,a,b,1),mid=blendPose(k,a,b,.5);
  near(distance(start.hip,samplePose(k,a.heading,a.action,a.phase).hip),0);
  near(distance(end.weapon.grip,samplePose(k,b.heading,b.action,b.phase).weapon.grip),0);
  near(Math.abs(mid.yaw-start.yaw),Math.PI/8);
 }
});
test('cyclic locomotion and one-shot attack/dodge endpoints close',()=>{
 for(const k of CLASSES)for(const h of HEADINGS)for(const a of ['idle','walk','run','attack','dodge']){
  const p=samplePose(k,h,a,0),q=samplePose(k,h,a,1);
  near(distance(p.hip,q.hip),0);
  p.legs.forEach((l,i)=>near(distance(l.ankle,q.legs[i].ankle),0));
  p.arms.forEach((l,i)=>near(distance(l.hand,q.arms[i].hand),0));
 }
});
