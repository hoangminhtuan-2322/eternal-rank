import test from 'node:test';
import assert from 'node:assert/strict';
import {HEADINGS} from './painted-rig-contract.mjs';
import {advancePaintedTurn,turnGeometry} from './painted-turn.mjs';
const view={root:[96,384],height:384,legs:{left:{start:[78,220],joint:[69,286],end:[78,350]},right:{start:[114,220],joint:[123,286],end:[114,350]}}};
const input={views:{S:view},root:[800,650],contacts:{left:{id:1,anchor:[795,638],lift:0,planted:true},right:{id:2,anchor:[805,638],lift:2,planted:false}},yaw:0,desired:0,dt:16};
test('single real heading can solve exact poses without fabricated neighboring metadata',()=>{
 for(const [i,h] of HEADINGS.entries()){
  const yaw=i*Math.PI/4,views={[h]:view};
  for(const angle of [yaw,yaw-2*Math.PI,yaw+2*Math.PI]){
   const g=turnGeometry(views,angle);assert.equal(g.from,h);assert.equal(g.to,h);assert.equal(g.blend,0);
   const p=advancePaintedTurn({...input,views,yaw:angle,desired:angle});assert.equal(p.accepted,true);
  }
 }
});
test('missing neighbor defers turning without inventing a view or changing world contacts',()=>{
 const before=structuredClone(input);
 for(const desired of [Math.PI/4,-Math.PI/4,Math.PI])assert.deepEqual(advancePaintedTurn({...input,desired}),{accepted:false,yaw:0,reason:'missing-view'});
 assert.deepEqual(input,before);assert.throws(()=>turnGeometry(input.views,.1),/Missing view/);
});
test('authored neighbor permits interpolation; exact view never consumes invalid neighbor',()=>{
 const views={S:view,SE:structuredClone(view)};
 const p=advancePaintedTurn({...input,views,desired:Math.PI/4});assert.equal(p.accepted,true);assert.equal(p.from,'S');assert.equal(p.to,'SE');assert.ok(p.blend>0);
 assert.equal(advancePaintedTurn({...input,views:{S:view,SE:{}},desired:0}).accepted,true);
 assert.throws(()=>advancePaintedTurn({...input,views:{S:view,SE:{}},desired:Math.PI/4}),/Missing view/);
});
