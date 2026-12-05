import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccountChannel,retryJitter} from '../apps/client/src/network-sync.ts';
function fixture(random=.5){
 let now=0,id=0,refreshes=0,closed=0;
 const timers=new Map<number,{at:number;fn:()=>void}>(),streams:{open:()=>void;change:()=>void;error:()=>void}[]=[];
 const channel=createAccountChannel({connect:h=>{streams.push(h);return()=>{closed++;};},refresh:()=>{refreshes++;},schedule:(fn,ms)=>{timers.set(++id,{at:now+ms,fn});return id;},cancel:i=>{timers.delete(i);},clock:()=>now,random:()=>random});
 function advance(ms:number){const end=now+ms;for(;;){const next=[...timers].filter(([,v])=>v.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;timers.delete(next[0]);now=next[1].at;next[1].fn();}now=end;}
 return {channel,streams,advance,timers,get refreshes(){return refreshes;},get closed(){return closed;}};
}
test('reconnect jitter is bounded and grows across failures',()=>{
 assert.deepEqual([0,1,2,3,4].map(i=>retryJitter(i,0)),[5000,10000,20000,24000,24000]);
 assert.deepEqual([0,1,2,3].map(i=>retryJitter(i,1)),[7500,15000,30000,30000]);
 assert.equal(retryJitter(0,NaN),5000);
});
test('one stream per channel and 50 account notifications coalesce',()=>{
 const f=fixture();f.channel.setAvailable(true);f.channel.setAvailable(true);assert.equal(f.streams.length,1);
 f.streams[0].open();for(let i=0;i<50;i++)f.streams[0].change();
 f.advance(99);assert.equal(f.refreshes,0);f.advance(1);assert.equal(f.refreshes,1);
 f.streams[0].change();f.advance(100);assert.equal(f.refreshes,2);
});
test('error closes native stream and retries once; stale callbacks ignored',()=>{
 const f=fixture();f.channel.setAvailable(true);const first=f.streams[0];first.error();first.error();first.open();first.change();
 assert.equal(f.closed,1);f.advance(100);assert.equal(f.refreshes,1);f.advance(6149);assert.equal(f.streams.length,1);f.advance(1);assert.equal(f.streams.length,2);
 f.streams[1].error();f.advance(100);assert.equal(f.refreshes,1);f.advance(12400);assert.equal(f.streams.length,3);
});
test('hidden/offline closes stream and cancels retry and refresh; resume reconnects',()=>{
 const f=fixture();f.channel.setAvailable(true);f.streams[0].open();f.streams[0].error();f.channel.setAvailable(false);
 assert.equal(f.timers.size,0);f.advance(60000);assert.equal(f.streams.length,1);assert.equal(f.refreshes,0);
 f.channel.setAvailable(true);f.streams[1].open();f.advance(100);assert.equal(f.refreshes,1);f.channel.dispose();assert.equal(f.closed,2);assert.equal(f.timers.size,0);
 f.streams[1].error();f.channel.setAvailable(true);f.advance(60000);assert.equal(f.streams.length,2);
});
test('stable connection resets backoff; short open does not',()=>{
 const f=fixture(0);f.channel.setAvailable(true);f.streams[0].error();f.advance(5000);f.streams[1].open();f.streams[1].error();f.advance(9999);assert.equal(f.streams.length,2);f.advance(1);f.streams[2].open();f.advance(45000);f.streams[2].error();f.advance(5000);assert.equal(f.streams.length,4);
});
test('synchronous connection factory failure schedules recovery',()=>{
 let attempts=0;const callbacks:(()=>void)[]=[];const c=createAccountChannel({connect:()=>{attempts++;throw Error('unavailable');},refresh:()=>{},schedule:(fn)=>{callbacks.push(fn);return callbacks.length;},cancel:()=>{},clock:()=>0,random:()=>0});
 c.setAvailable(true);assert.equal(attempts,1);callbacks[0]();callbacks[1]();assert.equal(attempts,2);c.dispose();
});

test('100 clients remain spread during a prolonged outage at both retry caps',()=>{
 for(const [base,cap] of [[5000,30000],[1000,16000]]){
  for(const attempt of [4,8,100]){
   const delays=Array.from({length:100},(_,i)=>retryJitter(attempt,i/99,base,cap));
   assert.equal(Math.min(...delays),cap*.8);assert.equal(Math.max(...delays),cap);
   assert.equal(new Set(delays).size,100);
  }
 }
});
