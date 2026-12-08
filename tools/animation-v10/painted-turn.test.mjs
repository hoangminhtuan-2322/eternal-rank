import test from 'node:test';
import assert from 'node:assert/strict';
import {HEADINGS} from './painted-rig-contract.mjs';
import {advancePaintedTurn,turnGeometry,shortestTurn} from './painted-turn.mjs';
const tau=2*Math.PI,step=tau/8;
const views=Object.fromEntries(HEADINGS.map((h,i)=>{const x=3*Math.sin(i*step);return [h,{root:[96,384],height:384,legs:{left:{start:[78+x,220],joint:[69+x,286],end:[78+x,350]},right:{start:[114+x,220],joint:[123+x,286],end:[114+x,350]}}}];}));
const root=[800,650],contacts={left:{id:1,anchor:[795,638],lift:0,planted:true},right:{id:2,anchor:[805,638],lift:2,planted:false}};
const input={views,root,contacts,pelvis:[0,0]};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
test('all 64 heading pairs at 30/60/120Hz retain world anchors and exact limb lengths',()=>{
 const before=structuredClone(input);let count=0;
 for(const hz of [30,60,120])for(let i=0;i<8;i++)for(let j=0;j<8;j++){
  let yaw=i*step,previousKnees={};
  for(let k=0;k<hz;k++){
   const p=advancePaintedTurn({...input,yaw,desired:j*step,dt:1000/hz,previousKnees});assert.equal(p.accepted,true);
   assert.ok(Math.abs(shortestTurn(yaw,p.yaw))<=tau/hz+1e-8);
   for(const side of ['left','right']){const l=p.legs[side],c=contacts[side];assert.equal(l.id,c.id);assert.deepEqual(l.anchor,c.anchor);close(l.foot[0]+root[0],c.anchor[0]);close(l.foot[1]+root[1],c.anchor[1]-c.lift);close(dist(l.hip,l.knee),l.upper);close(dist(l.knee,l.foot),l.lower);}
   yaw=p.yaw;previousKnees={left:p.legs.left.knee,right:p.legs.right.knee};count++;
  }
  close(shortestTurn(yaw,j*step),0);
 }
 assert.equal(count,13440);assert.deepEqual(input,before);
});
test('interpolated hip and limb lengths are continuous at every sector boundary',()=>{
 for(let i=0;i<8;i++){const a=turnGeometry(views,i*step-1e-10),b=turnGeometry(views,i*step+1e-10);for(const s of ['left','right']){assert.ok(dist(a.legs[s].hip,b.legs[s].hip)<1e-7);close(a.legs[s].upper,b.legs[s].upper);close(a.legs[s].lower,b.legs[s].lower);}}
});
test('shortest arc across wrap and zero dt do not jump',()=>{const p=advancePaintedTurn({...input,yaw:tau-.1,desired:.1,dt:16});assert.equal(p.accepted,true);assert.ok(shortestTurn(tau-.1,p.yaw)>0);const q=advancePaintedTurn({...input,yaw:1,desired:2,dt:0});close(q.yaw,1);});
test('unreachable, airborne, invalid and missing geometry never silently snap or swap feet',()=>{const c=structuredClone(contacts);c.right.anchor=[9999,9999];const p=advancePaintedTurn({...input,contacts:c,yaw:1,desired:2,dt:16});assert.deepEqual(p,{accepted:false,yaw:1,reason:'unreachable'});c.right.anchor=contacts.right.anchor;c.left.planted=false;assert.equal(advancePaintedTurn({...input,contacts:c,yaw:1,desired:2,dt:16}).reason,'no-support');c.right.id=c.left.id;assert.throws(()=>advancePaintedTurn({...input,contacts:c,yaw:1,desired:2,dt:16}),/Invalid contacts/);assert.throws(()=>turnGeometry({},0),/Missing view/);});
