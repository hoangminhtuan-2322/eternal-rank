import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bossVisual,skillVisual,bossFrame,skillFrame,type VisualBoss,type VisualWeapon} from '../apps/client/src/boss-skill-motion.ts';
const bosses=Object.keys(bossVisual) as VisualBoss[],weapons=Object.keys(skillVisual) as VisualWeapon[];
test('five boss styles and eight weapon styles remain distinct',()=>{
 assert.equal(bosses.length,5);assert.equal(weapons.length,8);
 assert.equal(new Set(bosses.map(id=>bossVisual[id].shape)).size,5);
 assert.equal(new Set(weapons.map(id=>JSON.stringify(skillVisual[id]))).size,8);
});
test('boss phase motion and aura are finite, bounded and disabled on defeat',()=>{
 for(const id of bosses)for(const phase of [1,2,3,999,NaN])for(let t=0;t<1000;t+=17){
  const f=bossFrame(id,phase,100,true,false,false,t,t,t);
  assert.ok(Object.values(f).filter(v=>typeof v==='number').every(Number.isFinite));
  assert.ok(f.auraAlpha>=0&&f.auraAlpha<=.38&&f.scaleX<=1.72&&f.scaleY>=1.3&&f.auraScale<=1.57);
  assert.equal(bossFrame(id,phase,0,true,false,false,t,t,t).auraVisible,false);
  assert.equal(bossFrame(id,phase,100,false,false,false,t,t,t).auraVisible,false);
 }
});
test('boss transition pulse expires and economy or reduced motion is static',()=>{
 for(const id of bosses){
  const burst=bossFrame(id,3,100,true,false,false,100,0,1000);
  const idle=bossFrame(id,3,100,true,false,false,100,600,1000);
  assert.ok(burst.auraAlpha>idle.auraAlpha&&burst.auraScale>idle.auraScale);
  for(const [low,reduced] of [[true,false],[false,true]]){
   const a=bossFrame(id,3,100,true,low,reduced,0,0,0),b=bossFrame(id,3,100,true,low,reduced,1000,1000,1000);
   assert.deepEqual(a,b);
  }
 }
});
test('all eight skills have bounded envelopes and no secondary layers in economy or reduced motion',()=>{
 for(const id of weapons)for(const age of [-1,NaN,0,55,100,229,459,460,999]){
  const f=skillFrame(id,age,true,false,false);
  assert.ok(f.alpha>=0&&f.alpha<=1&&f.expansion>=.7&&f.expansion<=1.6&&Math.abs(f.roll)<=.36);
  if(!f.visible)assert.equal(f.alpha,0);
  for(const [low,reduced] of [[true,false],[false,true]]){
   const p=skillFrame(id,age,true,low,reduced);assert.equal(p.echo,false);assert.equal(p.halo,false);
   if(reduced){assert.equal(p.roll,0);assert.equal(p.drift,1);}
  }
 }
 assert.ok(skillFrame('spear',229,true,false,false).drift>skillFrame('staff',229,true,false,false).drift);
 assert.ok(skillFrame('dagger',229,true,false,false).echo);
});
test('boss rotation remains continuous across the earlier 12-second wrap',()=>{
 for(const id of bosses){
  const a=bossFrame(id,3,100,true,false,false,11999,1000,1000).auraRotation;
  const b=bossFrame(id,3,100,true,false,false,12001,1000,1000).auraRotation;
  assert.ok(Math.abs(Math.sin(a)-Math.sin(b))<.002&&Math.abs(Math.cos(a)-Math.cos(b))<.002);
 }
});
