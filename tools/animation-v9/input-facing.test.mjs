import test from 'node:test';
import assert from 'node:assert/strict';
import {InputFacing} from '../../apps/client/src/input-facing.ts';
const set=(...directions)=>new Set(directions);
const dirs=[['up','right',1,-1],['up','left',-1,-1],['down','right',1,1],['down','left',-1,1]];
test('all diagonal chords keep their heading through release-only events, without depending on frames',()=>{
 for(const [vertical,horizontal,x,y] of dirs)for(const remaining of [vertical,horizontal]){
  const f=new InputFacing();f.change(set(vertical),true);f.change(set(vertical,horizontal),true);
  assert.deepEqual(f.sample(0,0),{x,y});
  f.change(set(remaining),false);
  for(let n=0;n<8;n++)assert.deepEqual(f.sample(0,0),{x,y});
  f.change(set(),false);assert.deepEqual(f.sample(0,0),{x,y});
 }
});
test('continued cardinal travel commits after 16 world pixels and persists at idle',()=>{
 for(const [vertical,horizontal,x,y] of dirs)for(const remaining of [vertical,horizontal]){
  const f=new InputFacing();f.change(set(vertical,horizontal),true);f.change(set(remaining),false);
  const target=remaining===vertical?{x:0,y}:{x,y:0};
  assert.deepEqual(f.sample(target.x*8,target.y*8),{x,y});
  assert.deepEqual(f.sample(target.x*8,target.y*8),target);
  f.change(set(),false);assert.deepEqual(f.sample(0,0),target);
 }
});
test('new presses, opposite directions and clear never retain stale chords',()=>{
 const f=new InputFacing();f.change(set('up','right'),true);f.change(set('right'),false);f.change(set('right','down'),true);
 assert.deepEqual(f.sample(0,0),{x:1,y:1});
 f.change(set('right','left','down'),true);assert.deepEqual(f.sample(0,0),{x:0,y:1});
 f.reset();assert.deepEqual(f.sample(0,0),{x:0,y:1});
});
