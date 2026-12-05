import test from 'node:test';
import assert from 'node:assert/strict';
import {AdaptiveDecorations,boundedFrameDelta,cameraNeeded,sameMembers,type FrameLimit} from '../apps/client/src/adaptive-render.ts';
function simulate(limit:FrameLimit){
 const budget=new AdaptiveDecorations();let time=0;budget.sample(time,true,limit);
 return {budget,advance(fps:number,seconds:number){let result:1|2=1;for(let i=0;i<fps*seconds;i++){time+=1000/fps;result=budget.sample(time,true,limit);}return result;},get time(){return time;}};
}
test('default budgets remain full at 30, 60 and 120 FPS',()=>{
 for(const limit of [30,60,120,0] as const)assert.equal(simulate(limit).advance(limit||60,10),1);
});
test('120/auto on a 60Hz screen do not cause needless quality adjustment',()=>{
 for(const limit of [120,0] as const)assert.equal(simulate(limit).advance(60,10),1);
});
test('brief stalls do not throttle; sustained pressure doubles decorative interval',()=>{
 const s=simulate(60);assert.equal(s.advance(20,2),1);assert.equal(s.advance(20,2),2);
});
test('recovery uses hysteresis rather than toggling each frame',()=>{
 const s=simulate(60);assert.equal(s.advance(20,4),2);assert.equal(s.advance(60,3),2);assert.equal(s.advance(60,4),1);
});
test('hidden frames and discontinuous clocks reset adaptive history',()=>{
 const s=simulate(60);assert.equal(s.advance(20,4),2);assert.equal(s.budget.sample(s.time+1,false,60),1);
 assert.equal(s.budget.sample(s.time+10000,true,60),1);
 assert.equal(s.budget.sample(NaN,true,60),1);
 assert.equal(s.budget.sample(0,true,60),1);
});
test('finite delta guards prevent invalid or unbounded visual steps',()=>{
 for(const n of [NaN,Infinity,-Infinity,-1])assert.equal(boundedFrameDelta(n,50),0);
 assert.equal(boundedFrameDelta(1000,50),50);assert.equal(boundedFrameDelta(1000/120,50),1000/120);
});
test('camera culling preserves initial render and offscreen local controls',()=>{
 assert.equal(cameraNeeded(true,false),true);assert.equal(cameraNeeded(false,true),true);
 assert.equal(cameraNeeded(false,false,true),true);assert.equal(cameraNeeded(false,false),false);
});
test('input set equality ignores insertion order but detects changed directions',()=>{
 assert.equal(sameMembers(new Set(['up','left']),new Set(['left','up'])),true);
 assert.equal(sameMembers(new Set(['up']),new Set(['down'])),false);
 assert.equal(sameMembers(new Set(),new Set(['up'])),false);
});
