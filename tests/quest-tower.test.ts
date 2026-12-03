import test from 'node:test';import assert from 'node:assert/strict';
import {quests,questById,metrics} from '../packages/content/src/quests.ts';
import {periodFor,validPeriod,questStatus,towerFloor,TOWER_CAP,DAY,WEEK} from '../packages/game-core/src/quest-tower.ts';
import {createTower,tickSpatial,commandSpatial,abandonSpatial} from '../packages/game-core/src/spatial-combat.ts';
test('30 bilingual quest templates, valid prerequisites, counts and rewards',()=>{assert.equal(quests.length,30);assert.equal(new Set(quests.map(q=>q.id)).size,30);for(const [group,count] of [['main',10],['side',8],['daily',6],['weekly',6]])assert.equal(quests.filter(q=>q.group===group).length,count);for(const q of quests){assert.ok(q.vi&&q.en&&q.target>0&&q.exp>0&&q.gold>0&&metrics.includes(q.metric));if(q.previous)assert.ok(quests.indexOf(questById(q.previous)!)<quests.indexOf(q));}assert.equal(questById('__proto__'),undefined);});
test('UTC day and Monday week boundaries, valid past periods and rejection of future/malformed periods',()=>{const t=Date.parse('2026-12-07T00:00:00Z');assert.equal(periodFor('day',t-1),t-DAY);assert.equal(periodFor('day',t),t);assert.equal(periodFor('week',t-1),t-WEEK);assert.equal(periodFor('week',t),t);assert.equal(periodFor('life',t),-1);assert.ok(validPeriod('week',t-WEEK*100,t));assert.ok(validPeriod('day',t-DAY*100,t));for(const p of [t+DAY,t-1,NaN,'-1',-1])assert.equal(validPeriod('day',p,t),false);});
test('claim state is gated, earned and claimed independently of current time',()=>{const q=questById('m02')!;assert.equal(questStatus(q,10,false,false),'locked');assert.equal(questStatus(q,4,false,true),'progress');assert.equal(questStatus(q,5,false,true),'ready');assert.equal(questStatus(q,0,true,false),'claimed');});
test('100 tower floors, boss every tenth, valid stats and rising regular floor difficulty',()=>{let prev=0;let boss=0;for(let f=1;f<=TOWER_CAP;f++){const s=towerFloor(f)!;assert.equal(s.floor,f);assert.ok(s.level>=3&&s.hp>0&&s.exp>0&&s.gold>0);if(s.boss)boss++;else{assert.ok(s.hp>prev);prev=s.hp;}assert.equal(!!s.boss,f%10===0);}assert.equal(boss,10);for(const f of [0,101,-1,1.2,'10',NaN])assert.equal(towerFloor(f),null);});
test('ordinary and boss floors use authoritative combat, loot only on milestone, terminal single room',()=>{const bonus={hp:100,mana:20,attack:500,skill:0,armor:5,resist:5};for(const f of [1,10,50,100]){const s=createTower('berserker','sword',f,1000,bonus);assert.equal(s.tower?.floor,f);assert.equal(s.enemyHp,towerFloor(f)!.hp);assert.equal(s.deadline,121000);assert.equal(!!s.loot,f%10===0);assert.equal(s.dungeon?.room,f%10===0?3:undefined);const a=commandSpatial({...s,player:{x:200,y:240},target:{x:200,y:240},foe:{x:245,y:240},enemyHp:1,enemyReadyAt:100000},{kind:'attack',x:245,y:240},1000);assert.ok(a.ok);assert.equal(a.state.outcome,'victory');assert.equal(a.state.enemyHp,0);assert.equal(a.state.tower?.floor,f);assert.equal(s.outcome,'active');assert.equal(abandonSpatial(s,1050).outcome,'abandoned');assert.notEqual(tickSpatial(s,121000).outcome,'active');}});

test('all 100 floors are winnable by ordinary simulated combat with a strong synthetic build',()=>{
 for(let f=1;f<=TOWER_CAP;f++){
  const start=1000;let s=createTower('ranger','bow',f,start,{hp:2500,mana:100,attack:150,skill:10,armor:80,resist:80});
  for(let time=start;time<=s.deadline&&s.outcome==='active';time+=50){
   s=tickSpatial(s,time);if(s.outcome!=='active')break;
   const distance=Math.hypot(s.foe.x-s.player.x,s.foe.y-s.player.y);
   if(distance>330&&s.target.x!==350)s=commandSpatial(s,{kind:'move',x:350,y:240},time).state;
   else if(distance>=1&&distance<=350&&time>=s.nextActionAt){
    const attack=commandSpatial(s,{kind:'attack',x:s.foe.x,y:s.foe.y},time);assert.ok(attack.ok,'floor '+f);s=attack.state;
   }
   assert.ok(s.hp<=s.maxHp&&s.mana<=s.maxMana&&s.shots.length<=32&&s.events.length<=24);
  }
  assert.equal(s.outcome,'victory','floor '+f);assert.equal(s.tower?.floor,f);assert.equal(s.enemyHp,0);assert.equal(s.dungeon?.hazard,undefined);
 }
});
