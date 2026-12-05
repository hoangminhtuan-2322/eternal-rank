import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BattleSyncGate,ReadFence,freshBattleSnapshot} from '../apps/client/src/sync-guard.ts';
test('initial read required and concurrent requests rejected',()=>{
 const g=new BattleSyncGate();assert.equal(g.begin(true,0),false);assert.ok(g.begin(false,0));assert.equal(g.begin(false,0),false);g.finish('verified',0);assert.ok(g.begin(true,1));assert.equal(g.begin(true,1),false);assert.equal(g.begin(false,1),false);g.finish('verified',2);assert.ok(g.ready);
});
test('uncertain write requires a fresh read and cannot be replayed',()=>{
 const g=new BattleSyncGate();g.begin(false,0);g.finish('verified',0);g.begin(true,1);g.finish('uncertain',2);assert.equal(g.ready,false);assert.equal(g.begin(true,10000,true),false);assert.equal(g.shouldPoll(false,true,1001),false);assert.equal(g.shouldPoll(false,true,1002),true);assert.ok(g.begin(false,1002));g.finish('verified',1003);assert.ok(g.begin(true,1004));
});
test('read failures back off with a cap, manual reads remain available',()=>{
 const g=new BattleSyncGate();let now=0;for(const delay of [1000,2000,4000,8000,12800,12800]){assert.ok(g.begin(false,now,true));g.finish('uncertain',now);assert.equal(g.shouldPoll(true,true,now+delay-1),false);assert.equal(g.shouldPoll(true,true,now+delay),true);now+=delay;}
 assert.equal(g.shouldPoll(true,false,now),false);assert.ok(g.begin(false,now,true));g.finish('verified',now);assert.equal(g.shouldPoll(false,true,now),false);
});
test('unauthorized halts automatic reads and writes until explicit verified read',()=>{
 const g=new BattleSyncGate();g.begin(false,0);g.finish('unauthorized',1);assert.equal(g.shouldPoll(true,true,99999),false);assert.equal(g.begin(true,99999,true),false);assert.ok(g.begin(false,99999,true));g.finish('verified',100000);assert.ok(g.ready);
});
test('session read fence rejects stale reads after newer reads or mutations',()=>{
 const f=new ReadFence(),a=f.begin(),b=f.begin();assert.equal(f.accepts(a),false);assert.ok(f.accepts(b));f.invalidate();assert.equal(f.accepts(b),false);const c=f.begin();assert.ok(f.accepts(c));
});
test('battle writes use live snapshot age even when the UI timer was suspended',()=>{
 assert.equal(freshBattleSnapshot(1000,10000,500,2500),true);
 assert.equal(freshBattleSnapshot(1000,10000,500,2501),false);
 assert.equal(freshBattleSnapshot(1000,10000,500,499),false);
 assert.equal(freshBattleSnapshot(1000,1500,500,1000),false);
 assert.equal(freshBattleSnapshot(1000,1500,500,999),true);
 for(const value of [NaN,Infinity,-Infinity])assert.equal(freshBattleSnapshot(1000,10000,500,value),false);
});
test('one new intent survives an in-flight verified poll without concurrent POSTs',()=>{
 const g=new BattleSyncGate<string>();g.begin(false,0);assert.equal(g.deferDuringRead('attack','a',2,0),false);g.finish('verified',1);
 assert.ok(g.begin(false,2));assert.equal(g.reading,true);assert.ok(g.deferDuringRead('attack','a',2,3));assert.equal(g.deferDuringRead('guard','a',2,4),false);assert.equal(g.begin(true,4),false);
 g.finish('verified',5);assert.equal(g.takeDeferred('a',2,true,5),'attack');assert.equal(g.takeDeferred('a',2,true,5),undefined);assert.ok(g.begin(true,6));assert.equal(g.reading,false);assert.equal(g.deferDuringRead('attack','a',2,6),false);g.finish('uncertain',7);
 assert.ok(g.begin(false,1007));g.finish('verified',1008);assert.equal(g.takeDeferred('a',3,true,1008),undefined);
});
test('read handoff drops uncertain, unauthorized, replaced, advanced, terminal or expired intents',()=>{
 for(const [result,id,seq,active,now] of [
  ['uncertain','a',2,true,10],['unauthorized','a',2,true,10],['verified','b',2,true,10],['verified','a',3,true,10],['verified','a',2,false,10],['verified','a',2,true,2004],['verified','a',2,true,2],['verified','a',2,true,NaN]
 ] as const){
  const g=new BattleSyncGate<string>();g.begin(false,0);g.finish('verified',1);g.begin(false,2);assert.ok(g.deferDuringRead('abandon','a',2,3));g.finish(result,5);assert.equal(g.takeDeferred(id,seq,active,now),undefined);
 }
});
test('randomized backoff delays reads without delaying manual recovery or replaying writes',()=>{
 const g=new BattleSyncGate(()=>1);g.begin(false,0);g.finish('uncertain',0);
 assert.equal(g.shouldPoll(true,true,1499),false);assert.equal(g.shouldPoll(true,true,1500),true);
 assert.equal(g.begin(true,1500,true),false);assert.equal(g.begin(false,500,true),true);g.finish('verified',501);
 assert.equal(g.begin(true,502),true);g.finish('verified',503);assert.equal(g.shouldPoll(true,true,504),true);
});

test('capped battle retry retains jitter and never enables a mutation without verification',()=>{
 const early=new BattleSyncGate(()=>0),late=new BattleSyncGate(()=>1);
 for(const g of [early,late])for(let i=0;i<5;i++){assert.ok(g.begin(false,0,true));g.finish('uncertain',0);}
 assert.equal(early.shouldPoll(true,true,12799),false);assert.equal(early.shouldPoll(true,true,12800),true);
 assert.equal(late.shouldPoll(true,true,15999),false);assert.equal(late.shouldPoll(true,true,16000),true);
 for(const g of [early,late])assert.equal(g.begin(true,30000,true),false);
});
