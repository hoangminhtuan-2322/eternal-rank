export type Point={x:number;y:number};
export type FootPose=Point&{lift:number;planted:boolean};
type Foot={anchorId:number;at:Point;from:Point;goal:Point;age:number;duration:number;lift:number;peak:number};
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
const curve=(t:number)=>t*t*t*(10+t*(-15+6*t));

/** World-space contact anchors. Presentation only, never writes the simulation. */
export class FootPlacement{
 private feet:Foot[]=[];
 private root:Point|undefined;
 private facing=1;
 private next=0;
 private serial=0;
 private started=false;
 private readonly neutral:readonly Point[];
 constructor(neutral:readonly Point[]){this.neutral=neutral;}
 anchorIds(){return this.feet.map(f=>f.anchorId);}
 reset(){this.feet=[];this.root=undefined;this.next=0;this.started=false;}
 sample(root:Point,delta:number,facing:number,scale:number,enabled=true):FootPose[]{
  if(!Number.isFinite(root.x)||!Number.isFinite(root.y)||!Number.isFinite(delta)||!Number.isFinite(scale)||scale<=0){this.reset();return this.neutral.map(()=>({x:0,y:0,lift:0,planted:true}));}
  if(!enabled||!this.root||distance(root,this.root)>45||delta>100||delta<=0)return this.advance(root,0,facing,scale,false);
  const start=this.root,steps=Math.max(1,Math.ceil(delta/8.333334));
  let result:FootPose[]=[];
  for(let i=1;i<=steps;i++)result=this.advance({x:mix(start.x,root.x,i/steps),y:mix(start.y,root.y,i/steps)},delta/steps,facing,scale,true);
  return result;
 }
 private advance(root:Point,dt:number,facing:number,scale:number,enabled:boolean):FootPose[]{
  const sign=facing<0?-1:1;
  const rest=this.neutral.map(p=>({x:root.x+p.x*scale*sign,y:root.y+p.y*scale}));
  if(!enabled||!this.root||distance(root,this.root)>45||!this.feet.length){
   this.feet=rest.map(p=>({anchorId:++this.serial,at:{...p},from:{...p},goal:{...p},age:0,duration:0,lift:0,peak:0}));
   this.root={...root};this.facing=sign;this.next=0;this.started=false;
   return this.feet.map(()=>({x:0,y:0,lift:0,planted:true}));
  }
  const dx=root.x-this.root.x,dy=root.y-this.root.y;
  this.root={...root};
  if(sign!==this.facing){this.feet.reverse();this.next=1-this.next;this.facing=sign;}
  const travel=Math.hypot(dx,dy),speed=dt>0?travel/dt*1000:0;
  const moving=speed>5;
  const vx=moving?dx/Math.max(dt,1):0,vy=moving?dy/Math.max(dt,1):0;
  const span=moving?(Math.abs(dx)*24+Math.abs(dy)*10)/travel*scale:0;
  let active=this.feet.findIndex(f=>f.duration>0);
  if(active>=0){
   const f=this.feet[active];
   const support=this.feet[1-active];
   const lagX=Math.abs(support.at.x-rest[1-active].x)/scale;
   const lagY=(support.at.y-rest[1-active].y)/scale;
   const urgency=moving?Math.max(0,(lagX-15)/9,(lagY-2.5)/3.5):0;
   const rate=Math.min(1+Math.min(2.5,urgency),Math.max(1,f.duration/35));
   f.age=Math.min(f.duration,f.age+dt*rate);
   const t=f.age/f.duration;
   const remain=(f.duration-f.age)/rate;
   const lead=moving?f.duration*.20:0;
   // Retarget in flight only; the support anchor is never moved.
   const goal={x:rest[active].x+vx*(remain+lead),y:rest[active].y+vy*(remain+lead*.45)};
   const a=1-Math.exp(-dt/10);
   f.goal={x:mix(f.goal.x,goal.x,a),y:mix(f.goal.y,goal.y,a)};
   const u=curve(t);
   f.at={x:mix(f.from.x,f.goal.x,u),y:mix(f.from.y,f.goal.y,u)};
   f.lift=f.peak*16*t*t*(1-t)*(1-t);
   if(t>=1){f.duration=0;f.lift=0;this.next=1-active;active=-1;}
  }
  if(active<0){
   const errors=this.feet.map((f,i)=>distance(f.at,rest[i]));
   const threshold=moving?(this.started?Math.max(5,span*.23):0):2.2*scale;
   let i=this.next;
   if(errors[i]<threshold&&errors[1-i]>threshold)i=1-i;
   if(errors[i]>threshold){
    const f=this.feet[i];
    f.anchorId=++this.serial;f.from={...f.at};f.age=0;f.peak=moving?5:3;
    f.duration=moving?clamp(span/Math.max(speed,1)*1000,55,165):135;
    if(moving&&!this.started)f.duration=Math.max(35,Math.min(65,f.duration*.65));
    if(moving)this.started=true;
    const prediction=f.duration*(moving?1.20:0);
    f.goal={x:rest[i].x+vx*prediction,y:rest[i].y+vy*prediction*.75};
   }
  }
  if(!moving&&this.feet.every((f,i)=>f.duration===0&&distance(f.at,rest[i])<=2.2*scale))this.started=false;
  return this.feet.map((f,i)=>({x:(f.at.x-rest[i].x)/scale*sign,y:(f.at.y-rest[i].y)/scale-f.lift,lift:f.lift,planted:f.duration===0}));
 }
}

