import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {deflateSync} from 'node:zlib';
import {mkdtemp,mkdir,writeFile,rm,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {CLASSES,HEADINGS} from './painted-rig-contract.mjs';
import {crc32,decodePaintedPNG,inspectPixels,verifyPaintedAssets} from './painted-asset-gate.mjs';
import {planPaintedHandoff} from './painted-handoff.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const chunk=(type,data)=>{const body=Buffer.concat([Buffer.from(type),data]),head=Buffer.alloc(4),tail=Buffer.alloc(4);head.writeUInt32BE(data.length);tail.writeUInt32BE(crc32(body));return Buffer.concat([head,body,tail]);};
function png(id=1,mirror=false,filter=0){
 const w=96,h=384,stride=w*4,raw=Buffer.alloc((stride+1)*h),pixels=Buffer.alloc(stride*h),ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(w);ihdr.writeUInt32BE(h,4);ihdr[8]=8;ihdr[9]=6;
 for(let y=20;y<360;y++)for(let x=14;x<(y<180?60:75);x++){const i=(y*w+(mirror?w-1-x:x))*4;pixels.set([id,120,180,255],i);}
 const paeth=(a,b,c)=>{const p=a+b-c,x=Math.abs(p-a),y=Math.abs(p-b),z=Math.abs(p-c);return x<=y&&x<=z?a:y<=z?b:c;};
 for(let y=0;y<h;y++){raw[y*(stride+1)]=filter;for(let x=0;x<stride;x++){const i=y*stride+x,a=x>=4?pixels[i-4]:0,b=y?pixels[i-stride]:0,c=y&&x>=4?pixels[i-stride-4]:0;raw[y*(stride+1)+1+x]=(pixels[i]-[0,a,b,Math.floor((a+b)/2),paeth(a,b,c)][filter])&255;}}
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
}
const limb=x=>({start:[x,200],joint:[x,270],end:[x,340],outline:[[x-4,200],[x+4,200],[x+4,345],[x-4,345]]});
const view=(kind,h,b)=>({image:`painted-v10/${kind}/${h}.png`,width:96,height:384,root:[48,384],sha256:sha(b),source:{kind:'original',creator:'synthetic test',license:'test fixture',reference:'generated in test'},arms:{left:limb(30),right:limb(65)},legs:{left:limb(30),right:limb(65)}});
async function fixture(fn){const dir=await mkdtemp(join(tmpdir(),'painted-gate-'));try{let id=0;const pack={version:1,style:'painted',classes:{}};for(const k of CLASSES){pack.classes[k]={};for(const h of HEADINGS){const b=png(++id),v=view(k,h,b);pack.classes[k][h]=v;const file=join(dir,v.image);await mkdir(dirname(file),{recursive:true});await writeFile(file,b);}}return await fn(dir,pack);}finally{await rm(dir,{recursive:true,force:true});}}
test('PNG filters 0-4 reconstruct identical pixels; CRC rejects corruption',()=>{const normal=decodePaintedPNG(png());for(let i=1;i<5;i++)assert.deepEqual(decodePaintedPNG(png(1,false,i)),normal);const b=png();b[40]^=1;assert.throws(()=>decodePaintedPNG(b),/CRC/);assert.throws(()=>decodePaintedPNG(png().subarray(0,-12)),/IEND/);});
test('alpha bounds reject empty, opaque or clipped images; transparent RGB is ignored',()=>{const img=decodePaintedPNG(png()),p=inspectPixels(img);img.pixels[0]=255;assert.equal(inspectPixels(img).normal,p.normal);img.pixels[3]=1;assert.throws(()=>inspectPixels(img),/clipped/);img.pixels.fill(0);assert.throws(()=>inspectPixels(img),/Empty/);img.pixels.fill(255);assert.throws(()=>inspectPixels(img),/clipped/);});
test('24 real synthetic PNG files validate with byte hashes and declared provenance',()=>fixture(async(dir,pack)=>{const result=await verifyPaintedAssets(dir,pack);assert.equal(result.views,24);assert.equal(result.records.length,24);assert.equal(result.visualReviewRequired,true);assert.equal(result.provenanceReviewRequired,true);}));
test('reject wrong hash, missing provenance, exact mirror and re-encoded duplicate',()=>fixture(async(dir,pack)=>{const v=pack.classes.berserker.N,b=png(5);await writeFile(join(dir,v.image),b);const hash=v.sha256;v.sha256='f'.repeat(64);await assert.rejects(verifyPaintedAssets(dir,pack),/SHA256/);v.sha256=hash;const source=v.source;delete v.source;await assert.rejects(verifyPaintedAssets(dir,pack),/provenance/);v.source=source;for(const dup of [png(1,true),png(1,false,4)]){v.sha256=sha(dup);await writeFile(join(dir,v.image),dup);await assert.rejects(verifyPaintedAssets(dir,pack),/duplicate or exact mirrored/);}}));
test('reject missing file and symlink escape',()=>fixture(async(dir,pack)=>{const path=join(dir,pack.classes.berserker.S.image);await rm(path);await assert.rejects(verifyPaintedAssets(dir,pack),/ENOENT/);await symlink('/etc/hosts',path);await assert.rejects(verifyPaintedAssets(dir,pack),/outside pack/);}));
test('handoff keeps anatomical identities and anchors, defers unreachable or airborne poses',()=>{const v=view('ranger','N',png()),root=[800,650],s=106/384;const c={left:{id:3,planted:true,anchor:[800+(30-48)*s,650+(340-384)*s],lift:0},right:{id:4,planted:false,anchor:[800+(65-48)*s,650+(340-384)*s],lift:2}};const before=structuredClone(c),p=planPaintedHandoff(v,root,c);assert.equal(p.accepted,true);assert.deepEqual(c,before);assert.deepEqual(p.targets.left.anchor,c.left.anchor);assert.equal(p.targets.right.id,4);assert.ok(Math.abs(p.targets.left.offset[0])<1e-10);c.right.anchor=[1000,1000];assert.deepEqual(planPaintedHandoff(v,root,c),{accepted:false,reason:'unreachable'});c.right.anchor=before.right.anchor;c.left.planted=false;assert.deepEqual(planPaintedHandoff(v,root,c),{accepted:false,reason:'no-support'});c.right.id=3;assert.throws(()=>planPaintedHandoff(v,root,c),/anatomical/);});
