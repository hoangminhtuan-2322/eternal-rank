import test from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {OpenWorldCombat,parseOpenAction} from '../../packages/game-core/src/open-world-combat.ts';
import {WorldEngine} from '../../packages/game-core/src/world-sync.ts';
import {WORLD,canStand} from '../../packages/game-core/src/exploration.ts';
import {encodeWorldPacket} from '../../packages/game-core/src/world-delta.ts';
const fighter=(id,x=510,y=935,kind='berserker')=>({id,x,y,kind});
const hit=(c,p,kind,target,now,ids=new Set([p.id]))=>c.act(p,{kind,target},now,ids);
const mob=(c,p,i=0,now=0)=>c.view(p,now).mobs.find(m=>m.id==='mob-'+i);
const kill=(c,p,now=0)=>{assert.equal(hit(c,p,'skill','mob-0',now),'HIT');assert.equal(hit(c,p,'attack','mob-0',now+550),'HIT');assert.equal(hit(c,p,'attack','mob-0',now+1100),'KILLED');return c.view(p,now+1100).drops[0];};
test('strict action schema rejects injected damage, positions and invalid target',()=>{
 assert.deepEqual(parseOpenAction({kind:'skill',target:'mob-0'}),{kind:'skill',target:'mob-0'});
 for(const v of [null,[],{kind:'skill',target:'mob-0',damage:999999},{kind:'attack',target:{id:'mob-0'}},{kind:'pickup',target:'../x'},{kind:'attack',target:'a'.repeat(65)},{kind:['attack'],target:'mob-0'},{kind:'heal',target:'mob-0'}])assert.equal(parseOpenAction(v),undefined);
});
test('all five authoritative mob spawn positions are legal and outside sanctuary',()=>{
 const c=new OpenWorldCombat('epoch');const view=c.view(fighter('a',800,650),0);assert.equal(view.mobs.length,5);
 for(const m of view.mobs){assert.ok(canStand(m));assert.ok(m.y>=900);assert.equal(m.hp,m.maxHp);}
});
test('safe zone, range and collision block invalid attacks without consuming mana',()=>{
 const c=new OpenWorldCombat('epoch'),a=fighter('a',510,899);assert.equal(hit(c,a,'skill','mob-0',0),'SAFE_ZONE');
 const far=fighter('a',800,980);assert.equal(hit(c,far,'skill','mob-0',0),'OUT_OF_RANGE');assert.equal(c.view(far,0).mana,35);assert.equal(mob(c,far).hp,65);
 const blocked=fighter('r',1430,960,'ranger');assert.ok(canStand(blocked));assert.equal(hit(c,blocked,'skill','mob-4',0),'OUT_OF_RANGE');assert.equal(mob(c,blocked,4).hp,125);assert.equal(c.view(blocked,0).mana,45);
});
test('server calculates damage and global/skill cooldown and mana',()=>{
 const c=new OpenWorldCombat('epoch'),a=fighter('a');assert.equal(hit(c,a,'skill','mob-0',0),'HIT');assert.equal(mob(c,a).hp,27);assert.equal(c.view(a,0).mana,23);
 assert.equal(hit(c,a,'attack','mob-0',549),'COOLDOWN');assert.equal(hit(c,a,'skill','mob-0',550),'COOLDOWN');assert.equal(hit(c,a,'attack','mob-0',550),'HIT');assert.equal(mob(c,a).hp,6);
 const b=fighter('b',1250,930);assert.equal(hit(c,b,'skill','mob-4',0),'HIT');assert.equal(hit(c,b,'skill','mob-4',3000),'HIT');assert.equal(hit(c,b,'skill','mob-4',6000),'NO_MANA');
});
test('two players share HP and one drop goes to highest contribution, cannot steal or duplicate',()=>{
 const c=new OpenWorldCombat('epoch'),a=fighter('a'),b=fighter('b',530,965),ids=new Set(['a','b']);
 assert.equal(hit(c,a,'skill','mob-0',0,ids),'HIT');assert.equal(mob(c,b).hp,27);
 assert.equal(hit(c,b,'attack','mob-0',0,ids),'HIT');assert.equal(mob(c,a).hp,6);
 assert.equal(hit(c,b,'attack','mob-0',550,ids),'KILLED');assert.equal(mob(c,a).hp,0);
 assert.equal(hit(c,a,'attack','mob-0',550,ids),'TARGET_UNAVAILABLE');const d=c.view(a,550).drops[0];assert.ok(d);assert.equal(c.view(b,550).drops.length,0);
 assert.equal(hit(c,b,'pickup',d.id,550,ids),'DROP_UNAVAILABLE');assert.equal(hit(c,a,'pickup',d.id,550,ids),'PICKED_UP');assert.equal(hit(c,a,'pickup',d.id,551,ids),'DROP_UNAVAILABLE');assert.equal(c.view(a,551).ore,1);assert.equal(c.view(b,551).ore,0);
});
test('drop proximity and expiry, distinct drop identity after respawn',()=>{
 const c=new OpenWorldCombat('epoch'),a=fighter('a'),d=kill(c,a);
 assert.equal(hit(c,fighter('a',800,980),'pickup',d.id,1200),'OUT_OF_RANGE');
 c.tick([],31100,50,()=>{});assert.equal(hit(c,a,'pickup',d.id,31100),'DROP_UNAVAILABLE');assert.equal(mob(c,a).hp,65);
 const next=kill(c,a,32000);assert.notEqual(next.id,d.id);assert.equal(hit(c,a,'pickup',next.id,33100),'PICKED_UP');assert.equal(c.view(a,33100).ore,1);
});
test('AI chases, warns before hit, resets windup on target switch',()=>{
 const c=new OpenWorldCombat('epoch'),a=fighter('a',510,960),b=fighter('b',530,965);
 c.tick([a],0,50,()=>{});assert.equal(mob(c,a).state,'windup');assert.equal(c.view(a,0).hp,130);
 c.tick([b],450,50,()=>{});assert.equal(c.view(b,450).hp,130);c.tick([b],899,50,()=>{});assert.equal(c.view(b,899).hp,130);c.tick([b],900,50,()=>{});assert.equal(c.view(b,900).hp,126);
 const d=new OpenWorldCombat('epoch');const p=fighter('c',510,905);d.tick([p],0,50,()=>{});assert.equal(mob(d,p).state,'chase');assert.ok(mob(d,p).y<965);assert.ok(canStand(mob(d,p)));
});
test('death blocks actions, respawn restores HP and prevents same-tick strike',()=>{
 const c=new OpenWorldCombat('epoch'),a=fighter('a',920,980,'elementalist');let now=0;
 for(;now<30000&&c.alive(a,now);now+=50)c.tick([a],now,50,()=>{});
 assert.equal(c.view(a,now).hp,0);assert.equal(hit(c,a,'attack','mob-2',now),'DEFEATED');const until=now+c.view(a,now).deadMs;
 let respawns=0;c.tick([a],until,50,()=>{respawns++;});assert.equal(respawns,1);assert.equal(c.view(a,until).hp,90);
});
test('world rejects wrong lease and duplicate input before action, no combat when disabled',()=>{
 const e=new WorldEngine(0,'epoch'),id={id:'a',owner:'a',name:'A',kind:'berserker'};e.join(id,'s','c','l',0);
 const cmd={seq:1,mask:0,run:false},action={kind:'attack',target:'mob-0'};
 assert.equal(e.exchange('l','wrong',cmd,0,action).error,'WORLD_EXPIRED');assert.equal(e.combatView('l','s',0).result,'');
 assert.equal(e.exchange('l','s',cmd,0,action).ok,true);assert.equal(e.combatView('l','s',0).result,'SAFE_ZONE');assert.equal(e.exchange('l','s',cmd,0,action).error,'STALE_INPUT');
 const off=new WorldEngine();off.join(id,'s','c','l',0);assert.equal(off.combatView('l','s',0),undefined);
});
test('reconnect retains trial state while lease is replaced, cleanup removes pouch and drops',()=>{
 const c=new OpenWorldCombat('epoch'),a=fighter('a'),d=kill(c,a);assert.equal(hit(c,a,'pickup',d.id,1100),'PICKED_UP');
 c.retain(new Set(['a']));assert.equal(c.view(a,1200).ore,1);assert.equal(c.view(a,1200).mana,23);
 c.retain(new Set());assert.equal(c.view(a,1200).ore,0);assert.equal(c.view(a,1200).mana,35);
});
test('50 actor 60s bounded snapshot workload with combat enabled',()=>{
 const e=new WorldEngine(0,'12345678-1234-1234-1234-123456789abc'),start=performance.now();let bytes=0,worldOnly=0,packets=0,gzipBytes=0,samples=0,combatPackets=0;
 for(let i=0;i<50;i++)assert.ok(e.join({owner:'owner'+i,id:'12345678-1234-1234-1234-'+String(i).padStart(12,'0'),name:'Player '+i,kind:['berserker','ranger','elementalist'][i%3]},'s'+i,'c'+i,'l'+i,0).ok);
 for(let t=50;t<=60000;t+=50){e.advance(t);if(t%200)continue;for(let i=0;i<50;i++){
  const base=e.baseline('l'+i,'s'+i,t),r=e.exchange('l'+i,'s'+i,{seq:t/200,mask:t<2000?2:0,run:false},t,{kind:'attack',target:'mob-'+i%5});assert.ok(r.ok);assert.ok(canStand(r.value.self));
  const combat=e.combatView('l'+i,'s'+i,t),world=encodeWorldPacket(r.value,base,base?.ack??0);assert.ok(combat);assert.ok(combat.mobs.length<=5&&combat.drops.length<=40&&combat.events.length<=16);assert.ok(combat.hp>=0&&combat.hp<=combat.maxHp);for(const m of combat.mobs)assert.ok(canStand(m)&&m.hp>=0);
  if(combat.events.some(ev=>ev.kind==='attack'||ev.kind==='hit'))combatPackets++;
  const data=JSON.stringify({world,combat});bytes+=Buffer.byteLength(data);worldOnly+=Buffer.byteLength(JSON.stringify(world));if(packets%101===0){gzipBytes+=gzipSync(data,{level:1}).length;samples++;}packets++;
 }}assert.equal(packets,15000);assert.equal(e.size,50);assert.ok(combatPackets>0);console.log('UGW03_LOAD '+JSON.stringify({packets,combatPackets,bytes,worldOnly,gzipSamples:samples,estimatedGzipBytes:Math.round(gzipBytes/samples*packets),elapsedMs:performance.now()-start}));
});
