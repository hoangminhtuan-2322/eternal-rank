import test from 'node:test';
import assert from 'node:assert/strict';
import {combatCamera,cycleCombatTarget,mobPose,peerLabelLane,withinCombatView,weaponStrikeAngle} from '../../apps/client/src/combat-presentation.ts';
import {crowdCost} from '../../packages/game-core/src/open-world-combat.ts';
import {cameraFor,WORLD,VIEW} from '../../packages/game-core/src/exploration.ts';
const self={x:800,y:940};
const mob=(id,x,y,hp=65)=>({id,x,y,hp,maxHp:65,kind:'training_slime',state:'idle'});
test('combat camera stays in world, respects sanctuary and limits target offset',()=>{
 for(const x of [14,400,800,1200,1586])for(const y of [14,650,900,940,1086]){
  const p={x,y};for(const dx of [-220,0,220])for(const dy of [-40,0,40]){
   const v=combatCamera(p,{x:x+dx,y:y+dy}),base=cameraFor(p);
   assert.ok(v.x>=0&&v.x<=WORLD.width-VIEW.width&&v.y>=0&&v.y<=WORLD.height-VIEW.height);assert.ok(Math.abs(v.x-base.x)<=64&&Math.abs(v.y-base.y)<=36);
   if(y<900)assert.deepEqual(v,base);
  }
 }
 assert.deepEqual(combatCamera(self,{x:1200,y:940}),cameraFor(self));assert.ok(combatCamera(self,{x:900,y:940}).x>cameraFor(self).x);
});
test('Tab cycles visible living targets only, reverse and deterministic ties',()=>{
 const mobs=[mob('b',850,940),mob('a',750,940),mob('dead',800,940,0),mob('off',801,940),mob('missing',802,940)];
 const visible=[{id:'a',x:200,y:300},{id:'b',x:300,y:300},{id:'dead',x:400,y:300},{id:'off',x:810,y:300}];
 assert.equal(cycleCombatTarget(self,mobs,visible,''),'a');assert.equal(cycleCombatTarget(self,mobs,visible,'a'),'b');assert.equal(cycleCombatTarget(self,mobs,visible,'b'),'a');assert.equal(cycleCombatTarget(self,mobs,visible,'a',true),'b');assert.equal(cycleCombatTarget(self,mobs,[],'a'),'');
});
test('monster motion remains finite bounded and reduced motion stays neutral',()=>{
 for(const kind of ['training_slime','training_wolf','training_sentinel'])for(const state of ['idle','chase','windup','dead'])for(let t=0;t<=600;t+=10){
  const p=mobPose(kind,state,t/10,t,t,false);assert.ok(p.sx>=.8&&p.sx<=1.2&&p.sy>=.8&&p.sy<=1.2&&Math.abs(p.angle)<=.04&&p.alpha>=0&&p.alpha<=1);assert.deepEqual(mobPose(kind,state,t/10,t,t,true),{sx:1,sy:1,angle:0,alpha:1});
 }
 assert.equal(mobPose('training_slime','dead',0,440,0,false).alpha,0);
});
test('weapon swing and aim are bounded, recover to neutral, respect reduced motion',()=>{
 for(const weapon of ['sword','greatsword','dagger','spear','bow','crossbow','staff','spellblade'])for(let age=0;age<=600;age+=10)for(const v of [-1,0,1]){
  assert.ok(Math.abs(weaponStrikeAngle(weapon,age,true,v,false))<=1.7);assert.equal(weaponStrikeAngle(weapon,age,true,v,true),.38);if(age>=430)assert.equal(weaponStrikeAngle(weapon,age,true,v,false),.38);
 }
 assert.notEqual(weaponStrikeAngle('sword',100,true,0,false),.38);
});
test('crowd penalty prefers separation while labels and culling remain presentation-only',()=>{
 assert.ok(crowdCost({x:0,y:0},[{x:0,y:0}])>crowdCost({x:20,y:0},[{x:0,y:0}]));assert.equal(crowdCost({x:36,y:0},[{x:0,y:0}]),0);
 const peers=[{...self,id:'b'},{...self,id:'a'}];assert.equal(peerLabelLane(self,peers[1],peers),16);assert.equal(peerLabelLane(self,peers[0],peers),32);assert.equal(peerLabelLane(self,{x:100,y:100,id:'c'},peers),0);
 assert.equal(withinCombatView({x:800,y:500},{x:400,y:400}),true);assert.equal(withinCombatView({x:50,y:500},{x:400,y:400}),false);
});
