import test from 'node:test';
import assert from 'node:assert/strict';
import {FramePacingProfile} from '../../apps/client/src/frame-pacing-profile.ts';
test('callback starvation and deliberate frame skipping are distinguishable',()=>{
 const p=new FramePacingProfile();p.sample(0,true,1,true);let result;
 for(let i=1;i<=50;i++)result=p.sample(i*20,i%2===0,2,true)??result;
 assert.deepEqual(result,{callbacks:50,steps:25,skipped:25,callbackFps:50,stepFps:25,callbackP95:20,stepSamples:25,stepMean:2,stepP95:2});
 const q=new FramePacingProfile();q.sample(0,true,1,true);
 for(let i=1;i<=40;i++)result=q.sample(i*25,true,3,true)??result;
 assert.equal(result.callbackFps,40);assert.equal(result.stepFps,40);assert.equal(result.skipped,0);assert.equal(result.stepP95,3);
});
test('hidden frames and long gaps reset; missing CPU timing is not fabricated',()=>{
 const p=new FramePacingProfile();p.sample(0,true,1,true);p.sample(10,true,4,true);p.sample(11,true,1,false);p.sample(5000,true,1,true);
 let result;for(let i=1;i<=40;i++)result=p.sample(5000+i*25,true,NaN,true)??result;
 assert.equal(result.callbacks,40);assert.equal(result.steps,40);assert.equal(result.stepSamples,0);assert.equal(result.stepP95,null);
 assert.equal(p.sample(8000,true,2,true),undefined);assert.equal(p.sample(8025,true,2,true),undefined);
});
