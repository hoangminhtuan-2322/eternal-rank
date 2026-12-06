// Prototype-only 3D pose solver. No game simulation or runtime imports.
export const HEADINGS=['S','SE','E','NE','N','NW','W','SW'];
export const ACTIONS=['idle','walk','run','turn','attack','dodge'];
export const CLASSES=['berserker','ranger','elementalist'];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=t=>t*t*(3-2*t);
const v=(x,y,z)=>({x,y,z});
const add=(a,b)=>v(a.x+b.x,a.y+b.y,a.z+b.z);
const sub=(a,b)=>v(a.x-b.x,a.y-b.y,a.z-b.z);
const mul=(a,k)=>v(a.x*k,a.y*k,a.z*k);
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const length=a=>Math.hypot(a.x,a.y,a.z);
const unit=a=>mul(a,1/(length(a)||1));
const mix=(a,b,t)=>add(a,mul(sub(b,a),t));
export function chain(start,target,pole,a,b){
 const raw=sub(target,start),d=clamp(length(raw),Math.abs(a-b)+.001,a+b-.001);
 const axis=length(raw)>1e-9?unit(raw):v(0,0,-1);
 let bend=sub(pole,mul(axis,dot(pole,axis)));
 if(length(bend)<1e-8){const fallback=Math.abs(axis.x)<.8?v(1,0,0):v(0,1,0);bend=sub(fallback,mul(axis,dot(fallback,axis)));}
 const along=(a*a-b*b+d*d)/(2*d),height=Math.sqrt(Math.max(0,a*a-along*along));
 return {joint:add(start,add(mul(axis,along),mul(unit(bend),height))),end:add(start,mul(axis,d))};
}
function foot(t,offset,run){
 const p=(t+offset)%1,s=run?.54:.62,l=run?42:34;
 if(p<s)return v(0,l*(s/2-p),0);
 const q=(p-s)/(1-s),u=q*q*q*(10+q*(-15+6*q));
 return v(0,l*(s/2-p+u),(run?8:5)*16*q*q*(1-q)*(1-q));
}
function raw(kind,heading,action,phase){
 if(!CLASSES.includes(kind)||!HEADINGS.includes(heading)||!ACTIONS.includes(action)||!Number.isFinite(phase))throw Error('invalid pose');
 const t=clamp(phase,0,1),move=action==='walk'||action==='run',run=action==='run',dodge=action==='dodge',attack=action==='attack';
 const pulse=Math.sin(Math.PI*t)**2;
 const draw=attack?smooth(clamp(t/.25,0,1))*(1-smooth(clamp((t-.25)/.2,0,1))):0;
 const drive=attack?smooth(clamp((t-.25)/.2,0,1))*(1-smooth(clamp((t-.45)/.55,0,1))):0;
 const yaw=HEADINGS.indexOf(heading)*Math.PI/4+(action==='turn'?(smooth(t)-1)*Math.PI/4:0);
 const gait=[0,.5].map(o=>move?foot(t,o,run):v(0,0,0));
 const hip=v(move?Math.sin(t*Math.PI*2)*.9:0,drive*4-draw*2,43-(move?2+.9*Math.cos(t*Math.PI*4):0)-(dodge?8*pulse:0)-draw*2-drive*2);
 const chest=add(hip,v(0,(move?(run?5:2):0)+drive*4-draw*2+(dodge?7*pulse:0),27));
 const head=add(chest,v(0,1,13));
 const ankles=[-1,1].map((side,i)=>v(side*6,gait[i].y+(dodge?side*5*pulse:0),4+gait[i].z+(dodge?3*pulse:0)));
 const shoulders=[-1,1].map(side=>add(chest,v(side*11,0,-1)));
 const hands=[-1,1].map((side,i)=>add(shoulders[i],v(side*3,(move?-gait[i].y*.55:0)+drive*8-draw*4+(dodge?5*pulse:0),-24+draw*7+drive*9+(dodge?10*pulse:0))));
 const axis=unit(v(.18+draw*.65-drive*.85,.25+drive*.85-draw*.3,1-drive*.85));
 if(kind==='berserker'){
  const grip=add(chest,v(9-draw*3-drive*4,7+drive*12-draw*9,-19+draw*10+drive*12));
  hands[1]=grip;hands[0]=add(grip,mul(axis,-7));
 }else if(kind==='ranger'){
  hands[1]=add(chest,v(10,6+drive*16+draw*12,-20+(draw+drive)*14));
  hands[0]=add(chest,v(-7,3+drive*7-draw*4,-23+(draw+drive)*14));
 }
 return {yaw,hip,chest,head,ankles,shoulders,hands,axis,draw,drive};
}
function solve(kind,r){
 const legs=[-1,1].map((side,i)=>{
  const h=add(r.hip,v(side*6,0,0)),q=chain(h,r.ankles[i],v(0,1,0),23,23);
  return {hip:h,knee:q.joint,ankle:q.end,planted:Math.abs(q.end.z-4)<1e-6};
 });
 // Preserve two-handed grip by finding a reachable common anchor for both arms.
 const hands=r.hands.map(p=>({...p}));
 if(kind==='berserker'){
  const separation=mul(r.axis,-7),anchor=hands[1];
  let p=anchor;
  for(let i=0;i<12;i++){
   const right=sub(p,r.shoulders[1]);if(length(right)>30)p=add(r.shoulders[1],mul(unit(right),30));
   const left=sub(add(p,separation),r.shoulders[0]);if(length(left)>30)p=sub(add(r.shoulders[0],mul(unit(left),30)),separation);
  }
  hands[1]=p;hands[0]=add(p,separation);
 }
 const arms=[-1,1].map((side,i)=>{
  const q=chain(r.shoulders[i],hands[i],v(side*.65,-.9,-.3),15,16);
  return {shoulder:r.shoulders[i],elbow:q.joint,hand:q.end};
 });
 return {...r,legs,arms,weapon:{grip:arms[1].hand,axis:r.axis,support:arms[0].hand}};
}
export function samplePose(kind,heading,action,phase){return solve(kind,raw(kind,heading,action,phase));}
export function blendPose(kind,from,to,progress){
 const a=raw(kind,from.heading,from.action,from.phase),b=raw(kind,to.heading,to.action,to.phase),t=smooth(clamp(progress,0,1));
 const yawDelta=Math.atan2(Math.sin(b.yaw-a.yaw),Math.cos(b.yaw-a.yaw));
 const r={yaw:a.yaw+yawDelta*t,draw:a.draw+(b.draw-a.draw)*t,drive:a.drive+(b.drive-a.drive)*t};
 for(const key of ['hip','chest','head'])r[key]=mix(a[key],b[key],t);
 for(const key of ['ankles','shoulders','hands'])r[key]=a[key].map((p,i)=>mix(p,b[key][i],t));
 r.axis=unit(mix(a.axis,b.axis,t));
 return solve(kind,r);
}
