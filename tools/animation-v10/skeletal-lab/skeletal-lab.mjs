import {createRaster,rasterize} from './mesh-raster.mjs';
import {ProjectedLocomotion} from '../projected-locomotion.mjs';
const heads=['S','SE','E','NE','N','NW','W','SW'], sides=['right','left'], root=[128,374], pitch=Math.PI/7, scale=.53;
const plus=(a,b)=>a.map((v,i)=>v+b[i]), minus=(a,b)=>a.map((v,i)=>v-b[i]), mul=(a,s)=>a.map(v=>v*s), length=a=>Math.hypot(...a), mix=(a,b,t)=>plus(a,mul(minus(b,a),t)), clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
const rot=(p,a)=>[Math.cos(a)*p[0]-Math.sin(a)*p[1],Math.sin(a)*p[0]+Math.cos(a)*p[1]];
const area=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const angle=(a,b)=>Math.atan2(b[1]-a[1],b[0]-a[0]);
export function prepareWarp(src,dst,boot){
 const maps=[0,1].map(i=>{const u=minus(src[i+1],src[i]),v=minus(dst[i+1],dst[i]),a=angle([0,0],u),b=angle([0,0],v),c=Math.cos(a),d=Math.sin(a),e=Math.cos(b),f=Math.sin(b),k=length(v)/length(u),A=e*k*c+f*d,B=f*k*c-e*d,C=e*k*d-f*c,D=f*k*d+e*c;return [A,B,C,D,dst[i][0]-A*src[i][0]-C*src[i][1],dst[i][1]-B*src[i][0]-D*src[i][1]];});
 const width=.48*Math.min(src[1][1]-src[0][1],src[2][1]-src[1][1]);if(!(width>0))throw Error('Invalid registered chain');
 const [dx,dy]=minus(dst[2],src[2]);
 return p=>{const [x,y]=p,a=maps[0],b=maps[1],t=smooth((y-src[1][1]+width)/(2*width)),k=boot?smooth((y-src[2][1]+width)/(2*width)):0;return [(a[0]*x+a[2]*y+a[4])*(1-t)*(1-k)+(b[0]*x+b[2]*y+b[4])*t*(1-k)+(x+dx)*k,(a[1]*x+a[3]*y+a[5])*(1-t)*(1-k)+(b[1]*x+b[3]*y+b[5])*t*(1-k)+(y+dy)*k];};
}
export function warpPoint(p,src,dst,boot){return prepareWarp(src,dst,boot)(p);}

