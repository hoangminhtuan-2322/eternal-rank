import test from 'node:test';
import assert from 'node:assert/strict';
import {ARENA,DODGE,createDungeon,spatialWeapons,pillars,segmentCircle,createSpatial,tickSpatial,commandSpatial,parseCommand,abandonSpatial,type SpatialState} from '../packages/game-core/src/spatial-combat.ts';
import {weaponProfiles,type WeaponId} from '../packages/game-core/src/combat.ts';
const start=1000;
const s=()=>createSpatial('elementalist','staff','training_sentinel',start);
test('swept collision detects hit, miss, start-inside and tangent',()=>{
 assert.equal(segmentCircle({x:0,y:0},{x:100,y:0},{x:50,y:0},10),.4);
 assert.equal(segmentCircle({x:0,y:0},{x:100,y:0},{x:50,y:20},10),null);
 assert.equal(segmentCircle({x:0,y:0},{x:100,y:0},{x:50,y:10},10),.5);
 assert.equal(segmentCircle({x:0,y:0},{x:0,y:0},{x:0,y:0},10),0);
});
test('strict input and server movement speed, no instant teleport',()=>{
 for(const invalid of [null,{kind:'move',x:NaN,y:5},{kind:'move',x:900,y:5},{kind:'attack',x:20,y:20,power:999},{kind:['move'],x:100,y:100},{kind:'guard',x:5}])assert.equal(parseCommand(invalid),null);
 const prev=s(),m=commandSpatial(prev,{kind:'move',x:775,y:240},start);
 assert.ok(m.ok);assert.deepEqual(m.state.player,prev.player);assert.equal(m.state.target.x,772);
 const next=tickSpatial(m.state,start+500);assert.ok(Math.abs(next.player.x-prev.player.x-ARENA.playerSpeed*.5)<.001);assert.equal(prev.player.x,175);
 assert.equal(commandSpatial(next,{kind:'guard'},start).ok,false);
});
test('player cannot pass through pillar or leave arena',()=>{
 const p=pillars[0],prev={...s(),player:{x:p.x-100,y:p.y},target:{x:p.x+100,y:p.y}};
 const next=tickSpatial(prev,start+1000);assert.ok(Math.hypot(next.player.x-p.x,next.player.y-p.y)>=p.r+15);assert.ok(next.player.x<p.x);
 const edge=commandSpatial({...s(),player:{x:30,y:40}},{kind:'move',x:0,y:0},start).state;
 const done=tickSpatial(edge,start+500);assert.ok(done.player.x>=ARENA.margin&&done.player.y>=ARENA.margin);
});
test('all weapons distinct and attack recovery enforced; ranged launch, melee hit',()=>{
 assert.deepEqual(Object.keys(spatialWeapons).sort(),Object.keys(weaponProfiles).sort());
 assert.equal(new Set(Object.values(spatialWeapons).map(v=>v.effect)).size,8);
 for(const weapon of Object.keys(spatialWeapons) as WeaponId[]){
  const prev={...createSpatial('berserker',weapon,'training_slime',start),foe:{x:220,y:240}};
  const result=commandSpatial(prev,{kind:'attack',...prev.foe},start);assert.ok(result.ok,weapon);
  if(spatialWeapons[weapon].speed){assert.equal(result.state.shots.length,1);assert.equal(result.state.enemyHp,65);}else assert.ok(result.state.enemyHp<65,weapon);
  assert.equal(commandSpatial(result.state,{kind:'attack',...prev.foe},start).reason,'ACTION_WAIT');
 }
});
test('projectile only damages on swept impact, can miss and be blocked',()=>{
 const prev={...s(),player:{x:200,y:240},target:{x:200,y:240},foe:{x:350,y:240},enemyReadyAt:start+100000};
 const fire=commandSpatial(prev,{kind:'attack',x:350,y:240},start).state;
 assert.equal(fire.enemyHp,prev.enemyHp);assert.equal(fire.shots.length,1);
 const hit=tickSpatial(fire,start+650);assert.ok(hit.enemyHp<prev.enemyHp);assert.equal(hit.shots.length,0);assert.ok(hit.events.some(e=>e.kind==='hit'));
 const wrong=commandSpatial(prev,{kind:'attack',x:20,y:240},start).state;
 assert.equal(tickSpatial(wrong,start+1500).enemyHp,prev.enemyHp);
 const wall={...prev,player:{x:260,y:128},target:{x:260,y:128},foe:{x:540,y:128}};
 const blocked=commandSpatial(wall,{kind:'attack',x:540,y:128},start).state;
 const after=tickSpatial(blocked,start+650);assert.equal(after.enemyHp,wall.enemyHp);assert.equal(after.shots.length,0);assert.ok(after.events.some(e=>e.kind==='miss'));
});
test('AI moves independently, sentinel launches projectiles, guard protects',()=>{
 const original=s(),moved=tickSpatial(original,start+500);assert.ok(moved.foe.x<original.foe.x);
 const close={...s(),player:{x:200,y:240},target:{x:200,y:240},foe:{x:350,y:240},enemyReadyAt:start+50};
 const launched=tickSpatial(close,start+50);assert.equal(launched.shots[0].owner,'enemy');
 const hit=tickSpatial(launched,start+800);assert.ok(hit.hp<close.hp);
 const guard=commandSpatial(close,{kind:'guard'},start).state;assert.ok(tickSpatial(guard,start+800).hp>hit.hp);
 const evade=commandSpatial(close,{kind:'move',x:200,y:440},start).state;assert.equal(tickSpatial(evade,start+800).hp,close.hp);
});
test('skill cost, cooldown, outcomes and catch-up remain bounded',()=>{
 const prev=s(),skill=commandSpatial(prev,{kind:'skill',x:600,y:240},start);assert.ok(skill.ok);assert.equal(skill.state.mana,54);
 assert.equal(commandSpatial(skill.state,{kind:'skill',x:600,y:240},start+1100).reason,'COOLDOWN');
 const a=tickSpatial(skill.state,start+4000);assert.ok(a.mana<=a.maxMana);
 let b:SpatialState=skill.state;for(let time=start+100;time<=start+4000;time+=100)b=tickSpatial(b,time);
 assert.deepEqual(a,b);
 const ended=abandonSpatial(a,start+4000);assert.notEqual(ended.outcome,'active');assert.equal(commandSpatial(ended,{kind:'guard'},start+5000).ok,false);
 const huge=tickSpatial(prev,start+3600000);assert.notEqual(huge.outcome,'active');assert.ok(huge.events.length<=24);assert.ok(huge.shots.length<=32);
});

