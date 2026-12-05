import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter,once} from 'node:events';
import {setImmediate as settle} from 'node:timers/promises';
import type {PassThrough} from 'node:stream';
import type {FastifyInstance,FastifyRequest} from 'fastify';
import {installAccountSync} from '../apps/server/src/account-sync.ts';

// Actual SSE handler with synthetic identity and a minimal reply adapter. No database or network.
function fixture(auth:()=>Promise<{id:string}|null>){
 let handler!:(req:FastifyRequest,reply:unknown)=>Promise<unknown>;
 let shutdown!:()=>Promise<void>;
 const api={get:(_path:string,fn:typeof handler)=>{handler=fn;},addHook:(name:string,fn:typeof shutdown)=>{if(name==='preClose')shutdown=fn;}} as unknown as FastifyInstance;
 installAccountSync(api,auth,()=> 'fixture-session',new WeakMap());
 return {shutdown:()=>shutdown(),async open(){
  const raw=new EventEmitter();let status=200,stream:PassThrough|undefined,body='';
  const reply={raw,code(n:number){status=n;return this;},type(){return this;},header(){return this;},send(value:PassThrough){stream=value;value.on('data',chunk=>{body+=chunk.toString();});return this;}};
  await handler({} as FastifyRequest,reply);
  assert.equal(status,200);assert.ok(stream);
  return {raw,stream,get body(){return body;}};
 }};
}

test('actual SSE handler verifies at 30s then 45s and closes on revoked identity',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});t.mock.method(Math,'random',()=>0);
 let calls=0,valid=true;const f=fixture(async()=>{calls++;return valid?{id:'fixture'}:null;});
 const c=await f.open();await settle();assert.match(c.body,/: ready/);assert.equal(calls,1);
 t.mock.timers.tick(29999);await settle();assert.equal(calls,1);
 t.mock.timers.tick(1);await settle();assert.equal(calls,2);assert.match(c.body,/: heartbeat/);
 valid=false;const closed=once(c.stream,'close');t.mock.timers.tick(45000);await closed;
 assert.equal(c.stream.destroyed,true);assert.equal(calls,3);
 t.mock.timers.tick(90000);await settle();assert.equal(calls,3);
 await f.shutdown();
});

test('SSE disconnect clears scheduled verification even with late auth completion',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});t.mock.method(Math,'random',()=>0);
 let calls=0,finish!:(v:{id:string})=>void;
 const f=fixture(async()=>{calls++;return calls===1?{id:'fixture'}:new Promise(resolve=>{finish=resolve;});});
 const c=await f.open();await settle();t.mock.timers.tick(30000);await settle();assert.equal(calls,2);
 t.mock.timers.tick(45000);await settle();assert.equal(calls,2); // no overlapping auth
 const closed=once(c.stream,'close');c.raw.emit('close');await closed;
 finish({id:'fixture'});await settle();assert.doesNotMatch(c.body,/: heartbeat/);
 t.mock.timers.tick(90000);await settle();assert.equal(calls,2);
 await f.shutdown();
});
