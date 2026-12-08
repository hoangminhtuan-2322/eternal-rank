import test from 'node:test';
import assert from 'node:assert/strict';
import {sprintWeight,unifiedAtlasPreview,atlasLocomotionAllowed} from '../../apps/client/src/locomotion-presentation.ts';
test('sprint transitions converge monotonically without a sudden full-weight pose',()=>{
 let w=0;
 for(let i=0;i<60;i++){const n=sprintWeight(w,1,1000/60);assert.ok(n>=w&&n<=1);if(i===0)assert.ok(n<.25);w=n;}
 assert.equal(w,1);
 for(let i=0;i<60;i++){const n=sprintWeight(w,0,1000/60);assert.ok(n<=w&&n>=0);if(i===0)assert.ok(n>.8);w=n;}
 assert.equal(w,0);
});
test('time-based sprint weight agrees across frame rates and resets on corrections',()=>{
 const run=hz=>{let w=0;for(let i=0;i<hz/2;i++)w=sprintWeight(w,1,1000/hz);return w;};
 assert.ok(Math.abs(run(30)-run(60))<1e-12);assert.ok(Math.abs(run(60)-run(120))<1e-12);
 assert.equal(sprintWeight(1,0,16,true),0);assert.equal(sprintWeight(0,1,16,true),1);
 assert.equal(sprintWeight(.4,1,NaN),.4);assert.equal(sprintWeight(NaN,NaN,16),0);
});
test('UGW atlas preview requires explicit loopback build and query and normal motion',()=>{
 for(const host of ['localhost','127.0.0.1','[::1]'])assert.equal(unifiedAtlasPreview('1',host,'?ugw06-atlas=1',true,false),true);
 for(const [flag,host,query,interactive,reduced] of [['0','localhost','?ugw06-atlas=1',true,false],['1','example.org','?ugw06-atlas=1',true,false],['1','localhost','',true,false],['1','localhost','?ugw06-atlas=1&er-v9-art=painted',true,false],['1','localhost','?ugw06-atlas=1',false,false],['1','localhost','?ugw06-atlas=1',true,true]])assert.equal(unifiedAtlasPreview(flag,host,query,interactive,reduced),false);
});
test('atlas locomotion never hides equipped nonclass weapons, attacks, dead or reset poses',()=>{
 assert.equal(atlasLocomotionAllowed(true,100,'bow','bow',false,false),true);
 for(const args of [[false,100,'bow','bow',false,false],[true,0,'bow','bow',false,false],[true,100,'crossbow','bow',false,false],[true,100,'bow','bow',true,false],[true,100,'bow','bow',false,true],[true,NaN,'bow','bow',false,false]])assert.equal(atlasLocomotionAllowed(...args),false);
});
