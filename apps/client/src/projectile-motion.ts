import {ARENA,pillars,segmentCircle,type SpatialState} from '../../../packages/game-core/src/spatial-combat.ts';

type ProjectilePath={x:number;y:number;dx:number;dy:number;seconds:number;edge:number};

// Trace once per authoritative snapshot. Interpolation never passes the first obstacle.
export function traceProjectile(shot:SpatialState['shots'][number]):ProjectilePath{
 const speed=Math.hypot(shot.vx,shot.vy);
 const seconds=speed>0?Math.min(.19,Math.max(0,shot.remaining/speed)):0;
 const dx=shot.vx*seconds,dy=shot.vy*seconds;
 let edge=1;
 if(seconds>0){
  const end={x:shot.x+dx,y:shot.y+dy};
  for(const pillar of pillars)edge=Math.min(edge,segmentCircle(shot,end,pillar,pillar.r+shot.radius)??1);
 }
 return {x:shot.x,y:shot.y,dx,dy,seconds,edge};
}

export function projectileAt(path:ProjectilePath,elapsedMs:number){
 const t=path.seconds?Math.min(path.edge,Math.max(0,elapsedMs)/1000/path.seconds):0;
 return {
  x:Math.max(0,Math.min(ARENA.width,path.x+path.dx*t)),
  y:Math.max(0,Math.min(ARENA.height,path.y+path.dy*t)),
 };
}
