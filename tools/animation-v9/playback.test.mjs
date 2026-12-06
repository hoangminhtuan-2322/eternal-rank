import test from 'node:test';
import assert from 'node:assert/strict';
import {DirectionalPlayback,localDirectionalEnabled,resolveDirectional} from '../../apps/client/src/directional-playback.ts';
import {actionLoadPlan,indexAction,headings} from '../../apps/client/src/directional-atlas.ts';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
const dir=process.env.ER_ATLAS_DIR;
const read=name=>JSON.parse(readFileSync(resolve(dir,name),'utf8'));
const manifest=read('manifest.json');
const sample={dx:0,dy:0,travel:0,running:false,scale:1,reduced:false};
test('local flag never enables public or preview domain',()=>{
 for(const host of ['localhost','127.0.0.1','[::1]'])assert.equal(localDirectionalEnabled('1',host),true);
 for(const host of ['external-rank.onrender.com','localhost.example.org','192.168.0.10',''])assert.equal(localDirectionalEnabled('1',host),false);
 for(const flag of [undefined,'0',true,1,'true'])assert.equal(localDirectionalEnabled(flag,'localhost'),false);
});
test('direction, movement distance and arena scale drive atlas playback',()=>{
 const p=new DirectionalPlayback();
 assert.deepEqual(p.sample(sample),{heading:'S',action:'idle',phase:0});
 for(let i=0;i<8;i++){
  const angle=i*Math.PI/4,q=p.sample({...sample,dx:Math.sin(angle),dy:Math.cos(angle),travel:1});
  assert.equal(q.heading,headings[i]);assert.equal(q.action,'walk');
 }
 const a=new DirectionalPlayback(),b=new DirectionalPlayback();
 const x=a.sample({...sample,dx:1,travel:8.4,running:true});
 const y=b.sample({...sample,dx:1,travel:8.4*.82,running:true,scale:.82});
 assert.equal(x.action,'run');assert.ok(Math.abs(x.phase-y.phase)<1e-12);
 assert.equal(a.sample({...sample,travel:0}).heading,'E');
});
test('dodge takes priority and unsupported visual states fall back',()=>{
 const p=new DirectionalPlayback();
 assert.equal(p.sample({...sample,attack:.4,dodge:.2}).action,'dodge');
 assert.equal(p.sample({...sample,attack:.4}).action,'attack');
 for(const patch of [{guard:true},{reduced:true},{allowed:false},{reset:true},{scale:0},{travel:NaN}])assert.equal(p.sample({...sample,...patch}),undefined);
 assert.deepEqual(p.sample(sample),{heading:'S',action:'idle',phase:0});
});
test('real exported atlas resolves each action and missing assets fail closed',()=>{
 for(const kind of ['berserker','ranger','elementalist']){
  const index=new Map();
  for(const action of ['idle','walk','run','attack','dodge']){
   const plan=actionLoadPlan(manifest,kind,action,'/directional-v9');
   index.set(action,indexAction(plan,action,Object.fromEntries(plan.map(p=>[p.key,read(p.page.name+'.json')]))));
  }
  for(const heading of headings)for(const action of index.keys())for(const phase of [0,.25,.5,.75,1]){
   const frame=resolveDirectional(index,{heading,action,phase});
   assert.ok(frame);assert.deepEqual(frame.origin,{x:.5,y:.825});
  }
  assert.equal(resolveDirectional(index,{heading:'S',action:'turn',phase:.5}),undefined);
  assert.equal(resolveDirectional(index,undefined),undefined);
 }
});
