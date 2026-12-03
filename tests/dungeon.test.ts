import test from 'node:test';import assert from 'node:assert/strict';
import {bosses,bossById,phaseFor,dangerContains} from '../packages/content/src/bosses.ts';
import {createDungeon,commandSpatial,tickSpatial,abandonSpatial,type SpatialState} from '../packages/game-core/src/spatial-combat.ts';
import {planLoot} from '../packages/game-core/src/loot.ts';
import {rarityWeights,RARITY_TOTAL} from '../packages/game-core/src/loot-rarity.ts';
const bonuses={hp:100,mana:0,attack:40,skill:0,armor:0,resist:0},start=1000;
const dungeon=()=>createDungeon('berserker','sword','moss_king',start,bonuses);
function near(s:SpatialState,hp=1){return {...s,player:{x:200,y:240},target:{x:200,y:240},foe:{x:245,y:240},enemyHp:hp,nextActionAt:0,enemyReadyAt:s.now+100000};}
function finalRoom(s=dungeon()){let a=commandSpatial(near(s),{kind:'attack',x:245,y:240},s.now).state;return commandSpatial(near(a),{kind:'attack',x:245,y:240},a.now).state;}
test('five bosses have ascending gates, stats, stable identities and valid patterns',()=>{assert.equal(bosses.length,5);for(let i=0;i<bosses.length;i++){const b=bosses[i];assert.equal(bossById(b.id),b);assert.equal(b.previous,i?bosses[i-1].id:null);if(i){assert.ok(b.hp>bosses[i-1].hp);assert.ok(b.level>bosses[i-1].level);}assert.ok(b.windup>=1700);}assert.equal(bossById('__proto__'),undefined);});
test('three rooms transition without premature victory and preserve sequence',()=>{const s=dungeon(),a=commandSpatial(near(s),{kind:'attack',x:245,y:240},start).state;assert.equal(a.dungeon?.room,2);assert.equal(a.outcome,'active');assert.equal(a.seq,1);const b=commandSpatial(near(a),{kind:'attack',x:245,y:240},start).state;assert.equal(b.dungeon?.room,3);assert.equal(b.enemyHp,180);assert.equal(b.seq,2);assert.equal(s.dungeon?.room,1);const win=commandSpatial(near(b),{kind:'attack',x:245,y:240},start).state;assert.equal(win.outcome,'victory');assert.equal(win.seq,3);});
test('boss phase threshold and immutable simulation state',()=>{assert.equal(phaseFor(121,180),1);assert.equal(phaseFor(120,180),2);assert.equal(phaseFor(60,180),3);const s=finalRoom();const hit=commandSpatial(near(s,120),{kind:'attack',x:245,y:240},start).state;assert.equal(hit.dungeon?.phase,2);const next=commandSpatial(near(hit,70),{kind:'attack',x:245,y:240},start).state;assert.equal(next.dungeon?.phase,3);assert.equal(s.dungeon?.phase,1);});
test('telegraphed hazard resolves only after windup; dodging avoids damage',()=>{const s=finalRoom();s.dungeon!.nextHazardAt=start+50;s.enemyReadyAt=start+100000;const warned=tickSpatial(s,start+50);assert.ok(warned.dungeon?.hazard);const z=warned.dungeon!.hazard!;assert.equal(warned.hp,s.hp);assert.equal(tickSpatial(warned,z.at-50).hp,s.hp);assert.ok(tickSpatial(warned,z.at).hp<s.hp);
 const moved=commandSpatial(warned,{kind:'move',x:175,y:50},start+50).state;assert.equal(tickSpatial(moved,z.at).hp,s.hp);assert.ok(warned.dungeon?.hazard);
});
test('circle, ring and cross geometry have safe zones',()=>{assert.equal(dangerContains('circle',0,0,0,0,100),true);assert.equal(dangerContains('circle',101,0,0,0,100),false);assert.equal(dangerContains('ring',0,0,0,0,100),false);assert.equal(dangerContains('ring',75,0,0,0,100),true);assert.equal(dangerContains('cross',150,10,0,0,100),true);assert.equal(dangerContains('cross',100,100,0,0,100),false);});
test('dungeon clock and catch-up bounded; abandonment terminal',()=>{const s=dungeon();assert.equal(s.deadline,start+240000);const gone=abandonSpatial(s,start+50);assert.equal(gone.outcome,'abandoned');assert.equal(commandSpatial(gone,{kind:'guard'},start+100).ok,false);const done=tickSpatial(s,start+9999999);assert.notEqual(done.outcome,'active');assert.ok(done.events.length<=24);assert.ok(done.shots.length<=32);});
test('loot eligibility and exact Eternal roll for all bosses',()=>{assert.equal(rarityWeights[9],1);assert.equal(RARITY_TOTAL,100000);for(const b of bosses){const p=planLoot(b.enemy,b.id,n=>n===RARITY_TOTAL?99999:0);assert.equal(p.gear?.rarity,9);assert.equal(p.ore,b.ore);assert.equal(p.crystal,b.crystal);}const no=planLoot('training_slime',undefined,n=>n-1);assert.equal(no.gear,null);assert.equal(no.ore,1);assert.equal(no.crystal,0);const yes=planLoot('training_wolf',undefined,()=>0);assert.equal(yes.gear?.rarity,0);assert.equal(yes.ore,2);assert.equal(yes.crystal,1);});

