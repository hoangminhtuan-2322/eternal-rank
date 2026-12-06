import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {headings,counts,headingFor,frameIndex,actionLoadPlan,indexAction,selectFrame} from '../../apps/client/src/directional-atlas.ts';
const dir=process.env.ER_ATLAS_DIR;
if(!dir)throw Error('Set ER_ATLAS_DIR to the exported complete atlas directory');
const read=n=>JSON.parse(readFileSync(resolve(dir,n),'utf8'));
const m=read('manifest.json');
test('all exported actions resolve exactly and have a bounded load plan',()=>{
 let checked=0;
 for(const kind of ['berserker','ranger','elementalist'])for(const action of Object.keys(counts)){
  const plan=actionLoadPlan(m,kind,action,'/art');
  const atlases=Object.fromEntries(plan.map(e=>[e.key,read(e.page.name+'.json')]));
  const index=indexAction(plan,action,atlases);
  for(const h of headings)for(let i=0;i<counts[action];i++){
   const phase=counts[action]===1?0:action==='walk'||action==='run'?(i+.25)/counts[action]:i/(counts[action]-1);
   assert.ok(selectFrame(index,h,action,phase));checked++;
  }
  assert.ok(plan.reduce((s,x)=>s+x.bytes,0)<=4*1024*1024);
 }
 assert.equal(checked,1536);
});
test('heading hysteresis and action endpoints',()=>{
 assert.equal(headingFor(0,0,'NW'),'NW');assert.equal(headingFor(1,0,'S'),'E');
 assert.equal(headingFor(Math.sin(.4),Math.cos(.4),'S'),'S');
 assert.equal(frameIndex('walk',1),0);assert.equal(frameIndex('run',-.1),10);
 assert.equal(frameIndex('attack',1),12);assert.equal(frameIndex('attack',2),12);
 assert.equal(frameIndex('dodge',-1),0);assert.equal(frameIndex('idle',100),0);
});
test('corrupt and incomplete pages fail closed',()=>{
 const plan=actionLoadPlan(m,'ranger','idle','/art'),a=read(plan[0].page.name+'.json');
 delete a.frames[Object.keys(a.frames)[0]];
 assert.throws(()=>indexAction(plan,'idle',{[plan[0].key]:a}));
 assert.equal(selectFrame(new Map(),'S','idle',0),undefined);
 const bad=structuredClone(m);bad.classes.ranger.idle[0].name='../../secret';
 assert.throws(()=>actionLoadPlan(bad,'ranger','idle','/art'));
});
