// Offline directional asset prototype; no Phaser, network, or player data.
export const HEADINGS=['S','SE','E','NE','N','NW','W','SW'];
export const ACTIONS=['idle','walk','run','turn','attack','dodge'];
export const CLASSES=['berserker','ranger','elementalist'];
const palettes={berserker:['#8a9caa','#303b49','#ae8750','#632b31'],ranger:['#637f68','#30433d','#d4b77d','#244f43'],elementalist:['#8d83b1','#373451','#c4b1e0','#454268']};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const smooth=t=>t*t*(3-2*t);
const v=(x,y,z)=>({x,y,z});
const add=(a,b)=>v(a.x+b.x,a.y+b.y,a.z+b.z);
const sub=(a,b)=>v(a.x-b.x,a.y-b.y,a.z-b.z);
const mul=(a,k)=>v(a.x*k,a.y*k,a.z*k);
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const cross=(a,b)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
const norm=a=>mul(a,1/(Math.hypot(a.x,a.y,a.z)||1));
const mix=(a,b,t)=>add(a,mul(sub(b,a),t));
function foot(t,offset,run){
 const p=(t+offset)%1,support=run?.54:.60,length=run?48:40;
 if(p<support)return {y:length*(support/2-p),z:0,planted:true};
 const q=(p-support)/(1-support);
 return {y:length*(support/2-p+q*q*q*(10+q*(-15+6*q))),z:(run?9:6)*16*q*q*(1-q)*(1-q),planted:false};
}
function knee(hip,ankle){
 // Two equal-length bones, bend toward forward axis instead of arbitrary screen rotation.
 const d=sub(ankle,hip),len=Math.hypot(d.x,d.y,d.z),dir=norm(d);
 const front=v(0,1,0),bend=norm(sub(front,mul(dir,dot(front,dir))));
 return add(mix(hip,ankle,.5),mul(bend,Math.sqrt(Math.max(0,23*23-len*len/4))));
}
export function samplePose(kind,heading,action,phase){
 if(!CLASSES.includes(kind)||!HEADINGS.includes(heading)||!ACTIONS.includes(action)||!Number.isFinite(phase))throw Error('invalid pose');
 const t=clamp(phase,0,1),moving=action==='walk'||action==='run',run=action==='run',dodge=action==='dodge';
 const yaw=HEADINGS.indexOf(heading)*Math.PI/4+(action==='turn'?(smooth(t)-1)*Math.PI/4:0);
 const pulse=Math.sin(Math.PI*t)**2,draw=action==='attack'?Math.sin(Math.PI*clamp(t/.25,0,1)/2)*(1-smooth(clamp((t-.25)/.2,0,1))):0;
 const drive=action==='attack'?smooth(clamp((t-.25)/.2,0,1))*(1-smooth(clamp((t-.45)/.55,0,1))):0;
 const gait=[0,.5].map(o=>moving?foot(t,o,run):{y:0,z:0,planted:!dodge||pulse===0});
 const hip=v(0,drive*5-draw*3,43-(moving?1.5+1.3*Math.cos(t*4*Math.PI):0)-(dodge?9*pulse:0)-draw*2-drive*2);
 const chest=add(hip,v(0,(moving?(run?5:2):0)+drive*5-draw*3+(dodge?9*pulse:0),27));
 const head=add(chest,v(0,1,13));
 const legs=[-1,1].map((side,i)=>{const f=gait[i],h=add(hip,v(side*6,0,0)),a=v(side*6,f.y+(dodge?side*6*pulse:0),4+f.z+(dodge?5*pulse:0));return {hip:h,knee:knee(h,a),ankle:a,planted:f.planted};});
 const arms=[-1,1].map((side,i)=>{const s=add(chest,v(side*11,0,-1)),swing=moving?-gait[i].y*.65:0;
  const hand=add(s,v(side*(4+(dodge?3*pulse:0)),swing+drive*(i===1?19:8)-draw*(i===1?12:4)+(dodge?6*pulse:0),-25+Math.abs(swing)*.16+draw*8+drive*7+(dodge?12*pulse:0)));
  return {shoulder:s,elbow:add(mix(s,hand,.5),v(side*2,-4,0)),hand};});
 return {yaw,hip,chest,head,legs,arms,draw,drive};
}
const shade=(hex,k)=>'#'+[1,3,5].map(i=>Math.round(clamp(parseInt(hex.slice(i,i+2),16)*k,0,255)).toString(16).padStart(2,'0')).join('');
export function drawPose(ctx,kind,heading,action,phase,ox,oy,scale=1){
 const p=samplePose(kind,heading,action,phase),[armor,cloth,trim,cape]=palettes[kind],faces=[];
 const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
 const world=a=>v(a.x*c+a.y*s,-a.x*s+a.y*c,a.z);
 const project=a=>({x:ox+a.x*scale,y:oy+(a.y*.48-a.z*.877)*scale,d:a.y*.877+a.z*.48});
 function poly(points,color){const w=points.map(world),screen=w.map(project),n=norm(cross(sub(w[1],w[0]),sub(w[2],w[0]))),light=.65+.35*Math.abs(dot(n,norm(v(-.6,.4,1))));faces.push({screen,color:shade(color,light),depth:screen.reduce((a,b)=>a+b.d,0)/screen.length});}
 function tube(a,b,ra,rb,color,n=8){const axis=norm(sub(b,a)),u=norm(cross(axis,Math.abs(axis.z)<.9?v(0,0,1):v(0,1,0))),w=cross(axis,u);const ring=(p,r)=>Array.from({length:n},(_,i)=>add(p,add(mul(u,r*Math.cos(i*2*Math.PI/n)),mul(w,r*Math.sin(i*2*Math.PI/n)))));const lo=ring(a,ra),hi=ring(b,rb);for(let i=0;i<n;i++){const j=(i+1)%n;poly([lo[i],lo[j],hi[j],hi[i]],color);}poly([...lo].reverse(),color);poly(hi,color);}
 function orb(a,rx,ry,rz,color){const n=10,rows=6,ring=j=>Array.from({length:n},(_,i)=>{const q=-Math.PI/2+j*Math.PI/rows,r=Math.cos(q),t=i*2*Math.PI/n;return add(a,v(rx*r*Math.cos(t),ry*r*Math.sin(t),rz*Math.sin(q)));});for(let j=0;j<rows;j++){const a0=ring(j),a1=ring(j+1);for(let i=0;i<n;i++){const k=(i+1)%n;poly([a0[i],a0[k],a1[k],a1[i]],color);}}}
 ctx.save();ctx.fillStyle='rgba(8,12,20,.27)';ctx.beginPath();ctx.ellipse(ox,oy,15*scale,5*scale,0,0,2*Math.PI);ctx.fill();
 // Each directional view is rendered from independent projected surfaces, including rear details.
 for(const l of p.legs){tube(l.hip,l.knee,5,4,cloth);orb(l.knee,4.4,4.2,4,armor);tube(l.knee,l.ankle,3.9,3.3,armor);orb(add(l.ankle,v(0,2,-1)),4,6,3,cloth);}
 tube(p.hip,add(p.hip,v(0,0,9)),9,10,cloth);tube(add(p.hip,v(0,0,7)),p.chest,9,12,armor);
 tube(add(p.hip,v(0,0,6)),add(p.hip,v(0,0,9)),10,10,trim);
 poly([add(p.chest,v(-10,-6,1)),add(p.chest,v(10,-6,1)),add(p.hip,v(12,-9,-12)),add(p.hip,v(-12,-9,-12))],cape);
 for(const a of p.arms){orb(a.shoulder,6,5,5,armor);tube(a.shoulder,a.elbow,3.8,3.2,cloth);tube(a.elbow,a.hand,3.4,2.8,armor);orb(a.hand,3,3,3,trim);}
 orb(p.head,7.7,6.6,9,kind==='ranger'?cloth:armor);
 const front=add(p.head,v(0,5.8,-1));tube(add(front,v(-5,0,0)),add(front,v(5,0,0)),1.2,1.2,'#171e28');orb(add(front,v(0,1,-2)),1.6,1.8,2,trim);
 const h=p.arms[1].hand;
 if(kind==='berserker'){tube(add(h,v(0,0,-5)),add(h,v(0,0,10)),1.6,1.6,trim);tube(add(h,v(0,0,9)),add(h,v(0,0,41)),3,1,'#bfcdd7',4);}
 else if(kind==='elementalist'){tube(add(h,v(0,0,-16)),add(h,v(0,0,36)),1.4,1.4,trim);orb(add(h,v(0,0,38)),4,4,5,'#a6ddf0');}
 else {const b=[add(h,v(0,-4,-18)),add(h,v(0,5,-9)),add(h,v(0,8,0)),add(h,v(0,5,9)),add(h,v(0,-4,18))];for(let i=1;i<b.length;i++)tube(b[i-1],b[i],1.3,1.3,trim,5);tube(b[0],b[4],.28,.28,'#d5d9ce',4);}
 faces.sort((a,b)=>a.depth-b.depth);for(const f of faces){ctx.beginPath();f.screen.forEach((q,i)=>i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y));ctx.closePath();ctx.fillStyle=f.color;ctx.fill();}ctx.restore();return p;
}
