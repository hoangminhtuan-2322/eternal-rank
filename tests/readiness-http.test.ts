import test from 'node:test';
import assert from 'node:assert/strict';
import {buildApp} from '../apps/server/src/app.ts';
import type {Db} from '../apps/server/src/db.ts';

test('readiness HTTP contract and health independence with no database',async()=>{
 const app=await buildApp();
 try{
  const ready=await app.inject('/ready');
  assert.equal(ready.statusCode,503);
  assert.deepEqual(ready.json(),{status:'not-configured'});
  assert.equal(ready.headers['cache-control'],'no-store');
  assert.equal((await app.inject('/health')).statusCode,200);
 }finally{await app.close();}
});

test('readiness HTTP coalesces probes, verifies schema 12 and retains no-store',async()=>{
 let calls=0;
 const db={totalCount:1,idleCount:1,waitingCount:0,query:async(sql:string,params:unknown[])=>{
  calls++;assert.equal(sql,'SELECT version FROM er.schema_migrations WHERE version=$1');
  assert.deepEqual(params,[12]);return {rowCount:1};
 }} as unknown as Db;
 const app=await buildApp({db});
 try{
  const responses=await Promise.all(Array.from({length:50},()=>app.inject('/ready')));
  for(const response of responses){
   assert.equal(response.statusCode,200);
   assert.deepEqual(response.json(),{status:'ready'});
   assert.equal(response.headers['cache-control'],'no-store');
  }
  assert.equal(calls,1);
 }finally{await app.close();}
});

test('readiness HTTP returns 503 when pool is saturated, schema missing or database rejects',async()=>{
 for(const mode of ['busy','missing','error'] as const){
  let calls=0;
  const db={totalCount:4,idleCount:mode==='busy'?0:1,waitingCount:0,query:async()=>{
   calls++;if(mode==='error')throw Error('private connection error');return {rowCount:0};
  }} as unknown as Db;
  const app=await buildApp({db});
  try{
   const response=await app.inject('/ready');
   assert.equal(response.statusCode,503);
   assert.deepEqual(response.json(),{status:'not-ready'});
   assert.equal(calls,mode==='busy'?0:1);
   assert.equal((await app.inject('/health')).statusCode,200);
  }finally{await app.close();}
 }
});
