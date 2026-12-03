import test from 'node:test';
import assert from 'node:assert/strict';
import {weapons} from '../packages/content/src/weapons.ts';
import {weaponProfiles,trainingEnemies,createCombat,advanceCombat,damage,isWeapon,isEnemy,isAction,MAX_TURNS,type CombatState,type Action} from '../packages/game-core/src/combat.ts';
function step(s:CombatState,a:Action){const r=advanceCombat(s,a);if(!r.ok)throw Error(r.reason);return r;}
test('all eight weapon families use valid profiles; unknown IDs rejected',()=>{
 assert.deepEqual(Object.keys(weaponProfiles).sort(),weapons.map(w=>w.id).sort());
 for(const w of weapons){assert.equal(weaponProfiles[w.id].damage,w.damage);assert.ok(weaponProfiles[w.id].power>0);}
 assert.equal(Object.keys(trainingEnemies).length,3);
 assert.equal(isWeapon('__proto__'),false);assert.equal(isEnemy('constructor'),false);assert.equal(isAction('win'),false);
 assert.throws(()=>createCombat('berserker','invalid' as never,'training_slime'));
});
test('three starter classes have distinct server starting stats',()=>{
 const b=createCombat('berserker','sword','training_slime'),r=createCombat('ranger','bow','training_slime'),e=createCombat('elementalist','staff','training_slime');
 assert.ok(b.hp>r.hp&&r.hp>e.hp);assert.ok(e.mana>r.mana&&r.mana>b.mana);assert.equal(b.turn,0);
});
test('damage respects physical magical and hybrid defenses',()=>{
 assert.equal(damage(30,'physical',10,4),20);assert.equal(damage(30,'magical',10,4),26);assert.equal(damage(30,'hybrid',10,4),23);assert.equal(damage(1,'physical',99,99),1);assert.throws(()=>damage(NaN,'physical',1,1));
});
test('range rejection does not consume turn or mutate state',()=>{
 const s=createCombat('berserker','greatsword','training_slime'),copy=structuredClone(s);
 assert.deepEqual(advanceCombat(s,'attack'),{ok:false,reason:'OUT_OF_RANGE'});assert.deepEqual(s,copy);
 const moved=step(s,'approach').state;assert.equal(moved.distance,1);assert.equal(moved.turn,1);assert.deepEqual(s,copy);
 assert.ok(step(moved,'attack').state.enemyHp<moved.enemyHp);
});
test('ranged and magical attacks work at distance; enemy approaches',()=>{
 const s=createCombat('elementalist','staff','training_slime');const r=step(s,'attack');
 assert.equal(r.state.enemyHp,50);assert.equal(r.state.hp,s.hp);assert.equal(r.state.distance,3);assert.deepEqual(r.events.map(x=>x.type),['attack','enemy_approach']);
});
test('skill charges mana, starts cooldown, rejects repeat, guard recovers',()=>{
 const s=createCombat('elementalist','staff','training_sentinel');
 const r=step(s,'skill').state;assert.equal(r.mana,54);assert.equal(r.cooldown,2);
 assert.deepEqual(advanceCombat(r,'skill'),{ok:false,reason:'COOLDOWN'});
 const g=step(r,'guard').state;assert.equal(g.cooldown,1);assert.equal(g.mana,57);
 assert.deepEqual(advanceCombat({...g,cooldown:0,mana:0},'skill'),{ok:false,reason:'NO_MANA'});
});
test('guard reduces incoming damage and caps mana; retreat increases distance',()=>{
 const s={...createCombat('berserker','sword','training_wolf'),distance:1};
 const hit=step(s,'attack').state,g=step(s,'guard').state;
 assert.ok(g.hp>hit.hp);assert.equal(g.mana,s.maxMana);assert.equal(step(s,'retreat').state.distance,2);
 assert.deepEqual(advanceCombat({...s,distance:8},'retreat'),{ok:false,reason:'AT_BOUNDARY'});
});
test('win stops enemy retaliation and rejects subsequent actions',()=>{
 const s={...createCombat('berserker','greatsword','training_slime'),distance:1,enemyHp:1};
 const r=step(s,'attack');assert.equal(r.state.outcome,'victory');assert.equal(r.state.enemyHp,0);assert.equal(r.state.hp,s.hp);assert.equal(r.events.at(-1)?.type,'victory');
 assert.deepEqual(advanceCombat(r.state,'attack'),{ok:false,reason:'FINISHED'});
});
test('loss clamps HP and turn limit prevents endless encounters',()=>{
 const s={...createCombat('ranger','bow','training_sentinel'),distance:1,hp:1};const r=step(s,'guard');assert.equal(r.state.hp,0);assert.equal(r.state.outcome,'defeat');
 const d={...createCombat('ranger','bow','training_slime'),turn:MAX_TURNS-1};assert.equal(step(d,'guard').state.outcome,'draw');
});
