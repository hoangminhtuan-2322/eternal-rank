import {createHash} from 'node:crypto';
import {inflateSync} from 'node:zlib';
import {readFile,realpath,stat} from 'node:fs/promises';
import {resolve,relative,isAbsolute,sep} from 'node:path';
import {CLASSES,HEADINGS,validatePaintedRigPack} from './painted-rig-contract.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const signature=Buffer.from([137,80,78,71,13,10,26,10]);
const limit=2*1024*1024;
const fail=m=>{throw Error(m);};
export function crc32(b){let c=0xffffffff;for(const x of b){c^=x;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
const paeth=(a,b,c)=>{const p=a+b-c,x=Math.abs(p-a),y=Math.abs(p-b),z=Math.abs(p-c);return x<=y&&x<=z?a:y<=z?b:c;};
// Deliberately narrow authoring format: static, non-interlaced 8-bit RGBA PNG.
export function decodePaintedPNG(b){
 if(!Buffer.isBuffer(b)||b.length>limit||!b.subarray(0,8).equals(signature))fail('Invalid PNG signature/size');
 let pos=8,w=0,h=0,ended=false,closed=false;const data=[];
 while(pos<b.length){
  if(pos+12>b.length)fail('Truncated chunk');
  const n=b.readUInt32BE(pos),type=b.toString('ascii',pos+4,pos+8),end=pos+12+n;
  if(end>b.length||!/^[A-Za-z]{4}$/.test(type)||crc32(b.subarray(pos+4,end-4))!==b.readUInt32BE(end-4))fail('Invalid PNG chunk/CRC');
  const d=b.subarray(pos+8,end-4);
  if(!w&&type!=='IHDR')fail('Missing IHDR');
  if(type==='IHDR'){
   if(w||pos!==8||n!==13)fail('Invalid IHDR');
   w=d.readUInt32BE(0);h=d.readUInt32BE(4);
   if(w<64||w>512||h!==384||d[8]!==8||d[9]!==6||d[10]||d[11]||d[12])fail('Unsupported PNG format');
  }else if(type==='IDAT'){if(closed)fail('Nonconsecutive IDAT');data.push(d);}
  else if(type==='IEND'){if(n||!data.length||end!==b.length)fail('Invalid IEND');ended=true;break;}
  else {if(data.length)closed=true;if(['acTL','fcTL','fdAT','tRNS'].includes(type)||type[0]===type[0].toUpperCase())fail('Unsupported PNG chunk');}
  pos=end;
 }
 if(!ended)fail('Missing IEND');
 const stride=w*4,expected=(stride+1)*h,raw=inflateSync(Buffer.concat(data),{maxOutputLength:expected});
 if(raw.length!==expected)fail('Wrong decoded length');
 const pixels=Buffer.alloc(stride*h);
 for(let y=0;y<h;y++){
  const filter=raw[y*(stride+1)];if(filter>4)fail('Invalid PNG filter');
  for(let x=0;x<stride;x++){
   const i=y*stride+x,a=x>=4?pixels[i-4]:0,c=y&&x>=4?pixels[i-stride-4]:0,up=y?pixels[i-stride]:0;
   pixels[i]=(raw[y*(stride+1)+1+x]+[0,a,up,Math.floor((a+up)/2),paeth(a,up,c)][filter])&255;
  }
 }
 return {width:w,height:h,pixels};
}
export function inspectPixels({width:w,height:h,pixels}){
 let left=w,right=-1,top=h,bottom=-1,visible=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(pixels[(y*w+x)*4+3]){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);visible++;}
 if(!visible||left===0||top===0||right===w-1||bottom===h-1||bottom-top+1<h*.6||visible<w*h*.03)fail('Empty, clipped, or insufficient transparent artwork');
 const cw=right-left+1,ch=bottom-top+1,normal=Buffer.alloc(cw*ch*4),mirror=Buffer.alloc(normal.length);
 for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){
  const i=((top+y)*w+left+x)*4;if(!pixels[i+3])continue;
  pixels.copy(normal,(y*cw+x)*4,i,i+4);pixels.copy(mirror,(y*cw+cw-1-x)*4,i,i+4);
 }
 const prefix=Buffer.from(cw+'x'+ch+':');
 return {bounds:{left,top,right,bottom},visible,normal:sha(Buffer.concat([prefix,normal])),mirror:sha(Buffer.concat([prefix,mirror]))};
}
export async function verifyPaintedAssets(directory,pack){
 const summary=validatePaintedRigPack(pack),root=await realpath(directory),seen=new Map(),views=[];
 for(const kind of CLASSES)for(const heading of HEADINGS){
  const v=pack.classes[kind][heading],id=kind+'/'+heading,s=v.source;
  if(!s||!['original','generated','licensed'].includes(s.kind)||!['creator','license','reference'].every(k=>typeof s[k]==='string'&&s[k].trim().length>0))fail(id+': missing declared provenance');
  const path=await realpath(resolve(root,v.image)),rel=relative(root,path);
  if(isAbsolute(rel)||rel==='..'||rel.startsWith('..'+sep))fail(id+': asset outside pack');
  const info=await stat(path);if(!info.isFile()||info.size>limit)fail(id+': invalid file size/type');
  const bytes=await readFile(path);if(bytes.length>limit||sha(bytes)!==v.sha256)fail(id+': SHA256 mismatch');
  const image=decodePaintedPNG(bytes);if(image.width!==v.width||image.height!==v.height)fail(id+': dimension mismatch');
  const p=inspectPixels(image);
  if(seen.has(p.normal)||seen.has(p.mirror))fail(id+': duplicate or exact mirrored artwork of '+(seen.get(p.normal)??seen.get(p.mirror)));
  seen.set(p.normal,id);views.push({id,bytes:bytes.length,sha256:v.sha256,bounds:p.bounds,visible:p.visible});
 }
 return {...summary,records:views,visualReviewRequired:true,provenanceReviewRequired:true};
}
