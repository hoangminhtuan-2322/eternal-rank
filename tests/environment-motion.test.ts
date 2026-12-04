import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inView,treeSway,motePose,reflectionPulse,MOTE_COUNT,ENVIRONMENT_INTERVAL} from '../apps/client/src/environment-motion.ts';
test('world decoration work is bounded and culling includes a safe margin',()=>{
 assert.equal(MOTE_COUNT,36);assert.equal(ENVIRONMENT_INTERVAL,50);
 assert.equal(inView(90,90,100,100,800,480),true);
 assert.equal(inView(981,100,100,100,800,480),false);
 assert.equal(inView(100,661,100,100,800,480),false);
});
test('tree sway stays below 1.5 degrees even in strong wind',()=>{
 for(let i=0;i<10;i++)for(let t=0;t<60000;t+=137){
  assert.ok(Math.abs(treeSway(i,t,1000))<Math.PI/120);
 }
 assert.equal(treeSway(0,NaN,NaN),0);
});
test('near and far motes have different camera-relative parallax',()=>{
 const far=motePose(0,500,0,0,20),farMoved=motePose(0,500,200,100,20);
 const near=motePose(24,500,0,0,20),nearMoved=motePose(24,500,200,100,20);
 assert.ok(Math.abs(farMoved.x-far.x-32)<1e-9);
 assert.ok(Math.abs(nearMoved.x-near.x+20)<1e-9);
 assert.equal(far.near,false);assert.equal(near.near,true);
 for(let i=0;i<MOTE_COUNT;i++)for(const t of [0,1234,86400000]){
  const p=motePose(i,t,800,620,56);assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.alpha>=0&&p.alpha<=.67+1e-9);
 }
});
test('crystal pulse preserves exposure limits and never raises a disabled reflection',()=>{
 for(let i=0;i<3;i++)for(let t=0;t<60000;t+=127){
  assert.equal(reflectionPulse(0,i,t),0);
  assert.ok(reflectionPulse(.68,i,t)>=.68*.84-1e-9&&reflectionPulse(.68,i,t)<=.68);
  assert.ok(reflectionPulse(5,i,t)<=.68);
 }
});
