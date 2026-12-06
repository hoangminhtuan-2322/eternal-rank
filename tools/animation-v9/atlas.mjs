import {drawPose,HEADINGS,ACTIONS,CLASSES} from '../animation-v8/art.mjs';
export const frameCounts={idle:1,walk:12,run:12,turn:13,attack:13,dodge:13};
export const frameName=(heading,action,index)=>`${heading}/${action}/${String(index).padStart(2,'0')}`;
const make=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
const pow2=n=>2**Math.ceil(Math.log2(Math.max(1,n)));
export async function buildAtlas(kind,action,maxSize=1024){
 if(!CLASSES.includes(kind)||!ACTIONS.includes(action)||![512,1024,2048].includes(maxSize))throw Error('Invalid atlas request');
 const size=160,anchor={x:80,y:132},count=frameCounts[action],frames=[];
 const hi=make(size*2,size*2),lo=make(size,size),h=hi.getContext('2d'),l=lo.getContext('2d',{willReadFrequently:true});
 for(const heading of HEADINGS)for(let i=0;i<count;i++){
  const phase=count===1?0:action==='walk'||action==='run'?i/count:i/(count-1);
  h.clearRect(0,0,size*2,size*2);drawPose(h,kind,heading,action,phase,anchor.x*2,anchor.y*2,2.1);
  l.clearRect(0,0,size,size);l.imageSmoothingEnabled=true;l.imageSmoothingQuality='high';l.drawImage(hi,0,0,size,size);
  const data=l.getImageData(0,0,size,size).data;let x0=size,y0=size,x1=-1,y1=-1;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(data[(y*size+x)*4+3]){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}
  if(x1<0||x0===0||y0===0||x1===size-1||y1===size-1)throw Error(`Empty or clipped ${kind}/${frameName(heading,action,i)}`);
  const w=x1-x0+1,hh=y1-y0+1,image=make(w,hh);image.getContext('2d').drawImage(lo,x0,y0,w,hh,0,0,w,hh);
  frames.push({name:frameName(heading,action,i),x0,y0,w,h:hh,image});
 }
 const pages=[];let page;
 const fresh=()=>({canvas:make(maxSize,maxSize),x:0,y:0,row:0,usedW:0,usedH:0,frames:{}});
 page=fresh();pages.push(page);
 for(const f of frames.sort((a,b)=>b.h-a.h||b.w-a.w||a.name.localeCompare(b.name))){
  const w=f.w+4,h=f.h+4;if(w>maxSize||h>maxSize)throw Error('Oversize frame');
  if(page.x+w>maxSize){page.y+=page.row;page.x=0;page.row=0;}
  if(page.y+h>maxSize){page=fresh();pages.push(page);}
  const x=page.x+2,y=page.y+2;page.canvas.getContext('2d').drawImage(f.image,x,y);
  page.frames[f.name]={frame:{x,y,w:f.w,h:f.h},rotated:false,trimmed:true,spriteSourceSize:{x:f.x0,y:f.y0,w:f.w,h:f.h},sourceSize:{w:size,h:size},pivot:{x:anchor.x/size,y:anchor.y/size}};
  page.x+=w;page.row=Math.max(page.row,h);page.usedW=Math.max(page.usedW,page.x);page.usedH=Math.max(page.usedH,page.y+page.row);
 }
 return pages.map((p,i)=>{
  const w=pow2(p.usedW),h=pow2(p.usedH),out=make(w,h);out.getContext('2d').drawImage(p.canvas,0,0);
  const name=`${kind}-${action}-${i}`,image=out.toDataURL('image/png').split(',')[1];
  return {name,image,json:{frames:p.frames,meta:{app:'EXTERNAL RANK atlas exporter',version:'1',image:name+'.png',format:'RGBA8888',size:{w,h},scale:'1'}},decodedBytes:w*h*4};
 });
}
