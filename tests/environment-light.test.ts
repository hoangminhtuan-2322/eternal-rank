import {test} from 'node:test';
import assert from 'node:assert/strict';
import {lightingProfile} from '../apps/client/src/environment-light.ts';
test('day, night and cyclic lighting have bounded exposure',()=>{
 const day=lightingProfile('day','clear',0,false,false);
 const night=lightingProfile('night','clear',0,false,false);
 assert.equal(day.night,0);assert.equal(night.night,1);
 assert.ok(day.warmAlpha>night.warmAlpha&&night.coolAlpha>day.coolAlpha);
 assert.ok(night.glowAlpha>day.glowAlpha);
 assert.equal(lightingProfile('cycle','clear',120000,false,false).night,1);
 assert.deepEqual(lightingProfile('cycle','clear',240000,false,false),day);
 assert.deepEqual(lightingProfile('cycle','clear',NaN,false,false),day);
});
test('mist and rain soften reflected light and ground shadows',()=>{
 const clear=lightingProfile('night','clear',0,false,false);
 for(const weather of ['mist','rain'] as const){
  const p=lightingProfile('night',weather,0,false,false);
  assert.ok(p.glowAlpha<clear.glowAlpha&&p.shadowAlpha<clear.shadowAlpha);
  assert.ok(p.coolAlpha>clear.coolAlpha);
 }
});
test('economy and reduced motion keep presentation bounded and static',()=>{
 const low=lightingProfile('night','rain',0,false,true);
 assert.equal(low.glowAlpha,0);assert.equal(low.shadowScale,1);assert.equal(low.shadowX,0);
 assert.deepEqual(lightingProfile('cycle','mist',0,true,false),lightingProfile('cycle','mist',90000,true,false));
 for(let t=0;t<=240000;t+=997){
  const p=lightingProfile('cycle','rain',t,false,false);
  assert.ok(p.night>=0&&p.night<=1&&p.coolAlpha<=.21&&p.glowAlpha<=.6&&p.shadowScale<=1.22);
 }
});
