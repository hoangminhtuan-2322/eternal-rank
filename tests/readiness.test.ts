import test from 'node:test';
import assert from 'node:assert/strict';
import {createReadiness,canProbePool} from '../apps/server/src/readiness.ts';

function deferred(){let resolve!:(ok:boolean)=>void;let reject!:(reason:Error)=>void;const promise=new Promise<boolean>((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};}
const flush=()=>new Promise<void>(resolve=>setImmediate(resolve));

test('missing database is not configured',async()=>{
 assert.equal(await createReadiness(undefined)(),'not-configured');
});
test('50 concurrent readiness callers share one probe and success cache expires',async()=>{
 let now=0,calls=0;const pending=deferred();
 const check=createReadiness(()=>{calls++;return calls===1?pending.promise:Promise.resolve(true);},{clock:()=>now});
 const results=Array.from({length:50},()=>check());
 await flush();assert.equal(calls,1);pending.resolve(true);
 assert.deepEqual(await Promise.all(results),Array(50).fill('ready'));
 now=4999;assert.equal(await check(),'ready');assert.equal(calls,1);
 now=5000;assert.equal(await check(),'ready');assert.equal(calls,2);
});
test('false and rejected probes fail closed; negative cache expires',async()=>{
 let now=0,calls=0;
 const check=createReadiness(async()=>{calls++;if(calls===2)throw Error('private db error');return calls===3;},{clock:()=>now});
 assert.equal(await check(),'not-ready');now=1999;assert.equal(await check(),'not-ready');assert.equal(calls,1);
 now=2000;assert.equal(await check(),'not-ready');assert.equal(calls,2);
 now=4000;assert.equal(await check(),'ready');assert.equal(calls,3);
});
test('timeout responds while probe remains pending, prevents additional probes and ignores late success',async()=>{
 let now=0,calls=0;const pending=deferred();
 const check=createReadiness(()=>{calls++;return calls===1?pending.promise:Promise.resolve(true);},{clock:()=>now,timeoutMs:20});
 assert.equal(await check(),'not-ready');now=3000;
 assert.deepEqual(await Promise.all(Array.from({length:50},()=>check())),Array(50).fill('not-ready'));assert.equal(calls,1);
 pending.resolve(true);await flush();
 assert.equal(await check(),'ready');assert.equal(calls,2);
});
test('late success within failure TTL does not overwrite failure cache',async()=>{
 let now=0,calls=0;const pending=deferred();
 const check=createReadiness(()=>{calls++;return pending.promise;},{clock:()=>now,timeoutMs:20});
 assert.equal(await check(),'not-ready');pending.resolve(true);await flush();
 now=1000;assert.equal(await check(),'not-ready');assert.equal(calls,1);
});
test('late rejection is handled and allows recovery after cache expiry',async()=>{
 let now=0,calls=0;const pending=deferred();
 const check=createReadiness(()=>{calls++;return calls===1?pending.promise:Promise.resolve(true);},{clock:()=>now,timeoutMs:20});
 assert.equal(await check(),'not-ready');pending.reject(Error('private error'));await flush();
 now=2000;assert.equal(await check(),'ready');assert.equal(calls,2);
});
test('monotonic deadline rejects a probe completed after the deadline before timer dispatch',async()=>{
 let now=0;const check=createReadiness(async()=>{now=2501;return true;},{clock:()=>now});
 assert.equal(await check(),'not-ready');
});
test('pool guard permits idle/free capacity but avoids saturated or queued pools',()=>{
 for(const [totalCount,idleCount,waitingCount,expected] of [[0,0,0,true],[3,0,0,true],[4,1,0,true],[4,0,0,false],[4,1,1,false],[3,0,1,false]] as const){
  assert.equal(canProbePool({totalCount,idleCount,waitingCount},4),expected);
 }
});
