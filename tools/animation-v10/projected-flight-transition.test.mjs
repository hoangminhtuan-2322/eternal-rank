import test from 'node:test';
import assert from 'node:assert/strict';
import {ProjectedLocomotion} from './projected-locomotion.mjs';
const neutral={left:{hip:[17,-198],knee:[25,-129],foot:[34,-25]},right:{hip:[-16,-198],knee:[-25,-129],foot:[-34,-25]}};
const script=[[[0,0],false,1],[[0,1],false,2],[[0,1],true,3],[[0,1],false,2],[[0,0],false,2]];
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const air=p=>Object.values(p.legs).every(l=>!l.planted&&l.lift>1e-6);
function run(hz,enabled){const gait=new ProjectedLocomotion(neutral,Math.PI/7,enabled);let prev=gait.pose;const ends=[],counts=[];let maxSwingSpeed=0;for(const [d,r,seconds] of script){let count=0;for(let i=0;i<seconds*hz;i++){const p=gait.advance(1/hz,d,r);assert.equal(p.rejected,0);if(air(p))count++;assert.ok(dist(p.worldRoot,prev.worldRoot)<=62/hz+1e-7);for(const s of ['left','right']){const a=p.legs[s],b=prev.legs[s];if(a.planted&&b.planted&&a.step===b.step)assert.ok(dist(a.worldFoot,b.worldFoot)<1e-7);maxSwingSpeed=Math.max(maxSwingSpeed,dist(a.worldFoot,b.worldFoot)*hz);}prev=p;}ends.push(prev);counts.push(count);}return {ends,counts,maxSwingSpeed};}
test('opt-in flight overlaps swing during run, completes landing at stop',()=>{const r=run(120,true);assert.equal(r.counts[0]+r.counts[1]+r.counts[4],0);assert.ok(r.counts[2]>0);assert.equal(r.ends[4].speed,0);assert.ok(Object.values(r.ends[4].legs).every(l=>l.planted));});
test('walk-run-walk endpoints agree across fixed-step sample rates',()=>{const a=run(30,true),b=run(60,true),c=run(120,true);for(let i=0;i<script.length;i++)for(const p of [b,c]){assert.ok(dist(a.ends[i].worldRoot,p.ends[i].worldRoot)<1e-7);assert.ok(dist(a.ends[i].pelvis,p.ends[i].pelvis)<1e-7);for(const s of ['left','right'])assert.ok(dist(a.ends[i].legs[s].worldFoot,p.ends[i].legs[s].worldFoot)<1e-7);}});
test('default walk-only controller remains nonflight; invalid option rejected',()=>{const base=run(120,false),flight=run(120,true);assert.equal(base.counts.reduce((a,b)=>a+b),0);assert.ok(flight.maxSwingSpeed<=base.maxSwingSpeed+1e-7);assert.throws(()=>new ProjectedLocomotion(neutral,Math.PI/7,'true'),/Invalid flight option/);});
