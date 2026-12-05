export type Point={x:number;y:number};
export type Direction='up'|'down'|'left'|'right';
export type HeroClass='berserker'|'ranger'|'elementalist';
export const WORLD={width:1600,height:1100,radius:14,speed:190,runSpeed:262,spawn:{x:800,y:650}} as const;
export const VIEW={width:800,height:480} as const;
export const obstacles=[
 {x:565,y:585,r:45,kind:'tree'},{x:1025,y:570,r:43,kind:'tree'},{x:465,y:810,r:43,kind:'tree'},
 {x:1140,y:810,r:43,kind:'tree'},{x:410,y:450,r:44,kind:'tree'},{x:1200,y:435,r:44,kind:'tree'},
 {x:230,y:240,r:44,kind:'tree'},{x:1370,y:230,r:44,kind:'tree'},{x:250,y:900,r:44,kind:'tree'},{x:1375,y:940,r:44,kind:'tree'},
 {x:720,y:355,r:29,kind:'pillar'},{x:880,y:355,r:29,kind:'pillar'},{x:720,y:215,r:29,kind:'pillar'},{x:880,y:215,r:29,kind:'pillar'},
 {x:800,y:250,r:44,kind:'shrine'},{x:335,y:630,r:28,kind:'crystal'},{x:1260,y:650,r:28,kind:'crystal'}
] as const;
export function canStand(p:Point){
 return Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=WORLD.radius&&p.y>=WORLD.radius&&p.x<=WORLD.width-WORLD.radius&&p.y<=WORLD.height-WORLD.radius&&obstacles.every(o=>(p.x-o.x)**2+(p.y-o.y)**2>=(o.r+WORLD.radius)**2);
}
function directionVector(dirs:ReadonlySet<Direction>):Point{
 const x=Number(dirs.has('right'))-Number(dirs.has('left'));
 const y=Number(dirs.has('down'))-Number(dirs.has('up'));
 const length=Math.hypot(x,y);
 return length?{x:x/length,y:y/length}:{x:0,y:0};
}
function firstContact(p:Point,dx:number,dy:number){
 const length=dx*dx+dy*dy;
 let first=1, hit:typeof obstacles[number]|undefined;
 for(const o of obstacles){
  const x=p.x-o.x,y=p.y-o.y,r=o.r+WORLD.radius;
  const toward=x*dx+y*dy;
  if(toward>=0)continue;
  const offset=x*x+y*y-r*r,discriminant=toward*toward-length*offset;
  if(discriminant<=0)continue;
  const contact=Math.max(0,(-toward-Math.sqrt(discriminant))/length);
  if(contact<first){first=contact;hit=o;}
 }
 return {first,hit};
}
function slide(p:Point,dx:number,dy:number,velocity:Point){
 let {x,y}=p;
 let {x:vx,y:vy}=velocity;
 // Remove only the inward component at a curved contact, keeping tangential motion.
 for(let i=0;i<3&&Math.hypot(dx,dy)>1e-6;i++){
  const {first,hit}=firstContact({x,y},dx,dy);
  if(!hit){x+=dx;y+=dy;break;}
  const nx=(x+dx*first-hit.x)/(hit.r+WORLD.radius);
  const ny=(y+dy*first-hit.y)/(hit.r+WORLD.radius);
  const safe=Math.max(0,first-1e-6);
  x+=dx*safe;y+=dy*safe;
  dx*=1-first;dy*=1-first;
  const inward=Math.min(0,dx*nx+dy*ny);
  dx-=inward*nx;dy-=inward*ny;
  const speedInward=Math.min(0,vx*nx+vy*ny);
  vx-=speedInward*nx;vy-=speedInward*ny;
 }
 const boundX=Math.max(WORLD.radius,Math.min(WORLD.width-WORLD.radius,x));
 const boundY=Math.max(WORLD.radius,Math.min(WORLD.height-WORLD.radius,y));
 return {position:{x:boundX,y:boundY},velocity:{x:boundX===x?vx:0,y:boundY===y?vy:0}};
}
export function move(p:Point,dirs:ReadonlySet<Direction>,deltaMs:number,running=false):Point{
 if(!Number.isFinite(deltaMs)||deltaMs<=0)return {...p};
 const {x,y}=directionVector(dirs);
 if(!x&&!y)return {...p};
 const distance=(running?WORLD.runSpeed:WORLD.speed)*Math.min(deltaMs,50)/1000;
 return slide(p,x*distance,y*distance,{x:0,y:0}).position;
}

type WalkState={position:Point;velocity:Point};
const WALK_STEP_MS=1000/60;
function walkAxis(velocity:number,target:number,ms:number){
 const response=target===0?25:velocity*target<0?15:26;
 const time=ms/1000,retention=Math.exp(-ms/response);
 const speed=target+(velocity-target)*retention;
 const offset=target*time+(velocity-target)*response/1000*(1-retention);
 return {speed:target===0&&Math.abs(speed)<4?0:speed,offset};
}

// Input response for local exploration; combat coordinates remain server-authoritative.
export function stepWalk(state:WalkState,dirs:ReadonlySet<Direction>,deltaMs:number,running=false):WalkState{
 if(!Number.isFinite(deltaMs)||deltaMs<=0)return state;
 if(!dirs.size&&!state.velocity.x&&!state.velocity.y)return state;
 const aim=directionVector(dirs);
 const speed=running?WORLD.runSpeed:WORLD.speed;
 const targetX=aim.x*speed,targetY=aim.y*speed;
 let current=state,remaining=Math.min(deltaMs,50);
 while(remaining>0){
  const ms=Math.min(remaining,WALK_STEP_MS);
  const x=walkAxis(current.velocity.x,targetX,ms);
  const y=walkAxis(current.velocity.y,targetY,ms);
  current=slide(current.position,x.offset,y.offset,{x:x.speed,y:y.speed});
  remaining-=ms;
 }
 return current;
}

export function cameraFor(p:Point){
 return {x:Math.max(0,Math.min(WORLD.width-VIEW.width,p.x-VIEW.width/2)),y:Math.max(0,Math.min(WORLD.height-VIEW.height,p.y-VIEW.height/2))};
}
export const keyDirection=(key:string):Direction|undefined=>({w:'up',a:'left',s:'down',d:'right',arrowup:'up',arrowleft:'left',arrowdown:'down',arrowright:'right'} as Record<string,Direction>)[key.toLowerCase()];
export type GraphicsSettings={fps:30|60|120|0;quality:'low'|'high';reduced:boolean};
export function parseSettings(raw:unknown,reducedDefault=false):GraphicsSettings{
 const r=raw&&typeof raw==='object'?raw as Partial<GraphicsSettings>:{};
 return {fps:r.fps===30||r.fps===60||r.fps===120||r.fps===0?r.fps:60,quality:r.quality==='low'?'low':'high',reduced:typeof r.reduced==='boolean'?r.reduced:reducedDefault};
}
