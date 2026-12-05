export type Point={x:number;y:number};
export type Direction='up'|'down'|'left'|'right';
export type HeroClass='berserker'|'ranger'|'elementalist';
export const WORLD={width:1600,height:1100,radius:14,speed:190,spawn:{x:800,y:650}} as const;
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
function slide(p:Point,dx:number,dy:number):Point{
 const x=Math.max(WORLD.radius,Math.min(WORLD.width-WORLD.radius,p.x+dx));
 const y=Math.max(WORLD.radius,Math.min(WORLD.height-WORLD.radius,p.y+dy));
 const nextX=canStand({x,y:p.y})?x:p.x;
 return {x:nextX,y:canStand({x:nextX,y})?y:p.y};
}
export function move(p:Point,dirs:ReadonlySet<Direction>,deltaMs:number):Point{
 if(!Number.isFinite(deltaMs)||deltaMs<=0)return {...p};
 const {x,y}=directionVector(dirs);
 if(!x&&!y)return {...p};
 const distance=WORLD.speed*Math.min(deltaMs,50)/1000;
 return slide(p,x*distance,y*distance);
}

type WalkState={position:Point;velocity:Point};
const WALK_STEP_MS=1000/60;
function walkAxis(velocity:number,target:number,ms:number){
 const response=target===0?34:velocity*target<0?22:45;
 const time=ms/1000,retention=Math.exp(-ms/response);
 const speed=target+(velocity-target)*retention;
 const offset=target*time+(velocity-target)*response/1000*(1-retention);
 return {speed:target===0&&Math.abs(speed)<4?0:speed,offset};
}

// Input response for local exploration; combat coordinates remain server-authoritative.
export function stepWalk(state:WalkState,dirs:ReadonlySet<Direction>,deltaMs:number):WalkState{
 if(!Number.isFinite(deltaMs)||deltaMs<=0)return state;
 if(!dirs.size&&!state.velocity.x&&!state.velocity.y)return state;
 const aim=directionVector(dirs);
 const targetX=aim.x*WORLD.speed,targetY=aim.y*WORLD.speed;
 let current=state,remaining=Math.min(deltaMs,50);
 while(remaining>0){
  const ms=Math.min(remaining,WALK_STEP_MS);
  const x=walkAxis(current.velocity.x,targetX,ms);
  const y=walkAxis(current.velocity.y,targetY,ms);
  const p=current.position,next=slide(p,x.offset,y.offset);
  current={position:next,velocity:{
   x:Math.abs(next.x-p.x-x.offset)>1e-6?0:x.speed,
   y:Math.abs(next.y-p.y-y.offset)>1e-6?0:y.speed,
  }};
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