/** Keep the same facing through tiny diagonal input changes and network jitter. */
export function stableFacing(current:number,dx:number,dy:number){
 const length=Math.hypot(dx,dy);
 return length>.01&&Math.abs(dx)/length>.42?Math.sign(dx):current<0?-1:1;
}

type Joint=readonly [number,number];
type Leg={start:Joint;joint:Joint;end:Joint};
/** Choose a single pelvis height for both legs, then enforce anatomical reach. */
export function fitContacts(legs:readonly Leg[],feet:readonly FootPose[],spriteScale:number,hipX:number,preferredY:number){
 const geometry=legs.map((leg,i)=>({foot:feet[i],nx:(leg.end[0]-leg.start[0])*spriteScale,ny:(leg.end[1]-leg.start[1])*spriteScale,
  reach:(Math.hypot(leg.joint[0]-leg.start[0],leg.joint[1]-leg.start[1])+Math.hypot(leg.end[0]-leg.joint[0],leg.end[1]-leg.joint[1]))*spriteScale}));
 // Project the preferred pelvis onto the intersection of the leg-reach disks.
 // Both feet constrain the same pelvis; solve lateral shift before clipping toes.
 const limitY=16,limitX=12;
 const wantedX=clamp(hipX,-limitX,limitX),wantedY=clamp(preferredY,0,limitY);
 let bestX=wantedX,bestY=wantedY,best=Infinity;
 const feasible=(y:number)=>{
  // Vertical cost alone is a lower bound; equal cost cannot replace the current best.
  if(1.35*(y-wantedY)**2>=best)return;
  let lo=-limitX,hi=limitX;
  for(const g of geometry){
   const dy=g.ny+g.foot.y-y;
   const r2=g.reach*g.reach-dy*dy;
   if(r2<0)return;
   const cx=g.nx+g.foot.x,r=Math.sqrt(r2);
   lo=Math.max(lo,cx-r);hi=Math.min(hi,cx+r);
   if(lo>hi)return;
  }
  const x=clamp(wantedX,lo,hi),cost=(x-wantedX)**2+1.35*(y-wantedY)**2;
  if(cost<best){best=cost;bestX=x;bestY=y;}
 };
 feasible(wantedY);
 if(best>1e-10){
  for(let y=0;y<=limitY;y+=.5)feasible(y);
  if(Number.isFinite(best)){
   const center=bestY;
   for(let y=Math.max(0,center-.5);y<=Math.min(limitY,center+.5);y+=.05)feasible(y);
  }
 }
 if(!Number.isFinite(best)){
  // If the swing leg is unreachable, solve the planted leg analytically first.
  const stance=geometry.filter(g=>g.foot.planted);
  const support=stance.length?stance:geometry;
  let score=Infinity;
  for(const g of support){
   const cx=g.nx+g.foot.x,cy=g.ny+g.foot.y;
   const x=clamp(cx,-limitX,limitX),y=clamp(cy,0,limitY);
   const cost=support.reduce((sum,h)=>sum+Math.max(0,Math.hypot(h.nx+h.foot.x-x,h.ny+h.foot.y-y)-h.reach)**2,0);
   if(cost<score){score=cost;bestX=x;bestY=y;}
  }
  // Keep the closest feasible preferred pose, rather than snapping the pelvis to the disk centre.
  const originX=bestX,originY=bestY;
  const excess=(x:number,y:number)=>support.reduce((sum,g)=>sum+Math.max(0,Math.hypot(g.nx+g.foot.x-x,g.ny+g.foot.y-y)-g.reach)**2,0);
  let lo=0,hi=1;
  for(let n=0;n<20;n++){
   const t=(lo+hi)*.5;
   if(excess(mix(originX,wantedX,t),mix(originY,wantedY,t))<=score+1e-14)lo=t;else hi=t;
  }
  bestX=mix(originX,wantedX,lo);bestY=mix(originY,wantedY,lo);
 }
 hipX=bestX;const hipY=bestY;
 const targets=geometry.map(g=>{
  const x=g.nx+g.foot.x-hipX,y=g.ny+g.foot.y-hipY,d=Math.hypot(x,y),k=d>g.reach?g.reach/d:1;
  return {...g.foot,x:x*k-g.nx+hipX,y:y*k-g.ny+hipY};
 });
 return {hipX,hipY,targets};
}

