import test from 'node:test';
import assert from 'node:assert/strict';
import {canStand,WORLD} from '../../packages/game-core/src/exploration.ts';
import {arrivalSpawn,interactionError,landmarks,parseInteraction,transitionTrial,trialQuest,validTrialQuest,worldZone} from '../../packages/game-core/src/world-interaction.ts';
import {WorldEngine} from '../../packages/game-core/src/world-sync.ts';
import {OpenWorldCombat} from '../../packages/game-core/src/open-world-combat.ts';
import {encodeCombat,decodeCombat,validCombat} from '../../packages/game-core/src/combat-delta.ts';
import {baseWorldLoadout} from '../../packages/game-core/src/world-loadout.ts';
const identity=(id)=>({id,owner:id,name:id,kind:'ranger',loadout:{...baseWorldLoadout('ranger'),hp:300,attack:200}});
const req=(landmark='warden',verb='open')=>({landmark,verb});
const findBoss=(c,p,t)=>c.view(p,t).mobs.find(m=>m.id==='boss-moss');
const fighter=(id,x,y,attack=0)=>({id,x,y,kind:'ranger',loadout:{...baseWorldLoadout('ranger'),attack}});
function driver(engine,id='a',lease='l',session='s'){
 let now=0,seq=0,snapshot=engine.join(identity(id),session,'c',lease,now).value.snapshot;
 function step(mask=0,action){const r=engine.exchange(lease,session,{seq:++seq,mask,run:false},now,action);assert.ok(r.ok);snapshot=r.value;now+=50;engine.advance(now);return snapshot;}
 function walk(mask,condition){for(let i=0;i<240;i++){if(condition(snapshot.self))break;step(mask);}assert.ok(condition(snapshot.self),'walk did not reach objective');step(0);}
 return {step,walk,view:()=>engine.combatView(lease,session,now),interact:(landmark,verb)=>engine.interact(lease,session,id,req(landmark,verb),now),now:()=>now,pos:()=>snapshot.self};
}
test('NPC input is strict: forged coordinates, rewards and invalid verbs rejected',()=>{
 assert.deepEqual(parseInteraction(req()),req());
 for(const v of [null,[],{landmark:'warden',verb:{toString:null}},{landmark:'warden',verb:'open',x:800},{landmark:'merchant',verb:'accept'},{landmark:'unknown',verb:'open'},{landmark:'warden',verb:'claim'},{landmark:'warden',verb:'turn-in',ore:1}])assert.equal(parseInteraction(v),undefined);
});
test('all four NPC positions legal, 76px boundary, safe/dead and zone validation',()=>{
 for(const l of landmarks){assert.ok(canStand(l));assert.equal(interactionError(l,true,l.id),undefined);assert.equal(interactionError(l,false,l.id),'DEFEATED');}
 assert.equal(interactionError({x:800,y:581},true,'warden'),undefined);assert.equal(interactionError({x:800,y:582},true,'warden'),'OUT_OF_RANGE');assert.equal(interactionError({x:NaN,y:505},true,'warden'),'OUT_OF_RANGE');assert.equal(interactionError(WORLD.spawn,true,'unknown'),'UNKNOWN_LANDMARK');assert.equal(worldZone({x:800,y:899}), 'sanctuary');assert.equal(worldZone({x:800,y:900}),'wilds');
});
test('trial transitions reject old ore, duplicate acceptance and duplicate turn-in',()=>{
 let r=transitionTrial(undefined,7,'accept');assert.deepEqual(trialQuest(r.state,7),{state:'active',amount:0,target:1});assert.equal(transitionTrial(r.state,7,'turn-in').error,'QUEST_NOT_READY');assert.equal(transitionTrial(r.state,7,'accept').error,'QUEST_ALREADY_STARTED');assert.equal(trialQuest(r.state,8).state,'ready');r=transitionTrial(r.state,8,'turn-in');assert.equal(trialQuest(r.state,8).state,'completed');assert.equal(transitionTrial(r.state,9,'turn-in').error,'QUEST_NOT_READY');assert.equal(validTrialQuest({state:'ready',amount:0,target:1}),false);
});
test('50 legal arrival slots maintain separation; reconnect does not reposition',()=>{
 const points=[];for(let i=0;i<50;i++){const p=arrivalSpawn(points);assert.ok(canStand(p)&&p.y<900);assert.ok(points.every(o=>Math.hypot(p.x-o.x,p.y-o.y)>=28));points.push(p);}
 const e=new WorldEngine(0,'epoch',true);for(let i=0;i<50;i++){const r=e.join(identity('p'+i),'s'+i,'c'+i,'l'+i,0);assert.ok(r.ok);const {x,y}=r.value.snapshot.self;assert.deepEqual({x,y},points[i]);}assert.equal(e.join(identity('overflow'),'s','c','l',0).error,'WORLD_FULL');assert.ok(e.leave('l1','s1',0));const r=e.join(identity('p1'),'s-new','c-new','l-new',0);assert.ok(r.ok);const {x,y}=r.value.snapshot.self;assert.deepEqual({x,y},points[1]);
});
test('world engine enforces lease, owner, proximity, feature switch and retained quest',()=>{
 const e=new WorldEngine(0,'epoch',true),a=driver(e);
 assert.equal(a.interact('warden','accept').error,'OUT_OF_RANGE');assert.equal(e.interact('l','wrong','a',req(),0).error,'WORLD_EXPIRED');assert.equal(e.interact('l','s','b',req(),0).error,'WORLD_EXPIRED');
 a.walk(1,p=>p.y<565);assert.equal(a.interact('warden','accept').value.quest.state,'active');assert.equal(a.view().fieldQuest.state,'active');assert.equal(a.interact('warden','turn-in').error,'QUEST_NOT_READY');
 const t=a.now(),prior=e.join(identity('a'),'s','c','l',t).value.snapshot.self;assert.ok(e.leave('l','s',t));assert.equal(e.interact('l','s','a',req(),t).error,'WORLD_EXPIRED');const joined=e.join(identity('a'),'s2','c2','l2',t);assert.ok(joined.ok);assert.equal(joined.value.snapshot.self.y,prior.y);assert.equal(e.combatView('l2','s2',t).fieldQuest.state,'active');
 const off=new WorldEngine(0,'epoch');off.join(identity('a'),'s','c','l',0);assert.equal(off.interact('l','s','a',req(),0).error,'INVALID_INTERACTION');assert.equal(off.combatView('l','s',0).fieldQuest,undefined);assert.ok(off.combatView('l','s',0).mobs.every(m=>!m.boss));
});
test('end-to-end simulated authoritative walking, new pickup, quest turn-in and no repeat',()=>{
 const e=new WorldEngine(0,'epoch',true),a=driver(e);a.walk(1,p=>p.y<565);assert.equal(a.interact('warden','accept').value.quest.state,'active');a.walk(2,p=>p.y>935);
 const m=a.view().mobs.filter(m=>m.hp>0&&!m.boss).sort((m,n)=>Math.hypot(m.x-a.pos().x,m.y-a.pos().y)-Math.hypot(n.x-a.pos().x,n.y-a.pos().y))[0];
 a.step(0,{kind:'attack',target:m.id});assert.equal(a.view().result,'KILLED');const d=a.view().drops[0];assert.ok(d);for(let i=0;i<180;i++){const p=a.pos();if(Math.hypot(d.x-p.x,d.y-p.y)<42)break;const dx=d.x-p.x,dy=d.y-p.y;a.step(Math.abs(dx)>Math.abs(dy)?dx>0?8:4:dy>0?2:1);}
 a.step(0,{kind:'pickup',target:d.id});assert.equal(a.view().ore,1);assert.equal(a.view().fieldQuest.state,'ready');a.step(0,{kind:'pickup',target:d.id});assert.equal(a.view().ore,1);assert.equal(a.interact('warden','turn-in').error,'OUT_OF_RANGE');
 a.walk(a.pos().x>800?4:8,p=>Math.abs(p.x-800)<16);a.walk(1,p=>p.y<565);assert.equal(a.interact('warden','turn-in').value.quest.state,'completed');assert.equal(a.interact('warden','turn-in').error,'QUEST_NOT_READY');assert.equal(a.view().ore,1);
});
test('Moss King telegraph locks radius across phase change and only hits those inside',()=>{
 const c=new OpenWorldCombat('epoch',true),a=fighter('a',350,1040,60),b=fighter('b',315,1040);c.tick([a,b],0,50,()=>{});assert.equal(findBoss(c,a,0).hazard.radius,68);assert.equal(findBoss(c,a,0).hazard.remainingMs,1900);assert.equal(c.act(a,{kind:'attack',target:'boss-moss'},100,new Set(['a','b'])),'HIT');assert.equal(findBoss(c,a,100).phase,2);assert.equal(findBoss(c,a,100).hazard.radius,68);
 const dodge={...a,x:405};c.tick([dodge,b],1899,50,()=>{});assert.equal(c.view(dodge,1899).hp,100);assert.equal(c.view(b,1899).hp,100);c.tick([dodge,b],1900,50,()=>{});assert.equal(c.view(dodge,1900).hp,100);assert.equal(c.view(b,1900).hp,88);assert.equal(findBoss(c,b,1900).hazard,undefined);assert.ok(c.view(b,1900).events.some(e=>e.kind==='hit'&&e.actor==='boss-moss'&&e.target==='b'));
});
test('boss shared HP, three phases, one trial drop, no duplicate pickup and respawn delay',()=>{
 const c=new OpenWorldCombat('epoch',true),a=fighter('a',350,1040,70),b=fighter('b',320,1040,60),ids=new Set(['a','b']);assert.equal(c.act(a,{kind:'attack',target:'boss-moss'},0,ids),'HIT');assert.equal(findBoss(c,b,0).phase,2);assert.equal(c.act(b,{kind:'attack',target:'boss-moss'},100,ids),'HIT');assert.equal(findBoss(c,a,100).phase,3);assert.equal(c.act(a,{kind:'attack',target:'boss-moss'},550,ids),'KILLED');assert.equal(findBoss(c,b,550).hp,0);assert.equal(c.view(b,550).drops.length,0);const d=c.view(a,550).drops[0];assert.ok(d);assert.equal(c.act(b,{kind:'pickup',target:d.id},550,ids),'DROP_UNAVAILABLE');assert.equal(c.act(a,{kind:'pickup',target:d.id},550,ids),'PICKED_UP');assert.equal(c.act(a,{kind:'pickup',target:d.id},551,ids),'DROP_UNAVAILABLE');c.tick([],20549,50,()=>{});assert.equal(findBoss(c,a,20549).hp,0);c.tick([],20550,50,()=>{});assert.equal(findBoss(c,a,20550).hp,180);
});
test('quest and boss codec accepts valid snapshots and rejects forged state and baseline',()=>{
 const c=new OpenWorldCombat('epoch',true),a=fighter('a',350,1040);c.tick([a],0,50,()=>{});const prior={...c.view(a,0),fieldQuest:trialQuest(undefined,0)},next={...c.view(a,200),fieldQuest:{state:'active',amount:0,target:1}};assert.ok(validCombat(prior));assert.ok(validCombat(next));const packet=encodeCombat(next,prior,1,1,2);assert.deepEqual(decodeCombat(packet,prior,1,2),next);assert.equal(decodeCombat(packet,prior,0,2),undefined);const m=prior.mobs.find(m=>m.boss);for(const bad of [{...m,boss:0},{...m,boss:undefined},{...m,phase:3},{...m,hazard:{...m.hazard,radius:10000}},{...m,hazard:{...m.hazard,remainingMs:-1}}])assert.equal(validCombat({...prior,mobs:prior.mobs.map(o=>o.id===m.id?bad:o)}),false);assert.equal(validCombat({...prior,fieldQuest:{state:'completed',amount:0,target:1}}),false);
});
test('50 actors with quest/boss enabled: bounded 30s delta workload',()=>{
 const e=new WorldEngine(0,'epoch',true),cache=new Map();let full=0,wire=0,packets=0,bossPackets=0,keyframes=0;const start=performance.now();
 for(let i=0;i<50;i++)assert.ok(e.join(identity('a'+i),'s'+i,'c'+i,'l'+i,0).ok);
 for(let t=50;t<=30000;t+=50){e.advance(t);if(t%200)continue;for(let i=0;i<50;i++){
  const prior=e.combatBaseline('l'+i,'s'+i,t),seq=t/200;const result=e.exchange('l'+i,'s'+i,{seq,mask:t<1500?2:t<3000?4:0,run:false},t);assert.ok(result.ok);
  const next=e.combatBaseline('l'+i,'s'+i,t),packet=encodeCombat(next,prior,seq-1,seq-1,seq);const decoded=decodeCombat(JSON.parse(JSON.stringify(packet)),cache.get(i),seq-1,seq);assert.deepEqual(decoded,next);cache.set(i,decoded);assert.ok(next.mobs.length<=6&&next.events.length<=16&&next.drops.length<=40);assert.ok(next.mobs.every(canStand));if(next.mobs.some(m=>m.boss))bossPackets++;if(!('changes' in packet))keyframes++;
  full+=Buffer.byteLength(JSON.stringify(next));wire+=Buffer.byteLength(JSON.stringify(packet));packets++;
 }}assert.equal(packets,7500);assert.ok(bossPackets>0);assert.ok(wire<full);console.log('UGW04_SIM '+JSON.stringify({packets,bossPackets,keyframes,full,wire,elapsedMs:Math.round(performance.now()-start)}));
});
