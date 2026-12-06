// Offline V9 atlas art refinement. Reuses the V7 pose solver and anchors unchanged.
import {samplePose,blendPose} from '../animation-v7/pose.mjs';
export {HEADINGS,ACTIONS,CLASSES} from '../animation-v7/pose.mjs';
const palette={
 berserker:{metal:'#8d9da9',cloth:'#293343',gold:'#c4a16a',cape:'#7c2936',skin:'#bb866a',hair:'#3d2a24',dark:'#243043'},
 ranger:{metal:'#82664a',cloth:'#355447',gold:'#c7a875',cape:'#254c40',skin:'#c69b7b',hair:'#5b3b25',dark:'#26362c'},
 elementalist:{metal:'#9987b8',cloth:'#494267',gold:'#c9b5df',cape:'#51416e',skin:'#c69b92',hair:'#c4b7ce',dark:'#302940'},
};
const v=(x,y,z)=>({x,y,z}),add=(a,b)=>v(a.x+b.x,a.y+b.y,a.z+b.z),sub=(a,b)=>v(a.x-b.x,a.y-b.y,a.z-b.z),mul=(a,k)=>v(a.x*k,a.y*k,a.z*k);
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z,cross=(a,b)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x),unit=a=>mul(a,1/(Math.hypot(a.x,a.y,a.z)||1));
const mix=(a,b,t)=>add(a,mul(sub(b,a),t)),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const light=unit(v(-.6,.5,1)),view=v(0,.877,.48),half=unit(add(light,view));
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
// Key + soft fill, cool edge and a compact metal highlight. Avoid uniform plastic gloss.
const fill=unit(v(.75,-.25,.45));
const tone=(color,n,metal)=>{
 const key=Math.max(0,dot(n,light)),bounce=Math.max(0,dot(n,fill));
 const rim=Math.pow(1-Math.abs(dot(n,view)),3);
 const spec=metal?Math.pow(Math.max(0,dot(n,half)),32)*.52:Math.pow(Math.max(0,dot(n,half)),16)*.045;
 return 'rgb('+rgb(color).map((c,i)=>Math.round(clamp(c*(.36+.70*key+.16*bounce)+spec*[225,232,245][i]+rim*[7,12,19][i],0,255))).join(',')+')';
};
export function drawPose(ctx,kind,heading,action,phase,ox,oy,scale=1,transition){
 const p=transition?blendPose(kind,transition.from,{heading,action,phase},transition.progress):samplePose(kind,heading,action,phase),m=palette[kind],faces=[];
 const c=Math.cos(p.yaw),s=Math.sin(p.yaw),world=a=>v(a.x*c+a.y*s,-a.x*s+a.y*c,a.z),project=a=>({x:ox+a.x*scale,y:oy+(a.y*.48-a.z*.877)*scale,d:dot(a,view)});
 function face(points,color,normal,metal=false,twoSided=false){
  const w=points.map(world),n=unit(world(normal)),facing=dot(n,view);if(!twoSided&&facing<-.015)return;
  const screen=w.map(project),shading=tone(color,facing<0?mul(n,-1):n,metal);
  faces.push({screen,color:shading,depth:screen.reduce((sum,q)=>sum+q.d,0)/screen.length});
 }
 function ell(center,rx,ry,rz,color,metal=false,n=24,rows=14){
  const ring=(j,i)=>{const q=-Math.PI/2+j*Math.PI/rows,t=i*2*Math.PI/n;return v(Math.cos(q)*Math.cos(t),Math.cos(q)*Math.sin(t),Math.sin(q));};
  for(let j=0;j<rows;j++)for(let i=0;i<n;i++){const u=[ring(j,i),ring(j,i+1),ring(j+1,i+1),ring(j+1,i)],avg=u.reduce(add,v(0,0,0));face(u.map(a=>add(center,v(a.x*rx,a.y*ry,a.z*rz))),color,v(avg.x/rx,avg.y/ry,avg.z/rz),metal);}
 }
 function limb(a,b,radii,color,metal=false,n=16){
  const axis=unit(sub(b,a)),u=unit(cross(axis,Math.abs(axis.z)<.9?v(0,0,1):v(0,1,0))),w=cross(axis,u),rad=i=>add(mul(u,Math.cos(i*2*Math.PI/n)),mul(w,Math.sin(i*2*Math.PI/n)));
  for(let j=1;j<radii.length;j++){const [t0,r0]=radii[j-1],[t1,r1]=radii[j],p0=mix(a,b,t0),p1=mix(a,b,t1);for(let i=0;i<n;i++){const q=rad(i),r=rad(i+1);face([add(p0,mul(q,r0)),add(p0,mul(r,r0)),add(p1,mul(r,r1)),add(p1,mul(q,r1))],color,add(q,r),metal);}}
  for(const [i,sign] of [[0,-1],[radii.length-1,1]]){const [t,r]=radii[i],center=mix(a,b,t);face(Array.from({length:n},(_,j)=>add(center,mul(rad(j),r))),color,mul(axis,sign),metal);}
 }
 const bar=(a,b,r,color,metal=false)=>limb(a,b,[[0,r],[1,r]],color,metal,12);
 const detail=(center,x,y,z,rx,ry,rz,color,metal=false)=>ell(add(center,v(x,y,z)),rx,ry,rz,color,metal,12,7);
 ctx.save();ctx.fillStyle='rgba(8,12,20,.26)';ctx.beginPath();ctx.ellipse(ox,oy,15*scale,5*scale,0,0,2*Math.PI);ctx.fill();
 for(const l of p.legs){
  limb(l.hip,l.knee,[[0,4.4],[.25,5.4],[.65,4.7],[1,3.8]],m.cloth);
  ell(l.knee,4.2,4.5,4.3,m.metal,true);limb(l.knee,l.ankle,[[0,3.6],[.24,4.4],[.72,3.3],[1,2.7]],m.dark);
  limb(mix(l.knee,l.ankle,.12),mix(l.knee,l.ankle,.76),[[0,4.1],[.45,4.3],[1,3.4]],m.metal,true);
  ell(add(l.ankle,v(0,2,-1)),3.8,6,3,m.dark);detail(l.ankle,0,4,0,3.5,3.3,2.3,m.metal,true);
  // Layered leather cuff, narrow metal rim and articulated toe plates.
  detail(l.ankle,0,0,1.6,3.5,3.2,1.0,m.gold,true);detail(l.ankle,0,5,-.6,3.3,1.2,1.5,m.metal,true);
 }
 const waist=add(p.hip,v(0,0,8)),rib=mix(waist,p.chest,.58);
 ell(waist,9.1,5.8,7,m.cloth);ell(rib,11,7.4,12,m.cloth);
 ell(add(rib,v(0,2.4,2)),10.4,6.6,10.6,m.metal,kind!=='ranger');
 for(const side of [-1,1]){
  detail(rib,side*5,5.4,4,5.8,3.4,5.6,m.metal,true);
  bar(add(rib,v(side*8,7,5)),add(rib,v(side*2,8,1)),.45,m.gold,true);
  bar(add(rib,v(side*7,6.8,-2)),add(rib,v(side*2,7.3,-4)),.45,m.dark);
  bar(add(waist,v(side*7,4,1)),add(p.chest,v(side*7,5,-3)),.8,m.gold,true);
 }
 ell(waist,9.7,6.4,2.4,m.dark);detail(waist,0,6.2,0,2.8,1.3,2.1,m.gold,true);
 // Cloth surface is tessellated with a moving hem, not a flat rectangle.
 const hem=kind==='elementalist'?32:kind==='ranger'?25:19,flow=(action==='walk'||action==='run'?Math.sin(phase*2*Math.PI)*2:0)+p.drive*3;
 const capePoint=(i,j)=>{const u=i/12*2-1,t=j/9,top=add(p.chest,v(u*9,-5,-2)),bottom=add(p.hip,v(u*(kind==='elementalist'?14:12),-10-Math.abs(flow),-hem));return add(mix(top,bottom,t),v(0,t*(Math.cos(u*3*Math.PI)*1.7+flow),t*t*Math.abs(u)*2));};
 for(let j=0;j<9;j++)for(let i=0;i<12;i++){const a=capePoint(i,j),b=capePoint(i+1,j),d=capePoint(i,j+1),e=capePoint(i+1,j+1);face([a,b,e,d],i===0||i===11||j===8?m.gold:m.cape,cross(sub(b,a),sub(d,a)),false,true);}
 for(const a of p.arms){
  limb(a.shoulder,a.elbow,[[0,4.1],[.38,4.5],[1,3]],m.cloth);ell(a.shoulder,kind==='berserker'?6.6:5.5,5.1,4.1,m.metal,true);
  detail(a.shoulder,0,0,2.7,5.2,4.8,.8,m.gold,true);detail(a.shoulder,0,0,3.2,4.6,4.2,.6,m.metal,true);ell(a.elbow,3.1,3.3,3,m.dark);
  limb(a.elbow,a.hand,[[0,3.2],[.3,3.8],[.78,2.8],[1,2.3]],m.metal,true);ell(a.hand,2.8,2.6,3,m.dark);
 }
 // Neck, human face, ears, hairline and class-specific headwear.
 ell(add(p.head,v(0,0,-8)),3.5,3.2,4,m.skin);ell(p.head,5.9,5.4,7.9,m.skin,false,32,20);detail(p.head,0,1.1,-3.8,4.4,4.4,3.7,m.skin);
 for(const side of [-1,1]){detail(p.head,side*6,0,-.5,1.3,1.5,2,m.skin);detail(p.head,side*2.4,4.8,1.1,1.4,.65,.52,m.dark);detail(p.head,side*2.4,5.25,1.1,.9,.28,.28,'#c7c2b7');detail(p.head,side*2.4,5.52,1.1,.33,.16,.32,m.dark);detail(p.head,side*2.5,4.95,2.0,1.65,.45,.35,m.hair);}
 detail(p.head,0,5.2,-.5,1.05,1.35,1.9,m.skin);detail(p.head,0,4.9,-3.1,1.6,.4,.32,'#754d45');
 ell(add(p.head,v(0,-1.6,4.6)),6.4,5.6,4.6,m.hair);
 for(let i=0;i<9;i++)detail(p.head,(i-4)*1.15,3.55,4.7-.19*Math.abs(i-4),.93,1.35,1.65,m.hair);
 if(kind==='ranger'){ell(add(p.head,v(0,-2,1)),7,5.9,9,m.cape);for(const side of [-1,1])detail(p.head,side*5.9,1,1,1.8,4.2,7,m.cape);}
 if(kind==='berserker'){detail(p.head,0,0,6.5,6.7,5.8,2,m.metal,true);detail(p.head,0,5,4.4,4.6,1.5,1.1,m.gold,true);}
 if(kind==='elementalist'){bar(add(p.head,v(-5,4,3.5)),add(p.head,v(5,4,3.5)),.8,m.gold,true);detail(p.head,0,5.3,4,1.4,1,1.8,'#82d6ee',true);}
 const h=p.weapon.grip,a=p.weapon.axis,at=t=>add(h,mul(a,t));
 if(kind==='berserker'){
  bar(at(-9),at(6),1.45,m.dark);ell(at(-10),1.9,1.9,1.9,m.gold,true);const side=unit(cross(a,v(0,1,0)));bar(add(at(5),mul(side,-5.8)),add(at(5),mul(side,5.8)),1.25,m.gold,true);
  limb(at(6),at(40),[[0,2.9],[.76,2.4],[1,.1]],'#c3d2e0',true,4);
 }else if(kind==='elementalist'){
  bar(at(-17),at(34),1.4,m.dark);bar(at(26),at(35),2.1,m.gold,true);ell(at(38),3.8,3.8,5,'#8ccee9',true);
 }else{
  const bow=[add(at(-17),v(0,-4,0)),add(at(-9),v(0,5,0)),h,add(at(9),v(0,5,0)),add(at(17),v(0,-4,0))];for(let i=1;i<bow.length;i++)bar(bow[i-1],bow[i],1.2,m.gold,true);
  const string=mix(mix(bow[0],bow[4],.5),p.weapon.support,p.draw);bar(bow[0],string,.22,'#c7c5b3');bar(string,bow[4],.22,'#c7c5b3');
 }
 faces.sort((a,b)=>a.depth-b.depth);ctx.lineJoin='round';ctx.lineWidth=.28;for(const f of faces){ctx.beginPath();f.screen.forEach((q,i)=>i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y));ctx.closePath();ctx.fillStyle=ctx.strokeStyle=f.color;ctx.fill();ctx.stroke();}ctx.restore();return p;
}
