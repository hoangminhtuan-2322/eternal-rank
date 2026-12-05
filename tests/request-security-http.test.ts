import test from 'node:test';
import assert from 'node:assert/strict';
import {buildApp} from '../apps/server/src/app.ts';
import type {Db} from '../apps/server/src/db.ts';

test('API origin guard runs before database and rejects foreign GET, HEAD and POST',async()=>{
 const origin='https://game.example';
 const app=await buildApp({origin,secure:true});
 try{
  for(const path of ['/api/me','/api/progression/battle','/api/sync/account']){
   for(const headers of [{origin:'https://foreign.example'},{'sec-fetch-site':'cross-site'},{'sec-fetch-site':'same-site'}]){
    const r=await app.inject({url:path,headers});
    assert.equal(r.statusCode,403,path);assert.equal(r.json().error,'ORIGIN_DENIED');
    assert.equal(r.headers['cache-control'],'no-store');
   }
   assert.equal((await app.inject({url:path,method:'HEAD',headers:{'sec-fetch-site':'cross-site'}})).statusCode,403);
   assert.equal((await app.inject({url:path,headers:{origin}})).statusCode,503);
   assert.equal((await app.inject({url:path,headers:{'sec-fetch-site':'same-origin'}})).statusCode,503);
  }
  assert.equal((await app.inject({url:'/api/login',method:'POST',payload:{}})).statusCode,403);
  assert.equal((await app.inject({url:'/api/login',method:'POST',headers:{origin},payload:{}})).statusCode,503);
 }finally{await app.close();}
});

test('normalized login account quota applies across source IPs before database work',async()=>{
 const origin='https://game.example';let queries=0;
 // Intentionally fail before hashing: test the rate-limit wiring without a database.
 const db={query:async()=>{queries++;throw Error('isolated fixture');}} as unknown as Db;
 const app=await buildApp({origin,db});
 try{
  for(let i=0;i<8;i++){
   const response=await app.inject({url:'/api/login',method:'POST',remoteAddress:'192.0.2.'+(i+1),headers:{origin},payload:{username:i%2?'PLAYER':' player ',password:'fixture123'}});
   assert.equal(response.statusCode,503);
  }
  const response=await app.inject({url:'/api/login',method:'POST',remoteAddress:'192.0.2.20',headers:{origin},payload:{username:'player',password:'fixture123'}});
  assert.equal(response.statusCode,429);assert.equal(response.json().error,'TRY_LATER');assert.equal(queries,8);
 }finally{await app.close();}
});
