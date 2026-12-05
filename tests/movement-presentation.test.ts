import test from 'node:test';
import assert from 'node:assert/strict';
import {FramePacer} from '../apps/client/src/render-budget.ts';
import {arenaPlayerPose} from '../apps/client/src/arena-presentation.ts';
import {ARENA,commandSpatial,createSpatial,pillars,tickSpatial} from '../packages/game-core/src/spatial-combat.ts';

test('60 FPS does not drop near-60 Hz frames or run twice as fast on a 120 Hz display',()=>{
 for(const refresh of [59.94,60,120,144]){
  const pacer=new FramePacer(60);
  const frames=Array.from({length:refresh===59.94?60:refresh},(_,i)=>{
   const t=i*1000/refresh+[0,.21,-.13][i%3];
   return pacer.sample(t,1000/refresh);
  }).filter((delta):delta is number=>delta!==undefined);
  assert.equal(frames.length,60,refresh.toString());
  assert.ok(Math.max(...frames)<22,refresh.toString());
 }
 const pacer=new FramePacer(30);
 assert.equal(pacer.sample(0,16),16);
 assert.equal(pacer.sample(16,16),undefined);
 assert.equal(pacer.sample(33,17),33);
 assert.equal(pacer.sample(300,12),12);
});

test('arena presentation advances between polls at the accepted movement speed',()=>{
 const initial=createSpatial('ranger','bow','training_slime',1000);
 const accepted=commandSpatial(initial,{kind:'move',x:500,y:240},1000).state;
 assert.equal(arenaPlayerPose(accepted,25).x,175+ARENA.playerSpeed*.025);
 assert.deepEqual(arenaPlayerPose(accepted,500),tickSpatial(accepted,1500).player);
 assert.deepEqual(arenaPlayerPose(accepted,10_000),arenaPlayerPose(accepted,650));
 assert.deepEqual(arenaPlayerPose({...accepted,outcome:'defeat'},500),initial.player);
 assert.deepEqual(initial.player,{x:175,y:240});
});

test('arena presentation respects the server collision path and stops at the target',()=>{
 const initial=createSpatial('ranger','bow','training_slime',1000);
 const one={...initial,player:{x:320,y:128},target:{x:500,y:128}};
 for(let age=0;age<=650;age+=5){
  const point=arenaPlayerPose(one,age);
  assert.ok(pillars.every(p=>Math.hypot(point.x-p.x,point.y-p.y)>=43));
 }
 assert.deepEqual(arenaPlayerPose(one,650),tickSpatial(one,1650).player);
 const two={...initial,target:{x:180,y:240}};
 assert.deepEqual(arenaPlayerPose(two,500),two.target);
});
