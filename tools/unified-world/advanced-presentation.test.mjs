import test from 'node:test';
import assert from 'node:assert/strict';
import {advancedMobPose,advancedStrikeAngle,overlapOpacity} from '../../apps/client/src/combat-presentation.ts';
test('advanced monster gait, charge and recoil stay bounded and respect reduced motion',()=>{
 for(const kind of ['training_slime','training_wolf','training_sentinel'])for(const state of ['idle','chase','windup','dead'])for(let age=0;age<=1000;age+=10){const p=advancedMobPose(kind,state,age/5,1,age,age,false,true);assert.ok(p.sx>=.8&&p.sx<=1.2&&p.sy>=.75&&p.sy<=1.2&&Math.abs(p.angle)<=.06&&p.alpha>=0&&p.alpha<=1);assert.deepEqual(advancedMobPose(kind,state,age,1,age,age,true),{sx:1,sy:1,angle:0,alpha:1});}
 assert.equal(advancedMobPose('training_wolf','dead',0,0,440,0,false).alpha,0);
 assert.ok(advancedMobPose('training_slime','windup',0,0,900,999,false,true).sy<advancedMobPose('training_slime','windup',0,0,0,999,false,true).sy);
});
test('weapon anticipation and recovery are continuous for all eight weapons',()=>{
 for(const w of ['sword','greatsword','dagger','spear','bow','crossbow','staff','spellblade'])for(const skill of [true,false])for(const v of [-1,0,1]){let prev=.38;for(let t=0;t<=430;t++){const next=advancedStrikeAngle(w,t,skill,v,false);assert.ok(Math.abs(next)<=1.7&&Math.abs(next-prev)<.08);assert.equal(advancedStrikeAngle(w,t,skill,v,true),.38);prev=next;}assert.equal(prev,.38);}
});
test('peer occlusion is monotonic and restores full opacity without moving actors',()=>{
 let prior=0;for(let d=0;d<=100;d++){const a=overlapOpacity(d,false);assert.ok(a>=prior&&a>=.5&&a<=1);prior=a;}assert.equal(prior,1);assert.equal(overlapOpacity(0,true),.65);
});
