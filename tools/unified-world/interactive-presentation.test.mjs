import test from 'node:test';
import assert from 'node:assert/strict';
import {layoutCombatLabels,combatCameraStep} from '../../apps/client/src/combat-presentation.ts';

test('selected label retains priority and nearby labels occupy bounded distinct lanes',()=>{
 const labels=Array.from({length:12},(_,i)=>({id:String(i),x:200,y:200,width:70,height:14,priority:i===11?3:1}));
 const result=layoutCombatLabels(labels,{x:0,y:0});
 assert.equal(result.get('11'),0);
 assert.deepEqual(result,layoutCombatLabels([...labels].reverse(),{x:0,y:0}));
 const offsets=[...result.values()].filter(v=>v!==null);
 assert.ok(offsets.length<labels.length);
 assert.equal(new Set(offsets).size,offsets.length);
 for(const offset of offsets)assert.ok(offset>=-80&&offset<=20);
});
test('camera suppresses subpixel jitter, honors reduced motion and snaps after large relocation',()=>{
 const p={x:100,y:100};
 assert.deepEqual(combatCameraStep(p,{x:100.5,y:99.5},16,false),p);
 assert.deepEqual(combatCameraStep(p,{x:130,y:120},16,true),{x:130,y:120});
 assert.deepEqual(combatCameraStep(p,{x:500,y:100},16,false),{x:500,y:100});
});
test('camera approaches a nearby target monotonically without overshoot',()=>{
 let p={x:0,y:0};const target={x:120,y:40};
 for(let i=0;i<40;i++){const next=combatCameraStep(p,target,16,false);assert.ok(next.x>=p.x&&next.x<=target.x&&next.y>=p.y&&next.y<=target.y);p=next;}
 assert.ok(Math.hypot(target.x-p.x,target.y-p.y)<1);
});
