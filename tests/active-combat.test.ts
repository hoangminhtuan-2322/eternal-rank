import test from 'node:test';
import assert from 'node:assert/strict';
import {ATTACK_MS,COMBAT_DURATION,createActive,tickActive,actActive,abandonActive,type ActiveState} from '../packages/game-core/src/active-combat.ts';
import {weaponProfiles,type WeaponId} from '../packages/game-core/src/combat.ts';
const start=1000;
const s=()=>createActive('elementalist','staff','training_slime',start);
test('active combat uses distinct weapon recovery and authoritative reach',()=>{
 for(const weapon of Object.keys(weaponProfiles) as WeaponId[]){
  const prev=createActive('berserker',weapon,'training_slime',start);
  const ready={...prev,distance:1};
  const a=actActive(ready,'attack',start);assert.equal(a.ok,true);assert.equal(a.state.seq,1);assert.equal(a.state.nextActionAt,start+ATTACK_MS[weapon]);assert.ok(a.state.enemyHp<prev.enemyHp);
  assert.equal(actActive(a.state,'attack',start).ok,false);assert.equal(prev.enemyHp,65);
 }
 assert.ok(ATTACK_MS.dagger<ATTACK_MS.greatsword);
 const a=actActive(createActive('berserker','sword','training_slime',start),'attack',start);
 assert.equal(a.ok,false);assert.equal(a.state.seq,0);
});
test('enemy AI advances without player action and has distinct approach behavior',()=>{
 const slime=createActive('ranger','bow','training_slime',start);
 const wolf=createActive('ranger','bow','training_wolf',start);
 assert.equal(tickActive(slime,start+1500).distance,3);
 assert.equal(tickActive(wolf,start+850).distance,2);
 const sentinel=createActive('ranger','bow','training_sentinel',start);
 assert.equal(tickActive(sentinel,start+1250).distance,3);
 assert.ok(tickActive(sentinel,start+2500).hp<sentinel.hp);
 assert.deepEqual(tickActive(slime,start-1),slime);
});
test('skill consumes mana, cooldown uses elapsed server time, regen capped',()=>{
 const a=actActive(s(),'skill',start);assert.ok(a.ok);
 assert.equal(a.state.mana,54);assert.equal(a.state.skillReadyAt,start+3000);
 const blocked=actActive(a.state,'skill',start+1100);assert.equal(blocked.ok,false);
 if(!blocked.ok)assert.equal(blocked.reason,'COOLDOWN');
 assert.equal(tickActive(a.state,start+2000).mana,56);
 assert.equal(tickActive(s(),start+2000).mana,65);
 assert.equal(actActive({...s(),mana:0},'skill',start).ok,false);
});
test('guard reduces damage only within guard window',()=>{
 const near={...s(),distance:1,nextEnemyAt:start+500};
 const g=actActive(near,'guard',start);assert.ok(g.ok);
 assert.ok(tickActive(g.state,start+500).hp>tickActive(near,start+500).hp);
 const late={...s(),distance:1,nextEnemyAt:start+1500};
 const b=actActive(late,'guard',start);assert.equal(tickActive(b.state,start+1500).hp,tickActive(late,start+1500).hp);
});
test('movement boundaries, no client-controlled clock, no repeated action during recovery',()=>{
 const a=actActive(s(),'approach',start);assert.ok(a.ok);assert.equal(a.state.distance,2);
 const fast=actActive(a.state,'retreat',start+10);assert.equal(fast.ok,false);assert.equal(fast.state.seq,1);
 const b=actActive(a.state,'retreat',start+450);assert.ok(b.ok);assert.equal(b.state.distance,4);
 assert.equal(actActive({...s(),distance:8},'retreat',start).ok,false);
});
test('wins, deaths, timeouts and abandonment are terminal and bounded',()=>{
 const win=actActive({...s(),enemyHp:1},'attack',start);assert.equal(win.state.outcome,'victory');assert.equal(win.state.enemyHp,0);
 assert.equal(actActive(win.state,'attack',start+2000).ok,false);
 const death=tickActive({...s(),hp:1,distance:1},start+1500);assert.equal(death.outcome,'defeat');assert.equal(death.hp,0);
 const draw=tickActive({...s(),nextEnemyAt:start+COMBAT_DURATION+1},start+COMBAT_DURATION);assert.equal(draw.outcome,'draw');
 const gone=abandonActive(s(),start+10);assert.equal(gone.outcome,'abandoned');assert.equal(tickActive(gone,start+5000).outcome,'abandoned');
 assert.ok(tickActive(s(),start+COMBAT_DURATION*100).events.length<=16);
});
test('single catch-up tick matches incremental ticks and leaves source immutable',()=>{
 const prev=s(),copy=structuredClone(prev);let current:ActiveState=prev;
 for(let time=start+500;time<=start+9000;time+=500)current=tickActive(current,time);
 assert.deepEqual(tickActive(prev,start+9000),current);assert.deepEqual(prev,copy);
});
