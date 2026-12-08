import test from 'node:test';
import assert from 'node:assert/strict';
import {projectedRun} from './projected-run.mjs';
const neutral={left:{hip:[17,-198],knee:[25,-129],foot:[34,-25]},right:{hip:[-16,-198],knee:[-25,-129],foot:[-34,-25]}};
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
test('running includes flight, positive foot lift and fixed stance anchors',()=>{
 let air=0,stance=0;for(let heading=0;heading<8;heading++){let prev;for(let i=0;i<=240;i++){
  const p=projectedRun({time:i/120,neutral,yaw:heading*Math.PI/4});assert.equal(p.accepted,true,JSON.stringify(p));
  if(p.airborne){air++;assert.ok(p.legs.left.lift>=0&&p.legs.right.lift>=0);}else assert.equal(p.flight,0);
  for(const s of ['left','right']){const a=p.legs[s],b=prev?.legs[s];if(a.planted&&b?.planted&&a.step===b.step){stance++;assert.ok(dist(a.worldFoot,b.worldFoot)<1e-7);}}
  prev=p;
 }}assert.ok(air>0&&stance>0);
});
test('run cycle projected endpoints repeat and stay continuous at contact boundaries',()=>{
 for(let i=0;i<100;i++){const p=projectedRun({time:i*.0072,neutral}),q=projectedRun({time:i*.0072+.72,neutral});assert.equal(p.accepted,true);assert.equal(q.accepted,true);for(const s of ['left','right'])assert.ok(dist(p.legs[s].screen.foot,q.legs[s].screen.foot)<1e-7);}
 for(const phase of [0,.42,.5,.92,1]){const a=projectedRun({time:(1+phase)*.72-1e-8,neutral}),b=projectedRun({time:(1+phase)*.72+1e-8,neutral});for(const s of ['left','right'])assert.ok(dist(a.legs[s].worldFoot,b.legs[s].worldFoot)<1e-4);assert.ok(Math.abs(a.pelvis[1]-b.pelvis[1])<1e-4);}
});
test('invalid or unreachable run is rejected',()=>{for(const opt of [{time:-1},{support:.5},{period:0},{lift:0}])assert.throws(()=>projectedRun({time:0,neutral,...opt}));assert.equal(projectedRun({time:0,neutral,stride:2000}).accepted,false);});
