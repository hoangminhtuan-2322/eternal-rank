import test from 'node:test';
import assert from 'node:assert/strict';
import {FootPlacement,fitContacts,stableFacing,attackWeight,upperBodyLean,pivotPoint,pivotOffset,type Point} from '../apps/client/src/foot-placement.ts';
import {heroModels} from '../apps/client/src/hero-model.ts';
const spriteScale=106/384;
const centers={berserker:85,ranger:67,elementalist:84} as const;
test('contact anchors survive 8 headings, 90 degree turns, stopping and 30/60/120 Hz',()=>{
 for(const kind of Object.keys(heroModels) as (keyof typeof heroModels)[]){
  const {legs}=heroModels[kind];
  const neutral=legs.map(l=>({x:(l.end[0]-centers[kind])*spriteScale,y:(l.end[1]-384)*spriteScale}));
  for(const scale of [.82,1])for(const fps of [30,60,120])for(const speed of [190,262])for(let direction=0;direction<8;direction++){
   const gait=new FootPlacement(neutral);
   let root={x:200,y:180},face=1,prevFace=1;
   let previous:({planted:boolean}&Point)[]|undefined;
   for(let i=0;i<fps*5;i++){
    const angle=(direction+(i>=fps*2?2:0))*Math.PI/4;
    const v=i<fps*4?speed:0;
    const dx=v/fps*Math.cos(angle),dy=v/fps*Math.sin(angle);
    root={x:root.x+dx,y:root.y+dy};
    face=stableFacing(face,dx,dy);
    const feet=gait.sample(root,1000/fps,face,scale);
    const run=v===262?1:0;
    const fit=fitContacts(legs,feet,spriteScale,v?Math.cos(angle)*face*(1+run):0,v?2.5+run:0);
    assert.ok(feet.some(f=>f.planted));
    const world=feet.map((f,k)=>({x:root.x+(neutral[k].x+f.x)*scale*face,y:root.y+(neutral[k].y+f.y+f.lift)*scale,planted:f.planted}));
    for(let k=0;k<2;k++){
     const f=feet[k],p=fit.targets[k];
     assert.ok([p.x,p.y,p.lift,fit.hipY].every(Number.isFinite));
     if(previous&&face===prevFace&&world[k].planted&&previous[k].planted)assert.ok(Math.hypot(world[k].x-previous[k].x,world[k].y-previous[k].y)<1e-6);
     // Bound visible IK correction separately from ideal contact drift.
     if(f.planted)assert.ok(Math.hypot(f.x-p.x,f.y-p.y)*scale<3);
    }
    if(i===fps*5-1)assert.ok(feet.every(f=>f.planted&&Math.hypot(f.x,f.y)<2.3));
    previous=world;prevFace=face;
   }
  }
 }
});
test('discontinuous movement and reduced motion reset anchors instead of dragging old feet',()=>{
 const g=new FootPlacement([{x:-9,y:-7},{x:9,y:-7}]);
 const neutral=[{x:0,y:0,lift:0,planted:true},{x:0,y:0,lift:0,planted:true}];
 g.sample({x:0,y:0},16,1,1);
 g.sample({x:5,y:0},16,1,1);
 assert.deepEqual(g.sample({x:100,y:0},16,1,1),neutral);
 assert.deepEqual(g.sample({x:103,y:0},16,-1,1,false),neutral);
 assert.deepEqual(g.sample({x:104,y:0},150,-1,1),neutral);
});
test('near vertical motion does not repeatedly flip the sprite',()=>{
 assert.equal(stableFacing(-1,.1,1),-1);
 assert.equal(stableFacing(1,-.1,1),1);
 assert.equal(stableFacing(1,-1,0),-1);
 assert.equal(stableFacing(-1,1,0),1);
 assert.equal(stableFacing(-1,0,0),-1);
});
test('attack weight anticipates, drives and recovers without moving roots',()=>{
 for(const heavy of [false,true])for(const ranged of [false,true]){
  assert.deepEqual(attackWeight(0,0,false,heavy,ranged),{x:0,y:0});
  assert.ok(attackWeight(1,0,false,heavy,ranged).x<0);
  assert.ok(attackWeight(0,1,false,heavy,ranged).x>0);
  assert.ok(attackWeight(0,0,true,heavy,ranged).y>0);
 }
});