function surface(w=256,h=384){return Object.assign(document.createElement('canvas'),{width:w,height:h});}
function meshFor(images,src,boot){
 const c=surface(),ctx=c.getContext('2d',{willReadFrequently:true});for(const im of images)ctx.drawImage(im,0,0);const a=ctx.getImageData(0,0,256,384).data;let x0=256,x1=0,y0=384,y1=0;
 for(let y=0;y<384;y++)for(let x=0;x<256;x++)if(a[(y*256+x)*4+3]){x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1);}
 if(x1<=x0||y1<=y0)throw Error('Empty limb');x0=Math.max(0,x0-2);x1=Math.min(256,x1+3);y0=Math.max(0,y0-2);y1=Math.min(384,y1+3);
 const axis=(lo,hi,extra)=>[...new Set([lo,hi,...extra.filter(x=>x>lo&&x<hi),...Array.from({length:Math.ceil((hi-lo)/16)},(_,i)=>lo+i*16).filter(x=>x<hi)])].sort((a,b)=>a-b);
 const xs=axis(x0,x1,src.map(p=>p[0])),ys=axis(y0,y1,src.map(p=>p[1])),v=ys.flatMap(y=>xs.map(x=>[x,y])),tris=[];for(let y=0;y<ys.length-1;y++)for(let x=0;x<xs.length-1;x++){const i=y*xs.length+x;tris.push([i,i+1,i+xs.length],[i+1,i+xs.length+1,i+xs.length]);}
 const raster=createRaster(a,256,384),target=surface(),tc=target.getContext('2d');return {texture:c,src,boot,v,tris,bounds:[x0,y0,x1-x0,y1-y0],raster,target,tc,imageData:new ImageData(raster.output,256,384)};
}
function drawTriangle(ctx,mesh,src,dst){
 const [a,b,c]=src,[p,q,r]=dst,den=area(a,b,c);const u=minus(b,a),v=minus(c,a),s=minus(q,p),t=minus(r,p);
 const A=(s[0]*v[1]-t[0]*u[1])/den,B=(s[1]*v[1]-t[1]*u[1])/den,C=(t[0]*u[0]-s[0]*v[0])/den,D=(t[1]*u[0]-s[1]*v[0])/den;
 ctx.save();ctx.beginPath();ctx.moveTo(...p);ctx.lineTo(...q);ctx.lineTo(...r);ctx.closePath();ctx.clip();ctx.transform(A,B,C,D,p[0]-A*a[0]-C*a[1],p[1]-B*a[0]-D*a[1]);const [x,y,w,h]=mesh.bounds;ctx.drawImage(mesh.texture,x,y,w,h,x,y,w,h);ctx.restore();
}
function renderLimb(ctx,mesh,dst,fast=false){
 const q=mesh.v.map(prepareWarp(mesh.src,dst,mesh.boot));if(fast){if(!rasterize(mesh.raster,mesh.v,q,mesh.tris))return false;mesh.tc.putImageData(mesh.imageData,0,0);ctx.drawImage(mesh.target,0,0);return true;}let min=Infinity;for(const t of mesh.tris){const a=t.map(i=>mesh.v[i]),b=t.map(i=>q[i]);min=Math.min(min,area(...b)/area(...a));}
 if(!Number.isFinite(min)||min<=.02)return false;
 // Exact shared triangle vertices; do not deform further or silently render a fold.
 for(const t of mesh.tris)drawTriangle(ctx,mesh,t.map(i=>mesh.v[i]),t.map(i=>q[i]));return true;
}
export async function startLab(load,landmarks){
 const canvas=document.querySelector('#world'),ctx=canvas.getContext('2d'),hud=document.querySelector('#hud');
 const images=Object.fromEntries(await Promise.all(heads.map(async h=>[h,await load('paired/'+h+'.png')]))),original=await load('source-S.png');
 const layers=Object.fromEntries(await Promise.all(['head','torso',...sides.flatMap(s=>['arm-upper','arm-lower','leg-upper','leg-lower','boot'].map(n=>s+'-'+n))].map(async n=>[n,await load('layers/'+n+'.png')])));
 const chain=(part,s)=>['start','joint','end'].map(k=>landmarks[part][s][k]);
 const neutral=Object.fromEntries(sides.map(s=>[s,Object.fromEntries(['hip','knee','foot'].map((k,i)=>[k,minus(chain('legs',s)[i],root)]))]));
 const limbs=Object.fromEntries(sides.flatMap(s=>[['legs',s,['leg-upper','leg-lower','boot'],true],['arms',s,['arm-upper','arm-lower'],false]].map(([part,side,names,boot])=>[part+side,meshFor(names.map(n=>layers[side+'-'+n]),chain(part,side),boot)])));
 const composed=surface(),rc=composed.getContext('2d');let natural=false,independent=false,extras=[],elapsed=0,actorModes=[],fast=false,count=1,mesh=true,head='S',controller=new ProjectedLocomotion(neutral,pitch,true),pose=controller.pose,camera=[0,0],keys=new Set(),last=0,acc=0,gaps=[],draws=[],frames=0,rejected=0,rigFrames=0,folds=0,air=0,stancePairs=0,maxDrift=0,previous=null,lastMode='';
 const headingFor=(h,yaw)=>{const d=yaw-heads.indexOf(h)*Math.PI/4;return Math.abs(Math.atan2(Math.sin(d),Math.cos(d)))>Math.PI/8+Math.PI/36?heads[Math.floor(((yaw%(2*Math.PI)+2*Math.PI)%(2*Math.PI))/(Math.PI/4)+.5)%8]:h;};
 const offsetFor=i=>i===0?[0,0]:[(i%5-2)*215,Math.floor((i-1)/5)*180+160];
 function setupExtras(){extras=independent?Array.from({length:count-1},(_,j)=>{const c=new ProjectedLocomotion(neutral,pitch,true,natural);return {controller:c,pose:c.pose,head:'S',offset:offsetFor(j+1)};}):[];}
 function reset(){keys.clear();controller=new ProjectedLocomotion(neutral,pitch,true,natural);pose=controller.pose;camera=[0,0];head='S';previous=null;acc=0;elapsed=0;setupExtras();}
 function clear(){gaps=[];draws=[];rejected=rigFrames=folds=air=stancePairs=maxDrift=0;previous=null;}
 const screen=(a,b)=>[480+(a-camera[0])*scale,360+(b*Math.sin(pitch)-camera[1])*scale];
 const props=[[-320,-180,35],[-160,100,30],[130,80,32],[270,-200,38],[210,300,45],[-250,320,38]];
 function tree(p){const [x,y]=screen(p[0],p[1]),r=p[2];ctx.fillStyle='#14291e88';ctx.beginPath();ctx.ellipse(x,y,r*.7,r*.23,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#705843';ctx.fillRect(x-5,y-r,10,r);ctx.fillStyle='#456c42';ctx.beginPath();ctx.ellipse(x,y-r*1.25,r,r*.9,0,0,Math.PI*2);ctx.fill();}
 function actor(offset=[0,0],primary=true,actorPose=pose,actorHead=head,index=0){const pose=actorPose,head=actorHead;let mode;const [x,y]=screen(pose.worldRoot[0]+offset[0],pose.worldRoot[1]+offset[1]);ctx.fillStyle='#101d1988';ctx.beginPath();ctx.ellipse(x,y,24,9,0,0,Math.PI*2);ctx.fill();mode=head==='S'?(mesh?(natural?'natural-S':'skeletal-S'):'static-S'):'static-direction';let image=head==='S'?original:images[head],origin=head==='S'?root:[128,360];
  if(mesh&&head==='S'){
   rc.clearRect(0,0,256,384);const legOrder=[...sides].sort((a,b)=>pose.legs[a].foot[2]-pose.legs[b].foot[2]);let ok=true;
   for(const s of legOrder)ok=renderLimb(rc,limbs['legs'+s],['hip','knee','foot'].map(k=>plus(root,pose.legs[s].screen[k])),fast)&&ok;
   const pelvis=pose.pelvis;rc.save();rc.translate(...pelvis);rc.drawImage(layers.torso,0,0);rc.drawImage(layers.head,0,0);rc.restore();
   for(const s of sides){const a=chain('arms',s),r=pose.armSway*(s==='left'?.045:-.045)+pose.shoulder;const dst=a.map(p=>plus(plus(a[0],rot(minus(p,a[0]),r)),pelvis));ok=renderLimb(rc,limbs['arms'+s],dst,fast)&&ok;}
   if(ok){image=composed;if(primary){rigFrames++;if(Object.values(pose.legs).every(l=>!l.planted&&l.lift>0))air++;for(const s of sides){const a=pose.legs[s],b=previous?.legs[s];if(a.planted&&b?.planted&&a.step===b.step){stancePairs++;maxDrift=Math.max(maxDrift,length(minus(a.worldFoot,b.worldFoot)));}}previous=pose;}}else{folds++;mode='static-fold-fallback';if(primary)previous=null;}
  }else if(primary)previous=null;
  actorModes[index]=mode;if(primary)lastMode=mode;
  ctx.drawImage(image,x-origin[0]*scale,y-origin[1]*scale,256*scale,384*scale);
  ctx.fillStyle='#e5e7c9';ctx.font='12px system-ui';ctx.textAlign='center';ctx.fillText(head+' · '+mode,x,y-210);
 }
 function render(){actorModes=[];ctx.fillStyle='#344a38';ctx.fillRect(0,0,960,640);const [x,y]=screen(0,0);ctx.fillStyle='#796d51';ctx.fillRect(x-44,0,88,640);ctx.strokeStyle='#d7ddbb19';for(let i=-900;i<=900;i+=80){const [a,b]=screen(i,i);ctx.beginPath();ctx.moveTo(a,0);ctx.lineTo(a,640);ctx.moveTo(0,b);ctx.lineTo(960,b);ctx.stroke();}for(const p of [...props.map(p=>({z:p[1],draw:()=>tree(p)})),...Array.from({length:count},(_,i)=>{const e=i>0?extras[i-1]:null,offset=e?.offset??offsetFor(i),p=e?.pose??pose,h=e?.head??head;return {z:p.worldRoot[1]+offset[1],draw:()=>actor(offset,i===0,p,h,i)};})].sort((a,b)=>a.z-b.z))p.draw();}
 const input=()=>[Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft')),Number(keys.has('s')||keys.has('arrowdown'))-Number(keys.has('w')||keys.has('arrowup'))];
 function tick(dt){const d=input();pose=controller.advance(dt,d,keys.has('shift'));rejected+=pose.rejected;if(length(d)||natural)head=headingFor(head,pose.yaw);elapsed+=dt;for(let i=0;i<extras.length;i++){const e=extras[i],phase=(elapsed+i*.17)%4,dir=phase<1.5?[0,1]:phase<2.5?[0,1]:phase<3.2?[0,0]:[0,-1];e.pose=e.controller.advance(dt,dir,phase>=1.5&&phase<2.5);rejected+=e.pose.rejected;e.head=headingFor(e.head,e.pose.yaw);}camera=mix(camera,pose.root,1-Math.exp(-dt/.14));}
 const p95=a=>[...a].sort((a,b)=>a-b)[Math.max(0,Math.ceil(a.length*.95)-1)]||0;
 const snapshot=()=>({head,mode:lastMode,mesh,fast,count,natural,independent,actorModes:[...actorModes],actors:[{head,root:pose.worldRoot,speed:pose.speed},...extras.map(e=>({head:e.head,root:e.pose.worldRoot,speed:e.pose.speed}))],root:pose.worldRoot,speed:pose.speed,run:pose.run,feet:pose.legs,camera,frames,samples:gaps.length,fps:gaps.length?1000*gaps.length/gaps.reduce((a,b)=>a+b,0):0,p95:p95(gaps),drawP95:p95(draws),maxGap:Math.max(0,...gaps),rejected,rigFrames,folds,air,stancePairs,maxDrift});
 function toggle(){mesh=!mesh;document.querySelector('#mesh').textContent='IK + Mesh: '+(mesh?'ON':'OFF');previous=null;}
 const movement=['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','shift'];addEventListener('keydown',e=>{const k=e.key.toLowerCase();if(movement.includes(k)){keys.add(k);e.preventDefault();}else if(!e.repeat){if(k==='m')toggle();if(k==='r')reset();if(k==='g')fast=!fast;if(k==='n'){natural=!natural;reset();clear();}}});addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));addEventListener('blur',()=>keys.clear());document.addEventListener('visibilitychange',()=>{keys.clear();last=acc=0;previous=null;});document.querySelector('#mesh').onclick=()=>{toggle();canvas.focus();};document.querySelector('#reset').onclick=()=>{reset();canvas.focus();};
 function frame(now){if(last){const gap=now-last;gaps.push(gap);if(gaps.length>720)gaps.shift();acc+=Math.min(gap/1000,.1);}last=now;while(acc>=1/120){tick(1/120);acc-=1/120;}const t=performance.now();render();draws.push(performance.now()-t);if(draws.length>720)draws.shift();frames++;if(frames%15===0){const s=snapshot();hud.textContent=s.fps.toFixed(1)+' FPS · '+s.p95.toFixed(1)+' ms P95 · '+s.mode;}requestAnimationFrame(frame);}
 window.previewLab={snapshot,clearMetrics:clear,configure(n,f,options={}){if(![1,2,5,10].includes(n)||typeof f!=='boolean'||!options||typeof options!=='object'||['natural','independent'].some(k=>options[k]!==undefined&&typeof options[k]!=='boolean'))throw Error('Invalid benchmark');const nextNatural=options.natural??natural,nextIndependent=options.independent??independent,changed=nextNatural!==natural||nextIndependent!==independent||n!==count;count=n;fast=f;natural=nextNatural;independent=nextIndependent;if(changed)reset();clear();},comparePose(){const before=fast,oldCount=count;count=1;fast=false;render();const old=canvas.toDataURL(),oldLimb=composed.toDataURL();fast=true;render();const next=canvas.toDataURL(),nextLimb=composed.toDataURL();fast=before;count=oldCount;return {old,next,oldLimb,nextLimb,mode:lastMode};}};canvas.focus();requestAnimationFrame(frame);
}
