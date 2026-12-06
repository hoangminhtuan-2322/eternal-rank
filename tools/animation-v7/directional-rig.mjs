// Offline directional asset prototype; no Phaser, network, or player data.
import {samplePose,blendPose} from './pose.mjs';
export {HEADINGS,ACTIONS,CLASSES,samplePose,blendPose} from './pose.mjs';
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
const shade=(hex,k)=>'#'+[1,3,5].map(i=>Math.round(clamp(parseInt(hex.slice(i,i+2),16)*k,0,255)).toString(16).padStart(2,'0')).join('');
export function drawPose(ctx,kind,heading,action,phase,ox,oy,scale=1,transition){
 const p=transition?blendPose(kind,transition.from,{heading,action,phase},transition.progress):samplePose(kind,heading,action,phase),[armor,cloth,trim,cape]=palettes[kind],faces=[];
 const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
 const world=a=>v(a.x*c+a.y*s,-a.x*s+a.y*c,a.z);
 const project=a=>({x:ox+a.x*scale,y:oy+(a.y*.48-a.z*.877)*scale,d:a.y*.877+a.z*.48});
 function poly(points,color){const w=points.map(world),screen=w.map(project),n=norm(cross(sub(w[1],w[0]),sub(w[2],w[0]))),light=.48+.52*Math.max(0,dot(n,norm(v(-.6,.4,1))));faces.push({screen,color:shade(color,light),depth:screen.reduce((a,b)=>a+b.d,0)/screen.length});}
 function tube(a,b,ra,rb,color,n=12){const axis=norm(sub(b,a)),u=norm(cross(axis,Math.abs(axis.z)<.9?v(0,0,1):v(0,1,0))),w=cross(axis,u);const ring=(p,r)=>Array.from({length:n},(_,i)=>add(p,add(mul(u,r*Math.cos(i*2*Math.PI/n)),mul(w,r*Math.sin(i*2*Math.PI/n)))));const lo=ring(a,ra),hi=ring(b,rb);for(let i=0;i<n;i++){const j=(i+1)%n;poly([lo[i],lo[j],hi[j],hi[i]],color);}poly([...lo].reverse(),color);poly(hi,color);}
 function orb(a,rx,ry,rz,color){const n=14,rows=8,ring=j=>Array.from({length:n},(_,i)=>{const q=-Math.PI/2+j*Math.PI/rows,r=Math.cos(q),t=i*2*Math.PI/n;return add(a,v(rx*r*Math.cos(t),ry*r*Math.sin(t),rz*Math.sin(q)));});for(let j=0;j<rows;j++){const a0=ring(j),a1=ring(j+1);for(let i=0;i<n;i++){const k=(i+1)%n;poly([a0[i],a0[k],a1[k],a1[i]],color);}}}
 ctx.save();ctx.fillStyle='rgba(8,12,20,.27)';ctx.beginPath();ctx.ellipse(ox,oy,15*scale,5*scale,0,0,2*Math.PI);ctx.fill();
 // Each directional view is rendered from independent projected surfaces, including rear details.
 for(const l of p.legs){tube(l.hip,l.knee,5,4,cloth);orb(l.knee,4.4,4.2,4,armor);tube(l.knee,l.ankle,3.9,3.3,armor);orb(add(l.ankle,v(0,2,-1)),4,6,3,cloth);}
 tube(p.hip,add(p.hip,v(0,0,9)),9,10,cloth);tube(add(p.hip,v(0,0,7)),p.chest,9,12,armor);
 tube(add(p.hip,v(0,0,6)),add(p.hip,v(0,0,9)),10,10,trim);
 for(const side of [-1,1]){tube(add(p.hip,v(side*7,5,9)),add(p.chest,v(side*7,6,-2)),2.5,3.3,trim,6);}
 orb(add(p.hip,v(0,10,7)),3,1.7,3,trim);
 poly([add(p.chest,v(-10,-6,1)),add(p.chest,v(10,-6,1)),add(p.hip,v(12,-9,-12)),add(p.hip,v(-12,-9,-12))],cape);
 for(const a of p.arms){orb(a.shoulder,6,5,5,armor);tube(a.shoulder,a.elbow,3.8,3.2,cloth);tube(a.elbow,a.hand,3.4,2.8,armor);orb(a.hand,3,3,3,trim);}
 orb(p.head,7.7,6.6,9,kind==='ranger'?cloth:armor);
 const front=add(p.head,v(0,5.8,-1));tube(add(front,v(-5,0,0)),add(front,v(5,0,0)),1.2,1.2,'#171e28');orb(add(front,v(0,1,-2)),1.6,1.8,2,trim);
 const h=p.weapon.grip,a=p.weapon.axis,at=k=>add(h,mul(a,k));
 if(kind==='berserker'){
  tube(at(-10),at(6),1.5,1.5,trim);orb(at(-10),2,2,2,armor);
  const crossbar=norm(cross(a,v(0,1,0)));tube(add(at(5),mul(crossbar,-6)),add(at(5),mul(crossbar,6)),1.4,1.4,trim);
  tube(at(6),at(33),3,2,'#c6d4de',4);tube(at(33),at(41),2,.15,'#ecf1f5',4);
 }else if(kind==='elementalist'){
  tube(at(-18),at(36),1.4,1.4,cloth);tube(at(28),at(35),2.1,2.1,trim);orb(at(38),4,4,5,'#a6ddf0');
 }else{
  const b=[add(at(-17),v(0,-4,0)),add(at(-9),v(0,5,0)),h,add(at(9),v(0,5,0)),add(at(17),v(0,-4,0))];
  for(let i=1;i<b.length;i++)tube(b[i-1],b[i],1.3,1.3,trim,8);
  const string=mix(mix(b[0],b[4],.5),p.weapon.support,p.draw);
  tube(b[0],string,.28,.28,'#d5d9ce',4);tube(string,b[4],.28,.28,'#d5d9ce',4);
 }

 faces.sort((a,b)=>a.depth-b.depth);for(const f of faces){ctx.beginPath();f.screen.forEach((q,i)=>i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y));ctx.closePath();ctx.fillStyle=f.color;ctx.fill();}ctx.restore();return p;
}
