import test from 'node:test';
import assert from 'node:assert/strict';
import {FootPlacement,fitContacts,stableFacing,attackWeight,type Point} from '../apps/client/src/foot-placement.ts';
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
