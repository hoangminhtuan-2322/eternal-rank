import {test} from 'node:test';
import assert from 'node:assert/strict';
import {weatherClock,weatherProfile,rainDrop,fogBand,RAIN_COUNT} from '../apps/client/src/environment-weather.ts';
test('weather clock pauses when hidden or reduced and clamps invalid frames',()=>{
 assert.equal(weatherClock(100,5000,true,false),200);
 assert.equal(weatherClock(100,20,false,false),100);
 assert.equal(weatherClock(100,20,true,true),100);
 assert.equal(weatherClock(100,NaN,true,false),100);
 assert.equal(weatherClock(NaN,-20,true,false),0);
});
test('rain density, intensity and wind remain bounded',()=>{
 for(let t=0;t<120000;t+=137){
  const p=weatherProfile('rain',t,true,false,false);
  assert.equal(p.rainCount,RAIN_COUNT);assert.ok(p.intensity>=.47&&p.intensity<=.97&&p.wind>=20&&p.wind<=56);
  assert.ok(p.reflectionBoost>=1&&p.reflectionBoost<=1.18);
 }
 for(const [visible,reduced,low] of [[false,false,false],[true,true,false],[true,false,true]]){
  const p=weatherProfile('rain',0,visible,reduced,low);assert.equal(p.rainCount,0);assert.equal(p.wind,0);assert.equal(p.animated,false);
  assert.deepEqual(p,weatherProfile('rain',9000,visible,reduced,low));
 }
 assert.equal(weatherProfile('clear',0,true,false,false).fogBands,0);
});
test('near rain is longer and brighter, all drop origins wrap in viewport',()=>{
 for(let i=0;i<RAIN_COUNT;i++)for(const t of [0,1700,60000,NaN]){
  const d=rainDrop(i,800,480,t,40,.8);assert.ok(d.x>=0&&d.x<800&&d.y>=0&&d.y<480&&d.dx<0&&d.dy>0);
 }
 const near=rainDrop(24,800,480,0,40,.8),far=rainDrop(0,800,480,0,40,.8);
 assert.ok(near.dy>far.dy&&near.alpha>far.alpha&&near.width>far.width);
});
test('fog depth varies by layer and reduced motion stays still',()=>{
 assert.ok(fogBand(3,800,480,0,40,true).height>fogBand(0,800,480,0,40,true).height);
 assert.deepEqual(fogBand(2,800,480,0,40,false),fogBand(2,800,480,9000,40,false));
 assert.notDeepEqual(fogBand(2,800,480,0,40,true),fogBand(2,800,480,9000,40,true));
});
test('wind drift is continuous after a long session and across cycle boundaries',()=>{
 for(const index of [0,24])for(const t of [59950,60000,3599950,3600000,86400000]){
  const a=weatherProfile('rain',t,true,false,false),b=weatherProfile('rain',t+50,true,false,false);
  const x=rainDrop(index,800,480,t,a.wind,a.intensity).x;
  const y=rainDrop(index,800,480,t+50,b.wind,b.intensity).x;
  const travelled=(x-y+800)%800;
  assert.ok(travelled>=.69&&travelled<=3.65);
 }
});
