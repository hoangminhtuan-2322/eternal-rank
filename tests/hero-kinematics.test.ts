import test from 'node:test';
import assert from 'node:assert/strict';
import {attackHands, footCycle, groundedGait, GAIT_LENGTH, solveLimb, strikeMotion} from '../apps/client/src/hero-kinematics.ts';
import {heroModels} from '../apps/client/src/hero-model.ts';

test('stance foot stays on the ground while the advancing foot lifts', () => {
 for(const running of [0,1]){
  const at=GAIT_LENGTH*.3;
  assert.equal(footCycle(at,0,1,running).lift,0);
  assert.ok(footCycle(at,.5,1,running).lift>0);
  assert.deepEqual(footCycle(at,.5,0,running),{advance:0,lift:0});
  assert.deepEqual(footCycle(0,0,1,running),footCycle(GAIT_LENGTH,0,1,running));
 }
});

test('authored limbs keep joint lengths and settle into the original stance', () => {
 const near=(actual:number,expected:number)=>assert.ok(Math.abs(actual-expected)<1e-6,[actual,expected].join(' vs '));
 for(const {arms,legs} of Object.values(heroModels)){
  for(const {start,joint,end} of [...arms,...legs]){
   const neutral=solveLimb(start,joint,end,{x:end[0],y:end[1]});
   near(neutral.x,joint[0]);near(neutral.y,joint[1]);
   for(const target of [{x:end[0]+28,y:end[1]-19},{x:end[0]-91,y:end[1]+100},{x:start[0],y:start[1]}]){
    const pose=solveLimb(start,joint,end,target);
    assert.ok(Object.values(pose).every(Number.isFinite));
    near(Math.hypot(pose.x-start[0],pose.y-start[1]),Math.hypot(joint[0]-start[0],joint[1]-start[1]));
    near(Math.hypot(pose.tipX-pose.x,pose.tipY-pose.y),Math.hypot(end[0]-joint[0],end[1]-joint[1]));
   }
  }
 }
});

test('attack draws back, drives and recovers with distinct melee and ranged grips', () => {
 const start=strikeMotion(0,false,false,false);
 assert.deepEqual(start,{draw:0,drive:0});
 assert.ok(strikeMotion(48,false,false,false).draw>.99);
 assert.ok(strikeMotion(137,false,false,false).drive>.99);
 assert.deepEqual(strikeMotion(430,false,false,false),start);
 assert.ok(attackHands('sword',48,false,false)[1].x<0);
 assert.ok(attackHands('sword',137,false,false)[1].x>0);
 assert.ok(attackHands('bow',120,false,false)[0].x<attackHands('greatsword',172,false,false)[0].x);
 assert.ok(attackHands('sword',430,false,true)[1].y<0);
});

test('ground-relative stance does not slide and the swing joins without a velocity jump', () => {
 const offset=0;
 for(const running of [0,1]){
  const toeOff=GAIT_LENGTH*(.60-running*.06);
  const position=(travel:number)=>travel+footCycle(travel,offset,1,running).advance;
  assert.ok(Math.abs(position(2)-position(toeOff-2))<1e-9);
  for(const edge of [toeOff,GAIT_LENGTH]){
   const before=footCycle(edge-.01,offset,1,running);
   const after=footCycle(edge+.01,offset,1,running);
   assert.ok(Math.abs(after.advance-before.advance+.02)<1e-5);
   assert.ok(Math.abs(after.lift-before.lift)<1e-5);
  }
 }
});

test('painted gait remains reachable and bounded in all eight directions',()=>{
 const scale=106/384;
 for(const {legs} of Object.values(heroModels))
 for(const worldScale of [.82,1])
 for(const running of [0,.5,1])
 for(const blend of [0,.25,.75,1])
 for(let direction=0;direction<8;direction++){
  const x=Math.cos(direction*Math.PI/4),y=Math.sin(direction*Math.PI/4);
  for(let phase=0;phase<=92;phase++){
   const pose=groundedGait(legs,phase,blend,running,x,y,scale,worldScale);
   assert.ok(Number.isFinite(pose.hipX)&&pose.hipY>=0&&pose.hipY<=12*blend+1e-8);
   legs.forEach((leg,i)=>{
    const target=pose.targets[i];
    const requested={x:leg.end[0]+(target.x-pose.hipX)/scale,y:leg.end[1]+(target.y-pose.hipY)/scale};
    const actual=solveLimb(leg.start,leg.joint,leg.end,requested);
    assert.ok(Math.hypot(actual.tipX-requested.x,actual.tipY-requested.y)<1e-5);
    if(blend===0)assert.ok(Math.hypot(target.x,target.y)<1e-6);
   });
  }
 }
});
test('arm and leg swing are opposed and cyclic pose is continuous',()=>{
 for(const {legs} of Object.values(heroModels)){
  const pose=(d:number)=>groundedGait(legs,d,1,0,1,0,106/384);
  assert.ok(pose(0).targets[0].x>0&&pose(0).armX<0);
  assert.ok(pose(GAIT_LENGTH/2).targets[0].x<0&&pose(GAIT_LENGTH/2).armX>0);
  for(let i=0;i<2;i++){
   assert.ok(Math.hypot(pose(0).targets[i].x-pose(GAIT_LENGTH).targets[i].x,pose(0).targets[i].y-pose(GAIT_LENGTH).targets[i].y)<1e-8);
  }
 }
});
