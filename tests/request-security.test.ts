import test from 'node:test';
import assert from 'node:assert/strict';
import {apiOriginAllowed,accountAttemptLimits} from '../apps/server/src/request-security.ts';
const trusted='https://game.example';
test('writes require the exact configured origin',()=>{
 for(const method of ['POST','PUT','DELETE','PATCH']){
  assert.equal(apiOriginAllowed(method,trusted,'same-origin',trusted),true);
  for(const origin of [undefined,'null','https://foreign.example',trusted+'.invalid'])assert.equal(apiOriginAllowed(method,origin,'same-origin',trusted),false);
 }
});
test('cross-origin reads including browser navigations are rejected',()=>{
 for(const method of ['GET','HEAD','OPTIONS']){
  for(const site of ['cross-site','same-site'])assert.equal(apiOriginAllowed(method,undefined,site,trusted),false);
  assert.equal(apiOriginAllowed(method,'https://foreign.example','same-site',trusted),false);
  assert.equal(apiOriginAllowed(method,undefined,['same-origin'],trusted),false);
 }
});
test('same-origin browser, allowed development origin and nonbrowser reads remain supported',()=>{
 for(const site of [undefined,'same-origin','none'])assert.equal(apiOriginAllowed('GET',undefined,site,trusted),true);
 assert.equal(apiOriginAllowed('GET',trusted,'same-site',trusted),true);
 assert.equal(apiOriginAllowed('GET',trusted,'cross-site',trusted),true);
});
test('account quota survives changing source IP and expires after a minute',()=>{
 let now=0;const limit=accountAttemptLimits(()=>now);
 for(let i=0;i<8;i++)assert.equal(limit('login','player'),false);
 assert.equal(limit('login','player'),true);assert.equal(limit('login','other'),false);
 now=59999;assert.equal(limit('login','player'),true);
 now=60000;assert.equal(limit('login','player'),false);
});
test('login, reset and authenticated recovery have independent quotas',()=>{
 const limit=accountAttemptLimits(()=>0);
 for(const action of ['reset','recovery'] as const){for(let i=0;i<5;i++)assert.equal(limit(action,'player'),false);assert.equal(limit(action,'player'),true);}
 assert.equal(limit('login','player'),false);
});
test('account quota storage stays bounded and fails closed when full',()=>{
 let now=0;const limit=accountAttemptLimits(()=>now);
 for(let i=0;i<4096;i++)assert.equal(limit('login','player'+i),false);
 assert.equal(limit('login','new'),true);assert.equal(limit('reset','new'),false);
 now=60000;assert.equal(limit('login','new'),false);
});
