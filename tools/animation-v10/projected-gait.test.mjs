import test from 'node:test';
import assert from 'node:assert/strict';
import {projectedGait} from './projected-gait.mjs';
const neutral={left:{hip:[17,-198],knee:[25,-129],foot:[34,-25]},right:{hip:[-16,-198],knee:[-25,-129],foot:[-34,-25]}};
const near=(a,b,e=1e-7)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`);
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
test('steady gait holds each world foot through stance at 30/60/120Hz',()=>{
 let count=0,stance=0;
 for(const hz of [30,60,120]){let prev;
 for(let i=0;i<=3*hz;i++){const p=projectedGait({time:i/hz,neutral});assert.equal(p.accepted,true,JSON.stringify(p));assert.ok(p.legs.left.planted||p.legs.right.planted);
 for(const s of ['left','right']){const l=p.legs[s];if(l.planted){stance++;near(l.lift,0);if(prev?.legs[s].planted&&prev.legs[s].step===l.step){near(dist(l.worldFoot,prev.legs[s].worldFoot),0);}}if(prev)assert.ok(p.rootZ>=prev.rootZ);count++;}prev=p;}}
 assert.equal(count,1266);assert.ok(stance>600);
});
test('periodic pose and planted transitions remain continuous',()=>{for(let i=0;i<=100;i++){const time=.9*i/100,a=projectedGait({time,neutral}),b=projectedGait({time:time+.9,neutral});assert.equal(a.accepted,true);assert.equal(b.accepted,true);for(const s of ['left','right'])near(dist(a.legs[s].screen.foot,b.legs[s].screen.foot),0);}
 for(const phase of [0,.12,.5,.62,1]){const a=projectedGait({time:.9*(1+phase)-1e-7,neutral}),b=projectedGait({time:.9*(1+phase)+1e-7,neutral});for(const s of ['left','right'])assert.ok(dist(a.legs[s].worldFoot,b.legs[s].worldFoot)<1e-4);}});
test('invalid inputs and unreachable strides are rejected',()=>{for(const bad of [{time:-1},{support:.4},{period:0},{neutral:{}}])assert.throws(()=>projectedGait({time:0,neutral,...bad}));assert.equal(projectedGait({time:0,neutral,stride:2000}).accepted,false);});
