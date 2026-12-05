import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tacticalGuide,recentCombat,questView,type TacticalSnapshot} from '../apps/client/src/gameplay-guide.ts';
const state:TacticalSnapshot={outcome:'active',now:1000,deadline:10000,player:{x:100,y:100},foe:{x:150,y:100},hp:100,maxHp:100,mana:20,nextActionAt:1000,skillReadyAt:1000,dodgeReadyAt:1000};
const circle=(_pattern:string,x:number,y:number,cx:number,cy:number,r:number)=>Math.hypot(x-cx,y-cy)<=r;
const guide=(s=state,elapsed=0,busy=false,blocked=false)=>tacticalGuide(s,elapsed,78,8,busy,blocked,circle);
test('finished and stale snapshots take precedence over combat advice',()=>{
 assert.equal(guide({...state,outcome:'victory'},9000).tactic,'finished');
 assert.equal(guide(state,2001).tactic,'sync');assert.equal(guide(state,NaN).tactic,'sync');
 assert.equal(guide(state,2001).dodge,false);assert.equal(guide({...state,deadline:1001},2).dodge,false);
 assert.equal(guide({...state,deadline:1001},2).tactic,'sync');
});
test('hazards override attacking even when dodge is cooling down',()=>{
 const s:TacticalSnapshot={...state,dodgeReadyAt:3000,dungeon:{hazard:{x:100,y:100,r:40,pattern:'circle',at:2500}}};
 assert.equal(guide(s).tactic,'evade');assert.equal(guide(s).dodge,false);
 assert.equal(guide({...s,player:{x:200,y:100}}).tactic,'watch');
});
test('weapon reach, obstruction, recovery and mana produce distinct hints without mutating input',()=>{
 const frozen=Object.freeze({...state,player:Object.freeze({...state.player})});
 assert.equal(guide(frozen).tactic,'skill');assert.equal(guide(state,0,false,true).tactic,'approach');
 assert.equal(guide({...state,foe:{x:300,y:100}}).tactic,'approach');
 assert.equal(guide(state,0,true).tactic,'recover');assert.equal(guide({...state,mana:0}).tactic,'mana');
 assert.equal(guide({...state,skillReadyAt:3000}).tactic,'attack');
 assert.equal(guide({...state,hp:25}).lowHp,true);assert.equal(frozen.player.x,100);
});
test('recent summary is bounded, de-duplicates events and ignores invalid damage',()=>{
 const events=[{id:1,kind:'hit',amount:12},{id:1,kind:'hit',amount:12},{id:2,kind:'enemy_hit',amount:5},{id:3,kind:'hit',amount:-1},{id:4,kind:'dodge'},{id:5,kind:'guard'},{id:6,kind:'miss'}];
 assert.deepEqual(recentCombat(events),{dealt:12,taken:5,dodges:1,guards:1,misses:1,count:6});
 assert.equal(recentCombat(Array.from({length:100},(_,id)=>({id,kind:'hit',amount:1}))).dealt,24);
});
test('quest filters preserve original rows and server statuses',()=>{
 const rows=[{id:'a',status:'ready'},{id:'b',status:'locked'},{id:'c',status:'progress'},{id:'d',status:'claimed'}] as const;
 assert.equal(questView(rows,'all').rows.length,4);assert.equal(questView(rows,'ready').ready,1);
 assert.deepEqual(questView(rows,'ready').rows,[rows[0]]);assert.deepEqual(questView(rows,'progress').rows,[rows[2]]);
 assert.equal(rows.length,4);assert.equal(questView([], 'ready').ready,0);
});
