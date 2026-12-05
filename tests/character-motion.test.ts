import {test} from 'node:test';
import assert from 'node:assert/strict';
import {characterPose,crestPose,weaponMotion,classMotion,type MotionClass,type MotionWeapon} from '../apps/client/src/character-motion.ts';
const kinds=Object.keys(classMotion) as MotionClass[],weapons=Object.keys(weaponMotion) as MotionWeapon[];
test('all three classes and eight weapons have distinct bounded presentation profiles',()=>{
 assert.equal(kinds.length,3);assert.equal(weapons.length,8);
 assert.equal(new Set(weapons.map(w=>JSON.stringify(weaponMotion[w]))).size,8);
 for(const kind of kinds)for(const weapon of weapons)for(let age=0;age<=460;age+=11){
  const p=characterPose(kind,weapon,age,true,true,age,false);
  assert.ok(Object.values(p).every(Number.isFinite));
  assert.ok(p.lean>=-.65&&p.lean<=1.8&&p.reach>=9&&p.reach<=35&&Math.abs(p.swing)<2);
 }
});
test('melee and ranged poses differ and return to neutral',()=>{
 const heavy=characterPose('berserker','greatsword',220,true,false,1000,false);
 const bow=characterPose('ranger','bow',220,true,false,1000,false);
 assert.ok(heavy.swing>bow.swing&&heavy.lean>bow.lean);
 for(const kind of kinds)for(const weapon of weapons){
  const p=characterPose(kind,weapon,460,false,false,1000,false);
  assert.equal(p.lean,0);assert.equal(p.lift,0);assert.equal(p.swing,0);assert.equal(p.reach,weaponMotion[weapon].reach);
 }
});
test('guard and hit reactions are bounded and reduced motion is neutral',()=>{
 assert.ok(characterPose('ranger','sword',460,false,true,1000,false).brace>0);
 assert.ok(characterPose('ranger','sword',460,false,false,70,false).flinch>0);
 for(const kind of kinds)for(const weapon of weapons){
  const p=characterPose(kind,weapon,200,true,true,70,true);
  assert.equal(p.lean,0);assert.equal(p.swing,0);assert.equal(p.lift,0);assert.equal(p.flinch,0);assert.equal(p.brace,0);
 }
});
test('crest is decorative, bounded and disabled in low or reduced mode',()=>{
 for(let t=0;t<500;t++){
  const p=crestPose(t,true,true,true,false,false);assert.ok(p.alpha>=0&&p.alpha<=.42&&p.scale>=1&&p.scale<=1.18+1e-9);
  assert.equal(crestPose(t,true,true,false,false,false).alpha,0);
  assert.equal(crestPose(t,true,true,true,true,false).alpha,0);
  assert.equal(crestPose(t,true,true,true,false,true).alpha,0);
 }
 assert.equal(crestPose(460,true,false,true,false,false).alpha,0);
});
