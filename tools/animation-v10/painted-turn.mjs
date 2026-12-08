import {HEADINGS,DISPLAY_HEIGHT} from './painted-rig-contract.mjs';
const sides=['left','right'],tau=2*Math.PI,sector=tau/8;
const wrap=a=>((a%tau)+tau)%tau;
const mix=(a,b,t)=>a+(b-a)*t;
const point=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
const lerp=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t)];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const norm=p=>Math.hypot(...p);
const local=(p,v,h)=>sub(p,v.root).map(x=>x*h/v.height);
export function shortestTurn(from,to){return Math.atan2(Math.sin(to-from),Math.cos(to-from));}
function sectorAt(yaw){
 const index=wrap(yaw)/sector,nearest=Math.round(index);
 const exact=Math.abs(index-nearest)<1e-12;
 return {i:exact?nearest%8:Math.floor(index),t:exact?0:index-Math.floor(index)};
}
function available(views,yaw){
 const {i,t}=sectorAt(yaw);
 return !!views?.[HEADINGS[i]]&&(t===0||!!views?.[HEADINGS[(i+1)%8]]);
}
// Interpolate authored geometry, not pixels. Heading order is S, SE, E, ...
export function turnGeometry(views,yaw,height=DISPLAY_HEIGHT){
 if(!Number.isFinite(yaw)||!Number.isFinite(height)||height<=0)throw Error('Invalid turn geometry');
 const {i,t}=sectorAt(yaw),from=HEADINGS[i],to=t===0?from:HEADINGS[(i+1)%8];
 const a=views?.[from],b=views?.[to],legs={};
 if(![a,b].every(v=>v&&point(v.root)&&Number.isFinite(v.height)&&v.height>0))throw Error('Missing view');
 for(const side of sides){
  const x=a.legs?.[side],y=b.legs?.[side];
  if(![x,y].every(l=>l&&[l.start,l.joint,l.end].every(point)))throw Error('Missing leg');
  const p=[x.start,x.joint,x.end].map(q=>local(q,a,height)),q=[y.start,y.joint,y.end].map(z=>local(z,b,height));
  const upper=mix(norm(sub(p[1],p[0])),norm(sub(q[1],q[0])),t),lower=mix(norm(sub(p[2],p[1])),norm(sub(q[2],q[1])),t);
  if(upper<=0||lower<=0)throw Error('Degenerate leg');
  legs[side]={hip:lerp(p[0],q[0],t),knee:lerp(p[1],q[1],t),upper,lower};
 }
 return {from,to,blend:t,legs};
}
// Exact two-link target, no toe clipping. Use prior knee to retain bend branch.
function solve(hip,target,leg,previous){
 const dxy=sub(target,hip),d=norm(dxy),{upper:u,lower:l}=leg;
 if(d<1e-8||d>u+l+1e-8||d<Math.abs(u-l)-1e-8)return undefined;
 const along=(u*u-l*l+d*d)/(2*d),off=Math.sqrt(Math.max(0,u*u-along*along));
 const x=dxy[0]/d,y=dxy[1]/d,mid=[hip[0]+x*along,hip[1]+y*along];
 const candidates=[[mid[0]-y*off,mid[1]+x*off],[mid[0]+y*off,mid[1]-x*off]];
 const preferred=point(previous)?previous:leg.knee;
 return norm(sub(candidates[0],preferred))<=norm(sub(candidates[1],preferred))?candidates[0]:candidates[1];
}
// Pure offline preview planner. The caller owns authoritative root and contact IDs.
export function advancePaintedTurn({views,yaw,desired,dt,root,contacts,pelvis=[0,0],height=DISPLAY_HEIGHT,previousKnees={}}){
 if(![yaw,desired,dt].every(Number.isFinite)||dt<0||!point(root)||!point(pelvis))throw Error('Invalid turn input');
 if(!contacts||!sides.every(s=>{const c=contacts[s];return c&&point(c.anchor)&&Number.isSafeInteger(c.id)&&c.id>=0&&typeof c.planted==='boolean'&&Number.isFinite(c.lift)&&c.lift>=0&&(!c.planted||c.lift===0);})||contacts.left.id===contacts.right.id)throw Error('Invalid contacts');
 if(!sides.some(s=>contacts[s].planted))return {accepted:false,yaw:wrap(yaw),reason:'no-support'};
 const cap=Math.min(dt,100)*tau/1000; // one full turn per second; 125ms per sector
 const delta=Math.max(-cap,Math.min(cap,shortestTurn(yaw,desired))),next=wrap(yaw+delta);
 if(!available(views,next))return {accepted:false,yaw:wrap(yaw),reason:'missing-view'};
 const geometry=turnGeometry(views,next,height),legs={};
 for(const side of sides){
  const c=contacts[side],leg=geometry.legs[side];
  const hip=[leg.hip[0]+pelvis[0],leg.hip[1]+pelvis[1]],target=[c.anchor[0]-root[0],c.anchor[1]-root[1]-c.lift];
  const knee=solve(hip,target,leg,previousKnees[side]);
  if(!knee)return {accepted:false,yaw:wrap(yaw),reason:'unreachable'};
  legs[side]={id:c.id,planted:c.planted,hip,knee,foot:target,anchor:[...c.anchor],upper:leg.upper,lower:leg.lower};
 }
 return {accepted:true,yaw:next,from:geometry.from,to:geometry.to,blend:geometry.blend,legs};
}
