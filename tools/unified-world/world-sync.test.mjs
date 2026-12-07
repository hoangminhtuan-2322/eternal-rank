import test from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {packWorldSnapshot,unpackWorldSnapshot} from '../../packages/game-core/src/world-wire.ts';
import {WorldEngine,parseWorldInput,maskFromDirections,INPUT_TTL,WORLD_CAP} from '../../packages/game-core/src/world-sync.ts';
import {WORLD,canStand} from '../../packages/game-core/src/exploration.ts';
import {WorldBuffer} from '../../apps/client/src/world-connection.ts';
const person=i=>{const h=createHash('sha256').update('world-fixture-'+i).digest('hex');return {owner:'owner'+i,id:h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20,32),name:'Adventurer '+h.slice(32,44),kind:'berserker'};};
const join=(e,i,t=0,client='client'+i,lease='lease'+i)=>e.join(person(i),'session'+i,client,lease,t);
const input=(e,i,seq,mask,t,run=false)=>e.exchange('lease'+i,'session'+i,{seq,mask,run},t);
const step=(e,from,to)=>{for(let t=from+50;t<=to;t+=50)e.advance(t);};
test('strict input rejects client position, speed and malformed sequence',()=>{
 assert.deepEqual(parseWorldInput({seq:1,mask:9,run:true}),{seq:1,mask:9,run:true});
 for(const v of [{seq:1,mask:1,run:false,x:300},{seq:0,mask:1,run:false},{seq:NaN,mask:1,run:false},{seq:1,mask:16,run:false},{seq:1,mask:1.5,run:false},{seq:1,mask:1,run:1},null,[]])assert.equal(parseWorldInput(v),undefined);
 assert.equal(maskFromDirections(new Set(['up','right'])),9);
});
test('movement uses clock, not request count; diagonals are speed limited',()=>{
 const e=new WorldEngine();join(e,1);input(e,1,1,9,0,true);
 for(let i=2;i<=60;i++)assert.equal(input(e,1,i,9,0,true).value.self.x,WORLD.spawn.x);
 step(e,0,500);
 const s=input(e,1,61,9,500,true).value.self;
 assert.ok(s.x>WORLD.spawn.x&&s.y<WORLD.spawn.y);
 assert.ok(Math.hypot(s.x-WORLD.spawn.x,s.y-WORLD.spawn.y)<=WORLD.runSpeed*.5);
 assert.ok(Math.hypot(s.vx,s.vy)<=WORLD.runSpeed+1e-9);
});
test('collision and world bounds are enforced by server',()=>{
 const e=new WorldEngine();join(e,1);
 let s;
 for(let i=1;i<=600;i++){const t=i*50;s=input(e,1,i,1,t,true).value.self;assert.ok(canStand(s));}
 assert.ok(s.y>=308-0.01&&s.y<=309);
});
test('stale inputs and wrong-session lease cannot move or refresh actor',()=>{
 const e=new WorldEngine();join(e,1);assert.ok(input(e,1,1,8,0).ok);
 assert.equal(input(e,1,1,1,0).error,'STALE_INPUT');
 assert.equal(input(e,1,100,1,0).error,'STALE_INPUT');
 assert.equal(e.exchange('lease1','session2',{seq:2,mask:1,run:true},0).error,'WORLD_EXPIRED');
 assert.equal(e.leave('lease1','session2',0),false);
 step(e,0,INPUT_TTL+100);
 const p=input(e,1,2,0,INPUT_TTL+100).value.self;
 step(e,INPUT_TTL+100,1500);
 const q=input(e,1,3,0,1500).value.self;
 assert.deepEqual([q.x,q.y,q.vx,q.vy],[p.x,p.y,0,0]);
});
test('same client join is idempotent; other session/tab cannot take over',()=>{
 const e=new WorldEngine();join(e,1);input(e,1,1,8,0);
 const old=join(e,1,0,'client1','newlease');assert.equal(old.value.lease,'lease1');assert.equal(old.value.snapshot.ack,1);
 assert.equal(join(e,1,0,'other','otherlease').error,'WORLD_IN_USE');
 assert.equal(e.join(person(1),'other-session','client1','newlease',0).error,'WORLD_IN_USE');
});
test('disconnect removes presence, reconnect retains bounded position, old lease invalid',()=>{
 const e=new WorldEngine();join(e,1);join(e,2);input(e,1,1,8,0);step(e,0,700);
 const last=input(e,1,2,0,700).value.self;
 step(e,700,5800);const b=join(e,2,5800,'client2','lease2b');
 assert.equal(b.value.snapshot.online,1);
 const resumed=join(e,1,5800,'new-client','lease1b');
 assert.deepEqual([resumed.value.snapshot.self.x,resumed.value.snapshot.self.y],[last.x,last.y]);
 assert.equal(e.exchange('lease1','session1',{seq:3,mask:8,run:false},5800).error,'WORLD_EXPIRED');
 assert.equal(e.leave('lease1b','session1',5800),true);
 assert.equal(e.binding('lease1b','session1',5800),undefined);
 step(e,5800,36000);assert.equal(e.size,0);
});
test('50 players maximum, visibility, cleanup and no identity secrets in snapshots',()=>{
 const e=new WorldEngine();
 for(let i=0;i<WORLD_CAP;i++)assert.equal(join(e,i).ok,true);
 assert.equal(join(e,50).error,'WORLD_FULL');
 const s=input(e,0,1,0,0).value;assert.equal(s.online,50);assert.equal(s.peers.length,49);
 assert.equal(new Set(s.peers.map(p=>p.id)).size,49);
 assert.ok(!JSON.stringify(s).includes('session')&&!JSON.stringify(s).includes('lease')&&!JSON.stringify(s).includes('owner'));
 e.revoke('lease1','session1',0);assert.equal(e.size,49);assert.equal(join(e,50).ok,true);
 e.clear();assert.equal(e.size,0);
});
test('server stalls do not cause catch-up teleport',()=>{
 const e=new WorldEngine();join(e,1);input(e,1,1,8,0,true);e.advance(5000);
 const b=join(e,1,5000,'client1','lease1b').value.snapshot.self;
 assert.deepEqual([b.x,b.y],[WORLD.spawn.x,WORLD.spawn.y]);
});
test('snapshot buffer interpolates without extrapolation and hides stale peers',()=>{
 const e=new WorldEngine();join(e,1);join(e,2);const b=new WorldBuffer();
 const start=input(e,1,1,8,0).value;b.push(start,0,true);step(e,0,200);
 const next=input(e,1,2,8,200).value;b.push(next,200);
 const mid=b.sample(300).self;assert.ok(mid.x>start.self.x&&mid.x<next.self.x);
 assert.equal(b.sample(500).self.x,next.self.x);
 assert.equal(b.sample(1500).peers.length,0);
 assert.throws(()=>b.push(start,1600));b.clear();assert.equal(b.sample(1700),undefined);
});
test('50-player 10-minute deterministic simulation, collisions and traffic bounded',()=>{
 const e=new WorldEngine();for(let i=0;i<50;i++)join(e,i);
 const begin=performance.now();let bytes=0,wireBytes=0,gzipBytes=0,gzipSamples=0,packets=0;
 for(let t=50;t<=600000;t+=50){
  e.advance(t);
  if(t%200===0){for(let i=0;i<50;i++){
   const mask=[1,2,4,8,9,6,0][(Math.floor(t/2000)+i)%7];
   const r=input(e,i,t/200,mask,t,i%3===0);assert.ok(r.ok);
   assert.ok(canStand(r.value.self));assert.ok(r.value.peers.length<=49);
   bytes+=Buffer.byteLength(JSON.stringify(r.value));
   const wire=packWorldSnapshot(r.value),encoded=JSON.stringify(wire);wireBytes+=Buffer.byteLength(encoded);
   if(packets%101===0){const decoded=unpackWorldSnapshot(wire);assert.ok(decoded);assert.equal(decoded.peers.length,r.value.peers.length);assert.ok(Math.abs(decoded.self.x-r.value.self.x)<=.00501);assert.ok(Math.abs(decoded.self.y-r.value.self.y)<=.00501);gzipBytes+=gzipSync(encoded,{level:1}).length;gzipSamples++;}
   packets++;
  }}
 }
 assert.equal(e.size,50);assert.equal(packets,150000);
 console.log('UGW_SIM '+JSON.stringify({players:50,simulatedSeconds:600,packets,bytes,wireBytes,gzipBytes,gzipSamples,estimatedGzipBytes:Math.round(gzipBytes/gzipSamples*packets),elapsedMs:performance.now()-begin}));
});

test('wire rejects duplicate ids, invalid positions, overflow and malformed peers',()=>{
 const e=new WorldEngine();join(e,1);join(e,2);const wire=packWorldSnapshot(input(e,1,1,0,0).value);
 assert.ok(unpackWorldSnapshot(wire));
 for(const mutate of [w=>w[4].push(w[3]),w=>w[3][3]=-1,w=>w[2]=51,w=>w[4][0][2]=3,w=>w[4][0][5]=null,w=>w[4]=Array(50).fill(w[3])]){const bad=structuredClone(wire);mutate(bad);assert.equal(unpackWorldSnapshot(bad),undefined);}
});

test('snapshot arriving early continues from rendered position without jump',()=>{
 const e=new WorldEngine();join(e,1);const b=new WorldBuffer();
 b.push(input(e,1,1,8,0).value,0,true);step(e,0,200);
 b.push(input(e,1,2,8,200).value,200);
 const before=b.sample(250).self;step(e,200,300);
 b.push(input(e,1,3,8,300).value,250);
 assert.equal(b.sample(250).self.x,before.x);
});
