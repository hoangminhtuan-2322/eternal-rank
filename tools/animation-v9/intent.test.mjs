import test from 'node:test';
import assert from 'node:assert/strict';
import {DirectionalPlayback} from '../../apps/client/src/directional-playback.ts';
const base={dx:0,dy:0,travel:1,running:false,scale:1,reduced:false,dt:16.667};
const pose=(p,x,y,dt=16.667,travel=1)=>p.sample({...base,dx:x,dy:y,dt,travel,intent:{x,y}});
const pairs=[[[1,-1],'NE'],[[1,1],'SE'],[[-1,-1],'NW'],[[-1,1],'SW']];
test('staggered release preserves all four diagonal idle directions',()=>{
 for(const [[x,y],heading] of pairs)for(const [rx,ry] of [[x,0],[0,y]])for(const dt of [16.667,33.333,50]){
  const p=new DirectionalPlayback();
  assert.equal(pose(p,x,y).heading,heading);
  assert.equal(pose(p,rx,ry,dt).heading,heading);
  assert.equal(pose(p,0,0,dt,.2).heading,heading);
  assert.deepEqual(pose(p,0,0,dt,0),{heading,action:'idle',phase:0});
 }
});
test('deliberately held cardinal direction commits after 100 simulated ms',()=>{
 const p=new DirectionalPlayback();
 assert.equal(pose(p,1,-1).heading,'NE');
 assert.equal(pose(p,1,0,50).heading,'NE');
 assert.equal(pose(p,1,0,50).heading,'E');
});
test('opposite direction and dodge/attack aim bypass release grace',()=>{
 const p=new DirectionalPlayback();
 assert.equal(pose(p,1,-1).heading,'NE');
 assert.equal(pose(p,-1,0).heading,'W');
 assert.equal(p.sample({...base,dx:0,dy:1,intent:{x:1,y:-1},attack:.5}).heading,'S');
 assert.equal(p.sample({...base,dx:0,dy:-1,intent:{x:1,y:0},dodge:.2,attack:.4}).heading,'N');
});
test('reset clears held direction and restores ordinary idle',()=>{
 const p=new DirectionalPlayback();
 pose(p,1,-1);pose(p,1,0,50);
 assert.equal(p.sample({...base,reset:true}),undefined);
 assert.deepEqual(pose(p,0,0,16.667,0),{heading:'S',action:'idle',phase:0});
});