/** Anticipation, drive and recovery without moving the ground contacts. */
export function attackWeight(draw:number,drive:number,guard:boolean,heavy:boolean,ranged:boolean){
 return {x:clamp(drive*(ranged?1.5:heavy?5:3)-draw*(heavy?3:2)+(guard?1:0),-5,6),y:clamp(draw*2+drive*(heavy?2.5:1)+(guard?3:0),0,5)};
}

/** A small upper-body pivot, independent of the ground-contact geometry. */
export function upperBodyLean(x:number,y:number,blend:number,running:number,draw=0,drive=0,guard=false,heavy=false){
 const weight=clamp(blend,0,1),run=clamp(running,0,1);
 const direction=clamp(x,-1,1),depth=clamp(y,-1,1);
 return clamp(direction*weight*(.035+.025*run)+depth*direction*weight*.012-draw*(heavy?.045:.027)+drive*(heavy?.085:.055)+(guard?.018:0),-.12,.12);
}
export function pivotOffset(p:Point,angle:number,width=1){
 const c=Math.cos(angle),s=Math.sin(angle);
 return {x:p.x-(p.x*width*c-p.y*s),y:p.y-(p.x*width*s+p.y*c)};
}
export function pivotPoint(point:Point,pivot:Point,angle:number,width=1){
 const c=Math.cos(angle),s=Math.sin(angle),x=(point.x-pivot.x)*width,y=point.y-pivot.y;
 return {x:pivot.x+x*c-y*s,y:pivot.y+x*s+y*c};
}

/** Directional pose in the projected sprite plane, not a new facing texture. */
export function directionalMotion(x:number,y:number,blend:number,running:number){
 const strength=clamp(blend,0,1),run=clamp(running,0,1);
 const magnitude=Math.hypot(x,y),normal=Math.max(1,magnitude);
 const side=x/normal,depth=y/normal;
 const forward=Math.max(0,depth),back=Math.max(0,-depth);
 return {
  width:1-strength*(.05*Math.abs(side)+.025*back),
  hipDrop:strength*(.8*forward+1.2*back),
  armDepth:strength*(1+run)*depth,
  lean:strength*side*(.012+.012*run),
 };
}

/** Smooth dodge translation and a distinct, bounded visual pose. */
export function dodgeMotion(progress:number){
 const t=clamp(progress,0,1),pulse=Math.sin(Math.PI*t)**2;
 return {travel:t*t*(3-2*t),crouch:pulse,lean:pulse*.07,tuck:pulse*3.5,brace:pulse*4};
}
