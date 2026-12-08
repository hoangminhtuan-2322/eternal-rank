import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_INPUT_MIN_MS,WORLD_INPUT_POLL_MS,urgentInputDelay,inputIntentChanged} from '../../apps/client/src/world-input-cadence.ts';
test('changed intent wakes at the earliest bounded slot; unchanged idle does not',()=>{
 assert.equal(WORLD_INPUT_POLL_MS,200);
 assert.equal(urgentInputDelay(1000,1000),125);
 assert.equal(urgentInputDelay(1060,1000),65);
 assert.equal(urgentInputDelay(1200,1000),0);
 assert.ok(inputIntentChanged(8,false,0,false));
 assert.ok(inputIntentChanged(0,false,8,false));
 assert.ok(inputIntentChanged(8,true,8,false));
 assert.equal(inputIntentChanged(0,true,0,false),false);
 assert.equal(inputIntentChanged(8,false,8,false),false);
});
test('worst-case synthetic rapid intent changes remain below 10 input starts per rolling second',()=>{
 let last=-Infinity;const starts=[];
 for(let now=0;now<10000;now++){
  if(urgentInputDelay(now,last)===0){starts.push(now);last=now;}
 }
 assert.ok(starts.length>0);
 for(const t of starts)assert.ok(starts.filter(x=>x>=t&&x<t+1000).length<=8);
 for(let i=1;i<starts.length;i++)assert.ok(starts[i]-starts[i-1]>=WORLD_INPUT_MIN_MS);
});
