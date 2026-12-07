import test from 'node:test';
import assert from 'node:assert/strict';
import {deriveWorldLoadout,baseWorldLoadout} from '../../packages/game-core/src/world-loadout.ts';
import {initialProgress,combatBonuses} from '../../packages/game-core/src/progression.ts';
import {equipmentBonuses} from '../../packages/game-core/src/economy.ts';
import {weaponProfiles} from '../../packages/game-core/src/combat.ts';
import {WorldEngine} from '../../packages/game-core/src/world-sync.ts';
import {OpenWorldCombat} from '../../packages/game-core/src/open-world-combat.ts';
import {encodeCombat,decodeCombat,validCombat} from '../../packages/game-core/src/combat-delta.ts';
import {canStand,WORLD} from '../../packages/game-core/src/exploration.ts';
const gear=(item_id,slot,upgrade=0,equipped=true)=>({id:item_id,item_id,slot,upgrade,equipped});
const p=initialProgress(10000,0);p.attrs={strength:16,vitality:8,intellect:8,agility:8};
const load=deriveWorldLoadout('ranger',p,[gear('staff_2','weapon',2),gear('armor_2','armor',1),gear('relic_origin','relic')]);
const actor=(id,loadout=load)=>({owner:id,id,name:id,kind:'ranger',loadout});
const step=(e,from,to)=>{for(let t=from+50;t<=to;t+=50)e.advance(t);};
test('all eight equipped weapon lines use existing progression and gear formula',()=>{
 for(const weapon of Object.keys(weaponProfiles)){
  const g=[gear(weapon+'_2','weapon',2),gear('armor_2','armor',1),gear('relic_origin','relic'),gear('staff_9','weapon',10,false)];
  const a=deriveWorldLoadout('ranger',p,g),b=combatBonuses(p,weapon),c=equipmentBonuses(g,weapon);
  assert.equal(a.weapon,weapon);for(const k of ['hp','mana','attack','skill','armor','resist'])assert.equal(a[k],b[k]+c[k]);
 }
 assert.deepEqual(deriveWorldLoadout('ranger',initialProgress(),[]),baseWorldLoadout('ranger'));
});
test('first join and confirmed skill use real max HP, mana, weapon and server damage',()=>{
 const e=new WorldEngine(0,'epoch');assert.ok(e.join(actor('a'),'s','c','l',0).ok);const v=e.combatView('l','s',0);
 assert.equal(v.weapon,'staff');assert.equal(v.hp,100+load.hp);assert.equal(v.mana,45+load.mana);
 const c=new OpenWorldCombat('epoch'),a={id:'a',kind:'ranger',x:510,y:935,loadout:load};
 const r=c.act(a,{kind:'skill',target:'mob-0'},0,new Set(['a']));assert.ok(['HIT','KILLED'].includes(r));const after=c.view(a,0);
 assert.equal(after.mana,45+load.mana-weaponProfiles.staff.manaCost);const hit=after.events.find(e=>e.kind==='skill');assert.equal(hit.weapon,'staff');assert.equal(hit.amount,Math.min(65,35+load.attack+load.skill-2));
});
test('logout invalidates old lease immediately without resetting combat state or loadout',()=>{
 const e=new WorldEngine(0,'epoch');e.join(actor('a'),'s','c','l',0);
 for(let i=1;i<=8;i++){const t=(i-1)*200;assert.ok(e.exchange('l','s',{seq:i,mask:2,run:false},t).ok);step(e,t,t+200);}
 const before=e.exchange('l','s',{seq:9,mask:0,run:false},1600,{kind:'skill',target:'mob-2'});assert.ok(before.ok);const v=e.combatView('l','s',1600);assert.ok(['HIT','KILLED'].includes(v.result));
 e.revokeSession('s');assert.equal(e.binding('l','s',1600),undefined);assert.equal(e.exchange('l','s',{seq:10,mask:0,run:false},1600).error,'WORLD_EXPIRED');
 assert.ok(e.join(actor('a',baseWorldLoadout('ranger')),'s2','c2','l2',1600).ok);const after=e.combatView('l2','s2',1600);
 assert.equal(after.hp,v.hp);assert.equal(after.mana,v.mana);assert.equal(after.skillMs,v.skillMs);assert.equal(after.weapon,v.weapon);assert.equal(e.combatBaseline('l2','s2',1600),undefined);
});
test('logout in wilds leaves character vulnerable for grace interval, not instant immunity',()=>{
 const e=new WorldEngine(0,'epoch');e.join(actor('a',baseWorldLoadout('ranger')),'s','c','l',0);
 for(let i=1;i<=9;i++){const t=(i-1)*200;e.exchange('l','s',{seq:i,mask:2,run:false},t);step(e,t,t+200);}
 e.exchange('l','s',{seq:10,mask:0,run:false},1800);const before=e.combatView('l','s',1800);e.revokeSession('s');step(e,1800,4200);
 assert.ok(e.join(actor('a'),'s2','c2','l2',4200).ok);const after=e.combatView('l2','s2',4200);assert.ok(after.hp<before.hp);assert.equal(after.weapon,'bow');
});
test('combat delta roundtrip, keyframes and atomic rejection of invalid changes',()=>{
 const c=new OpenWorldCombat('epoch'),a={id:'a',kind:'ranger',x:510,y:935,loadout:load};const before=c.view(a,0);c.act(a,{kind:'attack',target:'mob-0'},0,new Set(['a']));const after=c.view(a,0);
 const packet=encodeCombat(after,before,1,1,2);assert.deepEqual(decodeCombat(packet,before,1,2),after);assert.ok(validCombat(after));
 const same=encodeCombat(after,after,2,2,3);assert.ok('changes' in same);assert.deepEqual(decodeCombat(same,after,2,3),after);assert.equal(decodeCombat(same,after,1,3),undefined);
 assert.equal(decodeCombat({...same,changes:{hp:-1}},after,2,3),undefined);assert.equal(decodeCombat({...same,changes:{weapon:'sword'}},after,2,3),undefined);assert.equal(decodeCombat({...same,changes:{mobs:[{x:-1}]}},after,2,3),undefined);
 assert.deepEqual(encodeCombat(after,before,1,0,2),after);assert.deepEqual(encodeCombat(after,before,24,24,25),after);
});
test('50 players, same trace: compare full combat payload with delta and decode every packet',()=>{
 const e=new WorldEngine(0,'epoch');for(let i=0;i<50;i++)assert.ok(e.join(actor('a'+i,baseWorldLoadout('ranger')),'s'+i,'c'+i,'l'+i,0).ok);
 let full=0,delta=0,packets=0,keyframes=0;const cache=new Map();const start=performance.now();
 for(let t=50;t<=60000;t+=50){e.advance(t);if(t%200)continue;for(let i=0;i<50;i++){
  const prior=e.combatBaseline('l'+i,'s'+i,t),seq=t/200;const r=e.exchange('l'+i,'s'+i,{seq,mask:t<1800?2:0,run:false},t,{kind:'attack',target:'mob-'+i%5});assert.ok(r.ok);
  const next=e.combatBaseline('l'+i,'s'+i,t),packet=encodeCombat(next,prior,seq-1,seq-1,seq);const decoded=decodeCombat(packet,cache.get(i),seq-1,seq);assert.deepEqual(decoded,next);cache.set(i,decoded);assert.ok(next.mobs.every(canStand));
  full+=Buffer.byteLength(JSON.stringify(next));delta+=Buffer.byteLength(JSON.stringify(packet));packets++;if(!('changes' in packet))keyframes++;
 }}assert.equal(packets,15000);assert.ok(delta<full*.6);console.log('UGW03_DELTA '+JSON.stringify({packets,full,delta,keyframes,elapsedMs:performance.now()-start}));
});
