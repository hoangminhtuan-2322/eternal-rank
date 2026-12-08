import test from 'node:test';
import assert from 'node:assert/strict';
import {fitContacts} from '../../apps/client/src/foot-placement.ts';
import {heroModels} from '../../apps/client/src/hero-model.ts';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
// Frozen reference: unoptimized fitContacts at CI #126 (76e56fe).
function referenceFit(legs,feet,spriteScale,hipX,preferredY){
 const geometry=legs.map((leg,i)=>({foot:feet[i],nx:(leg.end[0]-leg.start[0])*spriteScale,ny:(leg.end[1]-leg.start[1])*spriteScale,
  reach:(Math.hypot(leg.joint[0]-leg.start[0],leg.joint[1]-leg.start[1])+Math.hypot(leg.end[0]-leg.joint[0],leg.end[1]-leg.joint[1]))*spriteScale}));
 // Project the preferred pelvis onto the intersection of the leg-reach disks.
 // Both feet constrain the same pelvis; solve lateral shift before clipping toes.
 const limitY=16,limitX=12;
 const wantedX=clamp(hipX,-limitX,limitX),wantedY=clamp(preferredY,0,limitY);
 let bestX=wantedX,bestY=wantedY,best=Infinity;
 const feasible=y=>{
  let lo=-limitX,hi=limitX;
  for(const g of geometry){
   const dy=g.ny+g.foot.y-y;
   const r2=g.reach*g.reach-dy*dy;
   if(r2<0)return;
   const cx=g.nx+g.foot.x,r=Math.sqrt(r2);
   lo=Math.max(lo,cx-r);hi=Math.min(hi,cx+r);
   if(lo>hi)return;
  }
  const x=clamp(wantedX,lo,hi),cost=(x-wantedX)**2+1.35*(y-wantedY)**2;
  if(cost<best){best=cost;bestX=x;bestY=y;}
 };
 feasible(wantedY);
 if(best>1e-10){
  for(let y=0;y<=limitY;y+=.5)feasible(y);
  if(Number.isFinite(best)){
   const center=bestY;
   for(let y=Math.max(0,center-.5);y<=Math.min(limitY,center+.5);y+=.05)feasible(y);
  }
 }
 if(!Number.isFinite(best)){
  // If the swing leg is unreachable, solve the planted leg analytically first.
  const stance=geometry.filter(g=>g.foot.planted);
  const support=stance.length?stance:geometry;
  let score=Infinity;
  for(const g of support){
   const cx=g.nx+g.foot.x,cy=g.ny+g.foot.y;
   const x=clamp(cx,-limitX,limitX),y=clamp(cy,0,limitY);
   const cost=support.reduce((sum,h)=>sum+Math.max(0,Math.hypot(h.nx+h.foot.x-x,h.ny+h.foot.y-y)-h.reach)**2,0);
   if(cost<score){score=cost;bestX=x;bestY=y;}
  }
  // Keep the closest feasible preferred pose, rather than snapping the pelvis to the disk centre.
  const originX=bestX,originY=bestY;
  const excess=(x,y)=>support.reduce((sum,g)=>sum+Math.max(0,Math.hypot(g.nx+g.foot.x-x,g.ny+g.foot.y-y)-g.reach)**2,0);
  let lo=0,hi=1;
  for(let n=0;n<20;n++){
   const t=(lo+hi)*.5;
   if(excess(mix(originX,wantedX,t),mix(originY,wantedY,t))<=score+1e-14)lo=t;else hi=t;
  }
  bestX=mix(originX,wantedX,lo);bestY=mix(originY,wantedY,lo);
 }
 hipX=bestX;const hipY=bestY;
 const targets=geometry.map(g=>{
  const x=g.nx+g.foot.x-hipX,y=g.ny+g.foot.y-hipY,d=Math.hypot(x,y),k=d>g.reach?g.reach/d:1;
  return {...g.foot,x:x*k-g.nx+hipX,y:y*k-g.ny+hipY};
 });
 return {hipX,hipY,targets};
}

test('pruned pelvis grid produces exactly the reference pose including unreachable contacts',()=>{
 let seed=123456;
 const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 for(const {legs} of Object.values(heroModels))for(let i=0;i<10000;i++){
  const feet=[0,1].map(j=>({x:(rand()-.5)*80,y:(rand()-.5)*48,lift:rand()*8,planted:j===0||rand()>.5}));
  const scale=106/384,hipX=(rand()-.5)*40,hipY=(rand()-.2)*25;
  assert.deepEqual(fitContacts(legs,feet,scale,hipX,hipY),referenceFit(legs,feet,scale,hipX,hipY));
 }
});