test('all five bosses complete three rooms through normal movement, attacks and simulated time',()=>{
 for(const boss of bosses){
  // Strong synthetic test build, no state overrides or instant kills during the run.
  let s=createDungeon('ranger','bow',boss.id,start,{hp:1500,mana:100,attack:80,skill:10,armor:30,resist:30});
  const rooms=new Set<number>([1]);
  for(let time=start;time<=s.deadline&&s.outcome==='active';time+=50){
   s=tickSpatial(s,time);if(s.outcome!=='active')break;
   rooms.add(s.dungeon!.room);
   const distance=Math.hypot(s.foe.x-s.player.x,s.foe.y-s.player.y);
   if(distance>330&&s.target.x!==350){s=commandSpatial(s,{kind:'move',x:350,y:240},time).state;}
   else if(distance>=1&&distance<=350&&time>=s.nextActionAt){
    const attack=commandSpatial(s,{kind:'attack',x:s.foe.x,y:s.foe.y},time);assert.ok(attack.ok,boss.id);s=attack.state;
   }
   assert.ok(s.hp<=s.maxHp&&s.mana<=s.maxMana&&s.shots.length<=32&&s.events.length<=24);
  }
  assert.equal(s.outcome,'victory',boss.id);assert.deepEqual([...rooms],[1,2,3],boss.id);assert.equal(s.dungeon?.room,3);assert.equal(s.enemyHp,0);assert.equal(s.dungeon?.hazard,undefined);
 }
});
test('all five bosses use catalog telegraphs and change phase without mutating previous snapshot',()=>{
 for(const boss of bosses){
  const s=finalRoom(createDungeon('berserker','sword',boss.id,start,bonuses));
  const hit=commandSpatial(near(s,Math.floor(boss.hp*2/3)+1),{kind:'attack',x:245,y:240},start).state;
  assert.equal(hit.dungeon?.phase,2,boss.id);assert.equal(s.dungeon?.phase,1);
  const next=commandSpatial(near(hit,Math.floor(boss.hp/3)+1),{kind:'attack',x:245,y:240},start).state;
  assert.equal(next.dungeon?.phase,3,boss.id);
  for(const phase of [1,2,3]){
   const testState={...s,dungeon:{...s.dungeon!,phase,nextHazardAt:start+50},enemyReadyAt:start+100000};
   const warned=tickSpatial(testState,start+50),z=warned.dungeon!.hazard!;
   assert.equal(z.pattern,phase===3?'circle':boss.pattern,boss.id);assert.equal(z.at,start+50+boss.windup);assert.equal(z.r,boss.radius+12*(phase-1));
   assert.equal(warned.hp,testState.hp);assert.equal(testState.dungeon.hazard,undefined);
   // Real movement out of all three shapes, away from the central pillars.
   const moved=commandSpatial(warned,{kind:'move',x:28,y:28},start+50).state;
   assert.equal(tickSpatial(moved,z.at).hp,testState.hp,boss.id);
   assert.equal(abandonSpatial(warned,start+50).dungeon?.hazard,undefined);
  }
 }
});
test('projectile final hit clears old shots across room boundary and cannot damage the next room',()=>{
 const s=near(createDungeon('ranger','bow','moss_king',start,bonuses));
 s.shots=[{id:1,owner:'hero',x:215,y:240,vx:420,vy:0,remaining:100,radius:6,power:100},{id:2,owner:'hero',x:215,y:240,vx:420,vy:0,remaining:100,radius:6,power:100},{id:3,owner:'enemy',x:205,y:240,vx:-245,vy:0,remaining:100,radius:10,power:100}];s.shotId=3;
 const next=tickSpatial(s,start+50);assert.equal(next.dungeon?.room,2);assert.equal(next.enemyHp,next.enemyMaxHp);assert.deepEqual(next.shots,[]);assert.equal(next.hp,next.maxHp);assert.equal(s.shots.length,3);
});
test('every monster gear eligibility boundary and every loot tier selects a valid item',()=>{
 for(const [enemy,rate] of [['training_slime',20],['training_wolf',30],['training_sentinel',40]] as const){
  for(const [r,expected] of [[rate-1,true],[rate,false]] as const){const values=[9,r,99999,0];const p=planLoot(enemy,undefined,()=>values.shift()!);assert.equal(!!p.gear,expected);assert.equal(p.crystal,1);if(p.gear)assert.equal(p.gear.rarity,9);}
 }
 let offset=0;for(let tier=0;tier<rarityWeights.length;tier++){const values=[0,offset,0],p=planLoot('training_slime','moss_king',()=>values.shift()!);assert.equal(p.gear?.rarity,tier);assert.notEqual(p.gear?.kind,'material');offset+=rarityWeights[tier];}
});
