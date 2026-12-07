import test from 'node:test';
import assert from 'node:assert/strict';
import {WorldEngine} from '../../packages/game-core/src/world-sync.ts';
import {OpenWorldCombat} from '../../packages/game-core/src/open-world-combat.ts';
import {validCombat,decodeCombat,encodeCombat} from '../../packages/game-core/src/combat-delta.ts';
import {trialQuest} from '../../packages/game-core/src/world-interaction.ts';
import {baseWorldLoadout} from '../../packages/game-core/src/world-loadout.ts';
const actor={id:'a',owner:'a',name:'A',kind:'ranger',loadout:baseWorldLoadout('ranger')};
const fighter={...actor,x:800,y:970};
const snapshot=(combat,now=0)=>({...combat.view(fighter,now),fieldQuest:trialQuest(undefined,0)});
test('reject surface dungeon mob injection and inconsistent dungeon completion',()=>{
 const a=snapshot(new OpenWorldCombat('surface',true)),b=snapshot(new OpenWorldCombat('dungeon',false,true));
 assert.ok(validCombat(a));assert.ok(validCombat(b));
 assert.equal(validCombat({...a,mobs:[b.mobs[0]]}),false);
 assert.equal(validCombat({...b,dungeon:{room:1,status:'intermission',remainingMs:100}}),false);
 assert.equal(validCombat({...b,dungeon:{room:3,status:'cleared',remainingMs:0},mobs:[{...b.mobs[0],id:'d3-moss'}]}),false);
});
test('feature and region switches must be full packets even with a matching ack',()=>{
 const a=snapshot(new OpenWorldCombat('surface',true)),b=snapshot(new OpenWorldCombat('dungeon',false,true));
 assert.deepEqual(encodeCombat(b,a,2,2,3),b);
 assert.equal(decodeCombat({base:2,ack:3,changes:{dungeon:b.dungeon,mobs:b.mobs,drops:[],ore:0}},a,2,3),undefined);
 assert.equal(decodeCombat({base:2,ack:3,changes:{dungeon:undefined,mobs:a.mobs}},b,2,3),undefined);
 assert.equal(decodeCombat({base:2,ack:3,changes:{fieldQuest:undefined}},a,2,3),undefined);
});
test('successful fresh NPC interaction stops retained movement; rejected foreign session cannot stop actor',()=>{
 const e=new WorldEngine(0,'epoch',true);assert.ok(e.join(actor,'s','c','l',0).ok);let now=0,seq=0,p;
 const step=mask=>{const r=e.exchange('l','s',{seq:++seq,mask,run:false},now);assert.ok(r.ok);p=r.value.self;now+=50;e.advance(now);};
 for(let i=0;i<40;i++){step(1);if(p.y<560)break;}
 assert.ok(p.y<560&&p.y>505);
 assert.equal(e.interact('l','foreign','a',{landmark:'warden',verb:'open'},now).error,'WORLD_EXPIRED');
 const result=e.interact('l','s','a',{landmark:'warden',verb:'accept'},now);assert.ok(result.ok);assert.equal(result.value.quest.state,'active');
 const stopped=e.join(actor,'s','c','unused',now).value.snapshot.self;assert.equal(stopped.vx,0);assert.equal(stopped.vy,0);
 for(let i=0;i<8;i++){now+=50;e.advance(now);}
 const after=e.exchange('l','s',{seq:++seq,mask:0,run:false},now).value.self;
 assert.deepEqual({x:after.x,y:after.y},{x:stopped.x,y:stopped.y});
});
