export type Point={x:number;y:number};
export type FootPose=Point&{lift:number;planted:boolean};
type Foot={at:Point;from:Point;goal:Point;age:number;duration:number;lift:number;peak:number};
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
 private started=false;
 private readonly neutral:readonly Point[];
 constructor(neutral:readonly Point[]){this.neutral=neutral;}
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
   this.feet=rest.map(p=>({at:{...p},from:{...p},goal:{...p},age:0,duration:0,lift:0,peak:0}));
   this.root={...root};this.facing=sign;this.next=0;this.started=false;
   return this.feet.map(()=>({x:0,y:0,lift:0,planted:true}));
  }
  const dx=root.x-this.root.x,dy=root.y-this.root.y;
  this.root={...root};
  if(sign!==this.facing){this.feet.reverse();this.next=1-this.next;this.facing=sign;}
  const travel=Math.hypot(dx,dy),speed=dt>0?travel/dt*1000:0;
  const moving=speed>5;
  const vx=moving?dx/Math.max(dt,1):0,vy=moving?dy/Math.max(dt,1):0;
  const span=moving?(Math.abs(dx)*24+Math.abs(dy)*13)/travel*scale:0;
  let active=this.feet.findIndex(f=>f.duration>0);
  if(active>=0){
   const f=this.feet[active];
   const support=this.feet[1-active];
   const lagX=Math.abs(support.at.x-rest[1-active].x)/scale;
   const lagY=(support.at.y-rest[1-active].y)/scale;
   const urgency=moving?Math.max(0,(lagX-20)/12,(lagY-7)/7):0;
   const rate=1+Math.min(1.5,urgency);
   f.age=Math.min(f.duration,f.age+dt*rate);
   const t=f.age/f.duration;
   const remain=(f.duration-f.age)/rate;
   const lead=moving?f.duration*.33:0;
   // Retarget in flight only; the support anchor is never moved.
   const goal={x:rest[active].x+vx*(remain+lead),y:rest[active].y+vy*(remain+lead)};
   const a=1-Math.exp(-dt/35);
   f.goal={x:mix(f.goal.x,goal.x,a),y:mix(f.goal.y,goal.y,a)};
   const u=curve(t);
   f.at={x:mix(f.from.x,f.goal.x,u),y:mix(f.from.y,f.goal.y,u)};
   f.lift=f.peak*16*t*t*(1-t)*(1-t);
   if(t>=1){f.duration=0;f.lift=0;this.next=1-active;active=-1;}
  }
  if(active<0){
   const errors=this.feet.map((f,i)=>distance(f.at,rest[i]));
   const threshold=moving?(this.started?Math.max(5,span*.28):0):2.2*scale;
   let i=this.next;
   if(errors[i]<threshold&&errors[1-i]>threshold)i=1-i;
   if(errors[i]>threshold){
    const f=this.feet[i];
    f.from={...f.at};f.age=0;f.peak=moving?5:3;
    f.duration=moving?clamp(span/Math.max(speed,1)*1000,65,165):135;
    if(moving&&!this.started)f.duration=Math.min(65,f.duration*.65);
    if(moving)this.started=true;
    const prediction=f.duration*(moving?1.33:0);
    f.goal={x:rest[i].x+vx*prediction,y:rest[i].y+vy*prediction};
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
 let hipY=preferredY;
 for(const g of geometry){const x=g.nx+g.foot.x-hipX;hipY=Math.max(hipY,g.ny+g.foot.y-Math.sqrt(Math.max(0,g.reach*g.reach-x*x)));}
 hipY=clamp(hipY,0,14);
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