test('dodge is bounded, has its own cooldown and accepts pre-upgrade battle state',()=>{
 const {dodgeReadyAt:unused,...old}=s();
 const input={kind:'dodge',x:770,y:240};
 assert.equal(parseCommand({...input,distance:999}),null);
 const result=commandSpatial({...old,nextActionAt:start+900},input,start);
 assert.ok(result.ok);
 assert.equal(result.state.player.x,old.player.x+DODGE.distance);
 assert.deepEqual(result.state.target,result.state.player);
 assert.equal(result.state.nextActionAt,start+900);
 assert.equal(result.state.dodgeReadyAt,start+DODGE.cooldown);
 assert.deepEqual(result.state.events.at(-1),{id:1,kind:'dodge',x:175,y:240,at:start,tx:283,ty:240});
 const repeated=commandSpatial(result.state,input,start+200);
 assert.equal(repeated.reason,'DODGE_COOLDOWN');
 assert.equal(repeated.state.seq,result.state.seq);
 const wall={...old,player:{x:340,y:128},target:{x:340,y:128}};
 const stopped=commandSpatial(wall,{kind:'dodge',x:600,y:128},start);
 assert.ok(stopped.ok);
 assert.ok(stopped.state.player.x<357);
 const edge={...old,player:{x:ARENA.margin,y:240},target:{x:ARENA.margin,y:240}};
 const blocked=commandSpatial(edge,{kind:'dodge',x:0,y:240},start);
 assert.equal(blocked.reason,'DODGE_BLOCKED');
 assert.equal(blocked.state.dodgeReadyAt,undefined);
});
test('dodge can leave a boss telegraph before impact',()=>{
 const prev=createDungeon('berserker','sword','moss_king',start,{hp:0,mana:0,attack:0,skill:0,armor:0,resist:0});
 prev.dungeon!.room=3;
 prev.enemyReadyAt=start+5000;
 prev.dungeon!.hazard={...prev.player,r:68,pattern:'circle',at:start+50,power:20};
 const dodge=commandSpatial(prev,{kind:'dodge',x:400,y:240},start);
 assert.ok(dodge.ok);
 assert.equal(tickSpatial(prev,start+50).hp,prev.hp-20);
 assert.equal(tickSpatial(dodge.state,start+50).hp,prev.hp);
});
