import {test} from 'node:test';
import assert from 'node:assert/strict';
import {smoothMotion,strikePose,bossAura} from '../apps/client/src/visual-motion.ts';
test('visual smoothing is stable across frame rates and clamps long frames',()=>{
 let a=0,b=0;
 for(let i=0;i<12;i++)a=smoothMotion(a,1,1000/120,84);
 for(let i=0;i<3;i++)b=smoothMotion(b,1,1000/30,84);
 assert.ok(Math.abs(a-b)<1e-9);
 assert.equal(smoothMotion(0,1,5000,84),smoothMotion(0,1,100,84));
 assert.equal(smoothMotion(.5,1,-1,84),.5);
});
test('strike pose anticipates, follows through and returns to neutral',()=>{
 const neutral={lean:0,swing:0,lift:0};
 assert.deepEqual(strikePose(-1,false,false,false),neutral);
 assert.deepEqual(strikePose(430,true,false,true),neutral);
 assert.deepEqual(strikePose(200,true,true,true),neutral);
 assert.ok(strikePose(50,false,false,false).lean<0);
 assert.ok(strikePose(220,true,false,true).lean>strikePose(220,false,false,false).lean);
 for(let t=0;t<=430;t++)assert.ok(Math.abs(strikePose(t,true,false,true).lean)<=1.53);
});
test('boss aura is bounded, optional and static with reduced motion',()=>{
 for(const phase of [0,1,2,3,100]){
  assert.equal(bossAura(phase,100,false,false,false,100).visible,false);
  assert.equal(bossAura(phase,0,true,false,false,100).visible,false);
  assert.equal(bossAura(phase,100,true,true,false,100).visible,false);
 }
 assert.equal(bossAura(1,100,true,false,false,100).visible,false);
 assert.deepEqual(bossAura(3,100,true,false,true,100),bossAura(3,100,true,false,true,1000));
 for(let t=0;t<12000;t+=13){const a=bossAura(3,100,true,false,false,t);assert.ok(a.visible&&a.alpha>=0&&a.alpha<=.24&&a.scale<=1.18+1e-9);}
});
