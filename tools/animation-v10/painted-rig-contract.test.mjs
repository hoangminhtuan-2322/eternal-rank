import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {CLASSES,HEADINGS,validatePaintedRigPack,contactOffset} from './painted-rig-contract.mjs';
const limb=(x,y)=>({start:[x,y],joint:[x+3,y+40],end:[x+1,y+80],outline:[[x-5,y],[x+8,y],[x+8,y+85],[x-5,y+85]]});
const fixture=()=>({version:1,style:'painted',classes:Object.fromEntries(CLASSES.map(kind=>[kind,Object.fromEntries(HEADINGS.map((h,i)=>[h,{image:`painted-v10/${kind}/${h}.png`,width:192,height:384,root:[96,384],sha256:createHash('sha256').update(kind+'/'+h).digest('hex'),arms:{left:limb(55,90),right:limb(125,90)},legs:{left:limb(70+i,260),right:limb(110-i,260)}}]))]))});
test('complete 3-class eight-heading pack validates 24 unique view records',()=>{
 assert.deepEqual(validatePaintedRigPack(fixture()),{classes:3,headings:8,views:24});
});
test('reject missing heading, copied digest, wrong artwork convention and invalid size',()=>{
 for(const mutate of [p=>delete p.classes.ranger.N,p=>p.classes.ranger.N.sha256=p.classes.ranger.S.sha256,p=>p.classes.ranger.N.image='../N.png',p=>p.classes.ranger.N.width=NaN,p=>p.style='low-poly']){const p=fixture();mutate(p);assert.throws(()=>validatePaintedRigPack(p));}
});
test('reject malformed or missing anatomy and degenerate outlines',()=>{
 for(const mutate of [v=>delete v.legs.left,v=>v.legs.left.end=v.legs.left.joint,v=>v.arms.right.outline=[[1,1],[2,2],[3,3]],v=>v.root=[999,384],v=>v.legs.right.joint=[110,100]]){const p=fixture();mutate(p.classes.ranger.N);assert.throws(()=>validatePaintedRigPack(p));}
});
test('projection preserves the same desired world support point through all 24 views and both anatomical feet',()=>{
 const p=fixture(),root=[800,650],anchor=[812.25,653.5];
 for(const kind of CLASSES)for(const h of HEADINGS)for(const side of ['left','right']){
  const v=p.classes[kind][h],f=v.legs[side].end;
  for(const height of [80,106,160])for(const lift of [0,3]){
   const d=contactOffset(v,side,root,anchor,lift,height),s=height/v.height;
   assert.ok(Math.abs(root[0]+(f[0]-v.root[0])*s+d[0]-anchor[0])<1e-10);
   assert.ok(Math.abs(root[1]+(f[1]-v.root[1])*s+d[1]-(anchor[1]-lift))<1e-10);
  }
 }
});
test('invalid contact data cannot be silently projected',()=>{
 const v=fixture().classes.ranger.S;
 for(const args of [[v,'middle',[0,0],[1,1]],[v,'left',[NaN,0],[1,1]],[v,'left',[0,0],[1,1],-1],[v,'left',[0,0],[1,1],0,0]])assert.throws(()=>contactOffset(...args));
});
