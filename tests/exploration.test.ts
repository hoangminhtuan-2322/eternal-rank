import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD,VIEW,obstacles,move,stepWalk,canStand,cameraFor,keyDirection,parseSettings,type Direction} from '../packages/game-core/src/exploration.ts';
const dirs=(...v:Direction[])=>new Set(v);
const distance=(a:{x:number;y:number},b:{x:number;y:number})=>Math.hypot(a.x-b.x,a.y-b.y);
test('spawn is valid and world uses stable collision geometry',()=>{assert.ok(canStand(WORLD.spawn));for(const o of obstacles)assert.equal(canStand(o),false);assert.ok(!canStand({x:NaN,y:100}));});
test('cardinal and diagonal movement same speed',()=>{const a=move(WORLD.spawn,dirs('right'),20),b=move(WORLD.spawn,dirs('right','up'),20);assert.ok(Math.abs(distance(a,WORLD.spawn)-distance(b,WORLD.spawn))<.0001);assert.ok(a.x>WORLD.spawn.x);assert.ok(b.y<WORLD.spawn.y);});
test('invalid delta and opposite keys do not move; long frame capped',()=>{for(const dt of [NaN,-1,Infinity,0])assert.deepEqual(move(WORLD.spawn,dirs('right'),dt),WORLD.spawn);assert.deepEqual(move(WORLD.spawn,dirs('right','left'),30),WORLD.spawn);assert.deepEqual(move(WORLD.spawn,dirs('right'),5000),move(WORLD.spawn,dirs('right'),50));});
test('world edges clamp movement',()=>{const p={x:WORLD.radius,y:100};assert.deepEqual(move(p,dirs('left'),40),p);assert.deepEqual(move({x:WORLD.width-WORLD.radius,y:100},dirs('right'),40),{x:WORLD.width-WORLD.radius,y:100});});
test('collision blocks a pillar and slides tangentially',()=>{const o=obstacles.find(o=>o.kind==='pillar')!;const p={x:o.x-o.r-WORLD.radius,y:o.y};assert.ok(canStand(p));assert.deepEqual(move(p,dirs('right'),50),p);const q=move(p,dirs('right','down'),50);assert.equal(q.x,p.x);assert.ok(q.y>p.y);assert.ok(canStand(q));});
test('camera clamps to world and follows center',()=>{assert.deepEqual(cameraFor({x:0,y:0}),{x:0,y:0});assert.deepEqual(cameraFor({x:WORLD.width,y:WORLD.height}),{x:WORLD.width-VIEW.width,y:WORLD.height-VIEW.height});assert.deepEqual(cameraFor(WORLD.spawn),{x:400,y:410});});
test('key mapping and graphics preferences reject invalid values',()=>{assert.equal(keyDirection('W'),'up');assert.equal(keyDirection('ArrowLeft'),'left');assert.equal(keyDirection('Enter'),undefined);assert.deepEqual(parseSettings({fps:999,quality:'ultra',reduced:'bad'},true),{fps:60,quality:'high',reduced:true});assert.deepEqual(parseSettings({fps:30,quality:'low',reduced:false}),{fps:30,quality:'low',reduced:false});});

test('inertial walk accelerates and brakes within a short distance',()=>{
 let state={position:{...WORLD.spawn} as {x:number;y:number},velocity:{x:0,y:0}};
 state=stepWalk(state,dirs('right'),1000/60);
 assert.ok(state.position.x>WORLD.spawn.x&&state.position.x<WORLD.spawn.x+1);
 assert.ok(state.velocity.x>0&&state.velocity.x<WORLD.speed);
 for(let i=0;i<24;i++)state=stepWalk(state,dirs('right'),1000/60);
 const released=state.position.x;
 for(let i=0;i<14;i++)state=stepWalk(state,dirs(),1000/60);
 assert.ok(state.position.x>released&&state.position.x-released<7);
 assert.equal(state.velocity.x,0);
});
test('steady acceleration is independent of display rate',()=>{
 const at=(hz:number)=>{
  let state={position:{x:800,y:650},velocity:{x:0,y:0}};
  for(let i=0;i<hz/2;i++)state=stepWalk(state,dirs('right','down'),1000/hz);
  return state;
 };
 for(const hz of [30,120]){
  assert.ok(distance(at(hz).position,at(60).position)<1e-6);
  assert.ok(distance(at(hz).velocity,at(60).velocity)<1e-6);
 }
});
test('turning reacts quickly while blocked directions lose stored velocity',()=>{
 const reversed=stepWalk({position:{x:800,y:650},velocity:{x:190,y:0}},dirs('left'),30);
 assert.ok(reversed.velocity.x<0);
 const p={x:720-29-WORLD.radius,y:355};
 const blocked=stepWalk({position:p,velocity:{x:190,y:0}},dirs('right'),45);
 assert.deepEqual(blocked.position,p);
 assert.equal(blocked.velocity.x,0);
 const tangent=stepWalk(blocked,dirs('right','down'),35);
 assert.ok(tangent.position.y>p.y);
 assert.ok(canStand(tangent.position));
});
test('sprinting is faster after startup and keeps normalized diagonal input',()=>{
 const start={position:{x:800,y:650},velocity:{x:0,y:0}};
 const travel=(direction:ReadonlySet<Direction>,running:boolean)=>{
  let state=start;
  for(let i=0;i<30;i++)state=stepWalk(state,direction,1000/60,running);
  return distance(state.position,start.position);
 };
 const walking=travel(dirs('right'),false);
 const running=travel(dirs('down'),true);
 assert.ok(running>walking*1.35&&running<walking*1.4);
 assert.ok(Math.abs(running-travel(dirs('left','down'),true))<1e-6);
});
test('glancing diagonal contacts slide symmetrically without entering pillars',()=>{
 const p={x:679,y:341},q={x:761,y:341};
 const a=stepWalk({position:p,velocity:{x:140,y:140}},dirs('right','down'),50,true);
 const b=stepWalk({position:q,velocity:{x:-140,y:140}},dirs('left','down'),50,true);
 assert.ok(a.position.y>p.y&&b.position.y>q.y);
 assert.ok(canStand(a.position)&&canStand(b.position));
 assert.ok(Math.abs(a.position.x+b.position.x-1440)<1e-6);
 assert.ok(Math.abs(a.position.y-b.position.y)<1e-6);
});
