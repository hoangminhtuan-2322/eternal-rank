import {test} from 'node:test';
import assert from 'node:assert/strict';
import {atmosphereInterval,VisibleFps} from '../apps/client/src/render-budget.ts';
import {rainDrop,rainFrame,weatherProfile,RAIN_COUNT} from '../apps/client/src/environment-weather.ts';
test('atmosphere cadence preserves static and economy settings',()=>{
 assert.equal(atmosphereInterval('day','clear',true,false,false),Infinity);
 assert.equal(atmosphereInterval('cycle','clear',true,false,false),500);
 assert.equal(atmosphereInterval('night','rain',true,false,false),50);
 assert.equal(atmosphereInterval('day','mist',true,false,false),100);
 for(const weather of ['clear','mist','rain'] as const){
  assert.equal(atmosphereInterval('day',weather,true,false,true),Infinity);
  assert.equal(atmosphereInterval('cycle',weather,true,false,true),500);
  assert.equal(atmosphereInterval('cycle',weather,false,false,false),Infinity);
  assert.equal(atmosphereInterval('cycle',weather,true,true,false),Infinity);
 }
});
test('FPS is measured only while visible and starts a fresh sample after resume',()=>{
 const fps=new VisibleFps();
 assert.equal(fps.sample(0,true),0);
 for(let i=1;i<=60;i++)fps.sample(i*1000/60,true);
 assert.equal(fps.sample(1001,true),60);
 assert.equal(fps.sample(1002,false),0);
 assert.equal(fps.sample(50000,true),0);
 for(let i=1;i<=30;i++)fps.sample(50000+i*1000/30,true);
 assert.equal(fps.sample(51001,true),30);
 assert.equal(fps.sample(1,true),0);
 assert.equal(fps.sample(NaN,true),0);
});
test('a suspended render loop restarts FPS sampling even without a hidden frame',()=>{
 const fps=new VisibleFps();fps.sample(0,true);
 for(let i=1;i<=60;i++)fps.sample(i*1000/60,true);
 assert.equal(fps.sample(1001,true),60);
 assert.equal(fps.sample(9000,true),0);
 for(let i=1;i<=30;i++)fps.sample(9000+i*1000/30,true);
 assert.equal(fps.sample(10001,true),30);
});
test('shared rain frame produces the exact original per-drop pose',()=>{
 for(const t of [0,50,123456,3600000,86400000,NaN]){
  const p=weatherProfile('rain',t,true,false,false),frame=rainFrame(t);
  for(let i=0;i<RAIN_COUNT;i++){
   assert.deepEqual(rainDrop(i,800,480,t,p.wind,p.intensity,frame),rainDrop(i,800,480,t,p.wind,p.intensity));
  }
 }
});
