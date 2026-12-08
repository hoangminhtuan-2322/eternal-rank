import test from 'node:test';
import assert from 'node:assert/strict';
import {FrameWorkProfile} from '../../apps/client/src/frame-work-profile.ts';
test('phase durations are independent, bounded and report nearest rank p95',()=>{
 const p=new FrameWorkProfile();
 for(let i=1;i<=20;i++){p.begin(i*20,true);p.mark('worldCamera',i*20+1);p.mark('combat',i*20+1+i);p.record('render',2);}
 const r=p.flush();assert.deepEqual(r.worldCamera,{count:20,mean:1,p95:1,max:1});assert.deepEqual(r.combat,{count:20,mean:10.5,p95:19,max:20});assert.deepEqual(r.render,{count:20,mean:2,p95:2,max:2});assert.equal(r.peers.count,0);assert.equal(p.flush().combat.count,0);
 for(let i=0;i<500;i++)p.record('render',i);assert.equal(p.flush().render.count,240);
});
test('hidden gaps and invalid timestamps cannot leak old samples into next window',()=>{
 const p=new FrameWorkProfile();p.begin(0,true);p.mark('combat',5);p.begin(10,false);p.mark('combat',15);assert.equal(p.flush().combat.count,0);
 p.begin(20,true);p.mark('combat',21);p.begin(3000,true);p.mark('combat',3002);p.mark('combat',NaN);p.record('render',-1);assert.deepEqual(p.flush().combat,{count:1,mean:2,p95:2,max:2});assert.equal(p.flush().render.count,0);
});
