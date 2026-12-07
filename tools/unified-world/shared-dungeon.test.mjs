import test from 'node:test';
import assert from 'node:assert/strict';
import {WorldEngine} from '../../packages/game-core/src/world-sync.ts';
import {OpenWorldCombat} from '../../packages/game-core/src/open-world-combat.ts';
import {dungeonSpawns,validDungeon,ROOM_DELAY} from '../../packages/game-core/src/shared-dungeon.ts';
import {baseWorldLoadout} from '../../packages/game-core/src/world-loadout.ts';
import {validCombat,encodeCombat,decodeCombat} from '../../packages/game-core/src/combat-delta.ts';
import {trialQuest,parseInteraction} from '../../packages/game-core/src/world-interaction.ts';
const loadout={...baseWorldLoadout('ranger'),attack:200,hp:300};
const identity=id=>({id,owner:id,name:id,kind:'ranger',loadout});
const req=(verb,landmark='gate')=>({verb,landmark});
function session(){
 const e=new WorldEngine(0,'epoch',true),actors=new Map();let now=0;
 function join(id,lease='l'+id,session='s'+id){const r=e.join(identity(id),session,'c'+id,lease,now);assert.ok(r.ok);const a={id,lease,session,seq:r.value.snapshot.ack,snapshot:r.value.snapshot};actors.set(id,a);return a;}
 function step(masks={},actions={}){for(const a of actors.values()){const r=e.exchange(a.lease,a.session,{seq:++a.seq,mask:masks[a.id]??0,run:false},now,actions[a.id]);assert.ok(r.ok);a.snapshot=r.value;}now+=50;e.advance(now);}
 function view(a){return e.combatView(a.lease,a.session,now);}
 function interact(a,verb,landmark='gate',fresh){return e.interact(a.lease,a.session,a.id,req(verb,landmark),now,fresh);}
 function walk(a,x,y){for(let i=0;i<240;i++){const p=a.snapshot.self,dx=x-p.x,dy=y-p.y;if(Math.hypot(dx,dy)<15){step();return;}step({[a.id]:Math.abs(dx)>Math.abs(dy)?dx>0?8:4:dy>0?2:1});}assert.fail('walk did not arrive');}
 return {e,actors,join,step,view,interact,walk,now:()=>now};
}
test('portal verbs are restricted to gate and merchant; room state rejects invalid bounds',()=>{
 assert.deepEqual(parseInteraction(req('enter-dungeon')),req('enter-dungeon'));assert.equal(parseInteraction(req('enter-dungeon','warden')),undefined);assert.equal(parseInteraction(req('refresh-loadout','gate')),undefined);assert.deepEqual(parseInteraction(req('refresh-loadout','merchant')),req('refresh-loadout','merchant'));
 for(const room of [1,2,3])assert.ok(dungeonSpawns(room).length>0);
 for(const d of [{room:4,status:'fighting',remainingMs:0},{room:2,status:'cleared',remainingMs:0},{room:3,status:'intermission',remainingMs:1},{room:1,status:'intermission',remainingMs:ROOM_DELAY+1}])assert.equal(validDungeon(d),false);
});
test('two players join same dungeon, surface cannot see or attack them, region rejoin and exit preserve identity',()=>{
 const s=session(),a=s.join('a'),b=s.join('b'),c=s.join('c');assert.equal(s.interact(a,'enter-dungeon').error,'OUT_OF_RANGE');s.walk(a,800,850);s.walk(b,830,850);
 assert.equal(s.e.interact(a.lease,b.session,a.id,req('enter-dungeon'),s.now()).error,'WORLD_EXPIRED');
 assert.equal(s.interact(a,'enter-dungeon').value.region,'dungeon');s.step();assert.equal(s.view(a).dungeon.room,1);assert.equal(a.snapshot.peers.length,0);assert.equal(s.view(c).dungeon,undefined);assert.equal(s.interact(a,'open','warden').error,'WRONG_REGION');
 assert.equal(s.interact(b,'enter-dungeon').value.region,'dungeon');s.step();assert.equal(a.snapshot.peers.length,1);assert.equal(s.view(a).epoch,s.view(b).epoch);assert.equal(s.interact(a,'enter-dungeon').error,'WRONG_REGION');
 s.step({}, {c:{kind:'attack',target:'d1-slime'}});assert.equal(s.view(c).result,'TARGET_UNAVAILABLE');assert.equal(s.view(a).mobs.find(m=>m.id==='d1-slime').hp,65);
 const previous=s.view(a).epoch;assert.ok(s.e.leave(a.lease,a.session,s.now()));s.actors.delete(a.id);const a2=s.join('a','new-la','new-sa');assert.equal(s.view(a2).epoch,previous);assert.equal(s.e.interact(a.lease,a.session,a.id,req('exit-dungeon'),s.now()).error,'WORLD_EXPIRED');assert.equal(s.interact(a2,'exit-dungeon').value.region,'surface');s.step();assert.equal(s.view(a2).dungeon,undefined);assert.equal(s.view(b).epoch,previous);assert.equal(s.interact(b,'exit-dungeon').value.region,'surface');assert.equal(s.interact(a2,'enter-dungeon').value.region,'dungeon');assert.notEqual(s.view(a2).epoch,previous);
});
test('shared rooms advance only after all kills, no drops or ore, boss clears once',()=>{
 const c=new OpenWorldCombat('dungeon-1',false,true),ids=new Set(['a','b']),a={id:'a',kind:'ranger',x:800,y:980,loadout},b={...a,id:'b',x:820};let t=0;
 for(const room of [1,2,3]){
  assert.equal(c.dungeonView(t).room,room);const mobs=c.view(a,t).mobs;assert.equal(mobs.length,room===3?1:2);
  for(const [i,m] of mobs.entries()){const p=i%2?b:a;assert.equal(c.act(p,{kind:'attack',target:m.id},t,ids),'KILLED');t+=550;if(i<mobs.length-1)assert.equal(c.dungeonView(t).status,'fighting');}
  assert.equal(c.view(a,t).ore,0);assert.equal(c.view(b,t).drops.length,0);assert.equal(c.dungeonView(t).status,room===3?'cleared':'intermission');
  if(room<3){const advance=t+ROOM_DELAY-550;c.tick([a,b],advance-1,50,()=>{});assert.equal(c.dungeonView(advance-1).room,room);c.tick([a,b],advance,50,()=>{});t=advance;}
 }
 c.tick([a,b],t+30000,50,()=>{});assert.equal(c.dungeonView(t+30000).status,'cleared');assert.equal(c.act(a,{kind:'attack',target:'d3-moss'},t+30000,ids),'TARGET_UNAVAILABLE');
});
test('dungeon codec rejects surface mobs, forged ore and wrong room; epoch switch forces full',()=>{
 const p={id:'a',kind:'ranger',x:800,y:970,loadout},surface=new OpenWorldCombat('surface',true),dungeon=new OpenWorldCombat('surface-d1',false,true);const q=trialQuest(undefined,0),a={...surface.view(p,0),fieldQuest:q},b={...dungeon.view(p,0),fieldQuest:q};assert.ok(validCombat(a));assert.ok(validCombat(b));assert.equal(validCombat({...b,ore:1}),false);assert.equal(validCombat({...b,mobs:[a.mobs[0]]}),false);assert.equal(validCombat({...b,dungeon:{...b.dungeon,room:2}}),false);assert.deepEqual(encodeCombat(b,a,1,1,2),b);const next={...b,mana:b.mana-1};const packet=encodeCombat(next,b,2,2,3);assert.deepEqual(decodeCombat(packet,b,2,3),next);
});
test('merchant refresh uses fresh identity, preserves HP, mana and cooldown',()=>{
 const s=session(),a=s.join('a');assert.equal(s.interact(a,'refresh-loadout','merchant',identity('a')).error,'OUT_OF_RANGE');s.walk(a,690,650);const prior=s.view(a),fresh={...identity('a'),loadout:{...loadout,weapon:'crossbow',hp:500,mana:100}};
 assert.equal(s.interact(a,'refresh-loadout','merchant').error,'LOADOUT_UNAVAILABLE');assert.equal(s.interact(a,'refresh-loadout','merchant',identity('b')).error,'LOADOUT_UNAVAILABLE');assert.ok(s.interact(a,'refresh-loadout','merchant',fresh).ok);const after=s.view(a);assert.equal(after.weapon,'crossbow');assert.equal(after.maxHp,600);assert.equal(after.hp,prior.hp);assert.equal(after.mana,prior.mana);assert.equal(after.ore,prior.ore);
 const c=new OpenWorldCombat('e'),p={id:'a',kind:'ranger',x:670,y:980,loadout:{...loadout,attack:0}};assert.equal(c.act(p,{kind:'skill',target:'mob-1'},0,new Set(['a'])),'HIT');const before=c.view(p,100);c.refreshLoadout(p,fresh.loadout);const v=c.view(p,100);assert.equal(v.attackMs,before.attackMs);assert.equal(v.skillMs,before.skillMs);assert.equal(v.mana,before.mana);assert.equal(v.hp,before.hp);
});
