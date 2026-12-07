import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {WorldEngine} from '../../packages/game-core/src/world-sync.ts';
import {packWorldSnapshot,unpackWorldSnapshot} from '../../packages/game-core/src/world-wire.ts';
import {encodeWorldPacket,decodeWorldPacket} from '../../packages/game-core/src/world-delta.ts';
import {LocalPrediction} from '../../apps/client/src/world-prediction.ts';
import {WORLD,canStand} from '../../packages/game-core/src/exploration.ts';
const identity=i=>{const h=createHash('sha256').update('ugw-delta-'+i).digest('hex');return {owner:'owner'+i,id:h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20,32),name:'Adventurer '+h.slice(32,44),kind:'berserker'};};
const join=(e,i,t=0)=>e.join(identity(i),'session'+i,'client'+i,'lease'+i,t);
const exchange=(e,i,seq,mask,t)=>e.exchange('lease'+i,'session'+i,{seq,mask,run:i%3===0},t).value;
const step=(e,from,to)=>{for(let t=from+50;t<=to;t+=50)e.advance(t);};
const player=(x=800,y=650,vx=0,vy=0)=>({id:'p',name:'Player',kind:'berserker',x,y,vx,vy});
test('delta exactly reconstructs quantized snapshot; baseline bound to lease',()=>{
 const e=new WorldEngine();join(e,0);join(e,1);
 const first=exchange(e,0,1,8,0);exchange(e,1,1,1,0);step(e,0,200);
 const baseline=e.baseline('lease0','session0',200);
 assert.equal(baseline,first);assert.equal(e.baseline('lease0','session1',200),undefined);
 const next=exchange(e,0,2,8,200),packet=encodeWorldPacket(next,baseline,1);
 assert.equal(packet.length,7);assert.deepEqual(decodeWorldPacket(packet,unpackWorldSnapshot(packWorldSnapshot(first))),unpackWorldSnapshot(packWorldSnapshot(next)));
});
test('lost response, periodic keyframe and membership changes recover with full snapshot',()=>{
 const e=new WorldEngine();join(e,0);join(e,1);
 const a=exchange(e,0,1,0,0),b=exchange(e,0,2,0,0),c=exchange(e,0,3,0,0);
 assert.equal(encodeWorldPacket(c,b,a.ack).length,5);
 assert.equal(encodeWorldPacket({...c,ack:25},c,3).length,5);
 e.leave('lease1','session1',0);const d=exchange(e,0,4,0,0);
 assert.equal(encodeWorldPacket(d,c,3).length,5);
 assert.deepEqual(decodeWorldPacket(encodeWorldPacket(d,c,3),undefined),unpackWorldSnapshot(packWorldSnapshot(d)));
});
test('wrong, malformed and duplicate delta changes rejected atomically',()=>{
 const e=new WorldEngine();join(e,0);join(e,1);
 const a=exchange(e,0,1,8,0);exchange(e,1,1,1,0);step(e,0,200);
 const b=exchange(e,0,2,8,200),packet=encodeWorldPacket(b,a,1);
 assert.equal(packet.length,7);assert.equal(decodeWorldPacket(packet,undefined),undefined);
 const baseline=unpackWorldSnapshot(packWorldSnapshot(a)),copy=structuredClone(baseline);
 for(const mutate of [p=>p[1]=0,p=>p[3]=1,p=>p[5][0]=-1,p=>p[6].push(p[6][0]),p=>p[6][0][0]=49,p=>p[6][0][1]=NaN]){
  const bad=structuredClone(packet);mutate(bad);assert.equal(decodeWorldPacket(bad,baseline),undefined);
 }
 assert.deepEqual(baseline,copy);
});
test('logout revokes only matching session, including baseline',()=>{
 const e=new WorldEngine();join(e,0);join(e,1);exchange(e,0,1,8,0);
 e.revokeSession('session0');assert.equal(e.binding('lease0','session0',0),undefined);
 assert.equal(e.baseline('lease0','session0',0),undefined);assert.ok(e.binding('lease1','session1',0));
});
test('prediction responds before next snapshot and stops at finite horizon',()=>{
 const p=new LocalPrediction();p.confirm(player(),0,true);
 const dirs=new Set(['right']);const first=p.sample(16,dirs,true,true);
 assert.ok(first.x>800);let last;
 for(let t=32;t<=500;t+=16)last=p.sample(t,dirs,true,true);
 assert.ok(last.x<=800+WORLD.runSpeed*.25+1);assert.deepEqual(p.sample(10000,dirs,true,true),last);
 assert.deepEqual(p.sample(10001,dirs,true,false),{x:800,y:650});
});
test('prediction rebase is continuous for small correction and snaps to large authoritative correction',()=>{
 const p=new LocalPrediction();p.confirm(player(),0,true);const dirs=new Set(['right']);
 for(let t=16;t<=160;t+=16)p.sample(t,dirs,false,true);
 const old=p.sample(160,dirs,false,true);p.confirm(player(810,650),160);
 assert.ok(Math.abs(p.sample(160,dirs,false,true).x-old.x)<.00001);
 p.confirm(player(1000,650),200);assert.deepEqual(p.sample(200,new Set(),false,true),{x:1000,y:650});
});
test('prediction cannot travel through obstacle, and reconnect discards offset',()=>{
 const p=new LocalPrediction();p.confirm(player(800,320,0,-190),0,true);
 for(let t=10;t<=250;t+=10){const q=p.sample(t,new Set(['up']),true,true);assert.ok(canStand(q));assert.ok(q.y>=308-.00001);}
 p.confirm(player(800,650),300,true);assert.deepEqual(p.sample(300,new Set(),false,true),{x:800,y:650});
 p.clear();assert.equal(p.sample(400,new Set(['right']),true,true),undefined);
});
test('delta 50-player moving and idle workload with sampled gzip comparison',()=>{
 const results=[];
 for(const scenario of ['moving','mixed-idle']){
  const e=new WorldEngine();for(let i=0;i<50;i++)join(e,i);
  let fullBytes=0,deltaBytes=0,fullGzip=0,deltaGzip=0,samples=0,keyframes=0,packets=0;
  const bases=new Map();
  for(let t=50;t<=60000;t+=50){
   e.advance(t);if(t%200!==0)continue;
   for(let i=0;i<50;i++){
    const mask=scenario==='mixed-idle'&&i%5!==0?0:[1,2,4,8,9,6,0][(Math.floor(t/2000)+i)%7];
    const base=e.baseline('lease'+i,'session'+i,t),next=exchange(e,i,t/200,mask,t);
    const packet=encodeWorldPacket(next,base,base?.ack??0),full=JSON.stringify(packWorldSnapshot(next)),delta=JSON.stringify(packet);
    fullBytes+=Buffer.byteLength(full);deltaBytes+=Buffer.byteLength(delta);if(packet.length===5)keyframes++;
    const decoded=decodeWorldPacket(packet,bases.get(i));assert.ok(decoded);bases.set(i,decoded);
    if(packets%101===0){assert.deepEqual(decoded,unpackWorldSnapshot(packWorldSnapshot(next)));fullGzip+=gzipSync(full,{level:1}).length;deltaGzip+=gzipSync(delta,{level:1}).length;samples++;}
    packets++;
   }
  }
  assert.equal(packets,15000);assert.ok(deltaBytes<fullBytes*.65);
  results.push({scenario,packets,keyframes,fullBytes,deltaBytes,samples,fullGzip,deltaGzip});
 }
 console.log('UGW_DELTA '+JSON.stringify(results));
});
