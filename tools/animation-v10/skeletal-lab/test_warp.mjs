import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
const url=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const ik=url(readFileSync(new URL('../projected-ik.mjs',import.meta.url),'utf8'));
const loc=url(readFileSync(new URL('../projected-locomotion.mjs',import.meta.url),'utf8').replace('./projected-ik.mjs',ik));
const {prepareWarp}=await import(url(readFileSync(new URL('./skeletal-lab.mjs',import.meta.url),'utf8').replace('../projected-locomotion.mjs',loc)));
const src=[[112,176],[103,245],[94,349]],dst=[[115,181],[109,250],[92,345]];
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function reference(p,src,dst,boot){const minus=(a,b)=>a.map((v,i)=>v-b[i]),plus=(a,b)=>a.map((v,i)=>v+b[i]),rot=(p,a)=>[Math.cos(a)*p[0]-Math.sin(a)*p[1],Math.sin(a)*p[0]+Math.cos(a)*p[1]],angle=p=>Math.atan2(p[1],p[0]),smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);},mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);const map=i=>{const u=minus(src[i+1],src[i]),v=minus(dst[i+1],dst[i]),r=rot(minus(p,src[i]),-angle(u));r[0]*=Math.hypot(...v)/Math.hypot(...u);return plus(dst[i],rot(r,angle(v)));};const w=.48*Math.min(src[1][1]-src[0][1],src[2][1]-src[1][1]),q=mix(map(0),map(1),smooth((p[1]-src[1][1]+w)/(2*w)));return boot?mix(q,plus(p,minus(dst[2],src[2])),smooth((p[1]-src[2][1]+w)/(2*w))):q;}
test('prepared affine maps match original per-vertex maps',()=>{let n=0;for(const boot of [true,false])for(let i=0;i<20;i++){const target=dst.map((p,j)=>[p[0]+Math.sin(i+j)*5,p[1]+Math.cos(i+j)*3]);const warp=prepareWarp(src,target,boot);for(let x=75;x<130;x+=4)for(let y=170;y<375;y+=6){assert.ok(dist(warp([x,y]),reference([x,y],src,target,boot))<1e-9);n++;}for(let j=0;j<3;j++)assert.ok(dist(warp(src[j]),target[j])<1e-9);}assert.equal(n,19600);});
test('neutral maps preserve every sampled point',()=>{for(const boot of [true,false]){const w=prepareWarp(src,src,boot);for(let y=160;y<380;y+=3)assert.ok(dist(w([100,y]),[100,y])<1e-9);}});