test('shared pelvis preserves both reachable feet before applying clipping',()=>{
 for(const kind of Object.keys(heroModels) as (keyof typeof heroModels)[]){
  const {legs}=heroModels[kind];
  const foot=[{x:12,y:7,lift:0,planted:true},{x:-12,y:-7,lift:2,planted:false}];
  const result=fitContacts(legs,foot,spriteScale,2,3);
  assert.ok(result.hipY<=16&&Math.abs(result.hipX)<=12);
  result.targets.forEach((f,i)=>assert.ok(Math.hypot(f.x-foot[i].x,f.y-foot[i].y)<1e-6));
 }
});
test('rapid reversal, repeated acceleration and attack stay within bounded stance correction',()=>{
 for(const kind of Object.keys(heroModels) as (keyof typeof heroModels)[]){
  const {legs}=heroModels[kind];
  const neutral=legs.map(l=>({x:(l.end[0]-centers[kind])*spriteScale,y:(l.end[1]-384)*spriteScale}));
  for(const scale of [.82,1])for(const fps of [30,60,120])for(const speed of [190,262])for(let direction=0;direction<8;direction++)for(const scenario of [0,1,2,3]){
   const gait=new FootPlacement(neutral);
   let root={x:200,y:180},face=1;
   for(let i=0;i<fps*5;i++){
    const angle=(direction+(scenario===0?(i>=fps*2?4:0):scenario===1?Math.floor(i/(fps*.3))*2:scenario===2?Math.floor(i/(fps*.17))*4:0))*Math.PI/4;
    let v=i<fps*4?speed:0;
    if(scenario===3&&i<fps*4)v*=Math.min(1,(i%(fps*.6))/(fps*.12));
    const dx=v/fps*Math.cos(angle),dy=v/fps*Math.sin(angle);
    root={x:root.x+dx,y:root.y+dy};face=stableFacing(face,dx,dy);
    const feet=gait.sample(root,1000/fps,face,scale),run=v===262?1:0;
    const w=attackWeight(Math.max(0,Math.sin(i/fps*13)),Math.max(0,Math.cos(i/fps*13)),false,true,false);
    const pose=fitContacts(legs,feet,spriteScale,(v?Math.cos(angle)*face*(1+run):0)+w.x,(v?2.5+run:0)+w.y);
    assert.ok(feet.some(f=>f.planted));
    feet.forEach((f,k)=>{
     const p=pose.targets[k];
     assert.ok([p.x,p.y,p.lift,pose.hipY].every(Number.isFinite));
     if(f.planted)assert.ok(Math.hypot(f.x-p.x,f.y-p.y)*scale<2);
    });
   }
  }
 }
});
test('upper pivot keeps pelvis fixed and preserves transformed weapon-grip length',()=>{
 for(let i=0;i<1000;i++){
  const a=upperBodyLean(Math.cos(i),Math.sin(i),1,i%2,Math.max(0,Math.sin(i)),Math.max(0,Math.cos(i)),i%3===0,i%2===0);
  const pivot={x:3,y:-48},point={x:17,y:-67},q=pivotPoint(point,pivot,a),fix=pivotPoint(pivot,pivot,a),offset=pivotOffset(pivot,a);
  assert.ok(Math.abs(a)<=.12&&Number.isFinite(a));
  assert.ok(Math.hypot(fix.x-pivot.x,fix.y-pivot.y)<1e-9);
  assert.ok(Math.abs(Math.hypot(q.x-pivot.x,q.y-pivot.y)-Math.hypot(point.x-pivot.x,point.y-pivot.y))<1e-9);
  assert.ok(Math.hypot(q.x-(offset.x+point.x*Math.cos(a)-point.y*Math.sin(a)),q.y-(offset.y+point.x*Math.sin(a)+point.y*Math.cos(a)))<1e-9);
 }
 assert.equal(upperBodyLean(0,0,0,0),0);
});
