import test from 'node:test';
import assert from 'node:assert/strict';
import {buildApp} from '../apps/server/src/app.ts';
import {fixedWindowLimiter} from '../apps/server/src/rate-limit.ts';

test('API response protections apply to normal responses, readiness failures and preflight',async()=>{
 const origin='https://game.example';
 const app=await buildApp({origin,secure:true});
 try {
  assert.equal(app.server.requestTimeout,30000);
  for(const path of ['/health','/ready','/api/me','/not-found']){
   const response=await app.inject(path);
   const headers=response.headers;
   assert.equal(headers['cache-control'],'no-store',path);
   assert.equal(headers['x-content-type-options'],'nosniff',path);
   assert.equal(headers['x-frame-options'],'DENY',path);
   assert.match(String(headers['content-security-policy']),/frame-ancestors 'none'/,path);
   assert.equal(headers['referrer-policy'],'no-referrer',path);
   assert.equal(headers['strict-transport-security'],'max-age=31536000',path);
  }
  const preflight=await app.inject({method:'OPTIONS',url:'/api/login',headers:{
   origin,'access-control-request-method':'POST','access-control-request-headers':'Content-Type'
  }});
  assert.equal(preflight.statusCode,204);
  assert.equal(preflight.headers['access-control-allow-origin'],origin);
  assert.equal(preflight.headers['cache-control'],'no-store');
 } finally { await app.close(); }

 const local=await buildApp();
 try {
  assert.equal((await local.inject('/health')).headers['strict-transport-security'],undefined);
 } finally { await local.close(); }
});

test('fixed-window limiter preserves separate quotas and reuses only expired buckets',()=>{
 let time=0;
 const limited=fixedWindowLimiter(2,60,()=>time);
 assert.equal(limited('login:first',2),false);
 time=10;
 assert.equal(limited('register:first',1),false);
 assert.equal(limited('login:first',2),false);
 assert.equal(limited('login:first',2),true);
 assert.equal(limited('register:first',1),true);
 assert.equal(limited('login:second',2),true);
 time=60;
 assert.equal(limited('login:second',2),false);
 assert.equal(limited('register:first',1),true);
 assert.equal(limited('login:first',2),true);
 time=70;
 assert.equal(limited('register:first',1),false);
 assert.equal(limited('register:first',1),true);
 assert.equal(limited('login:second',2),false);
 time=120;
 assert.equal(limited('login:second',2),false);
 assert.equal(limited('login:second',2),false);
 assert.equal(limited('login:second',2),true);
});
