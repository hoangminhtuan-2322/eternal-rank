import Phaser from 'phaser';
import {stableFacing,dodgeMotion} from './foot-placement.ts';
import {PacedGame} from './paced-game.ts';
import {arenaPlayerPose} from './arena-presentation.ts';
import {bossById,type BossId} from '../../../packages/content/src/bosses.ts';
import {ARENA,pillars,spatialWeapons,type SpatialState,type SpatialEvent} from '../../../packages/game-core/src/spatial-combat.ts';
import type {WeaponId} from '../../../packages/game-core/src/combat.ts';
import type {Point,GraphicsSettings} from '../../../packages/game-core/src/exploration.ts';
import {createHero} from './world-art.ts';
import {preloadDirectionalAtlas,createDirectionalView,arenaActions} from './directional-view.ts';
import {arenaTexture} from './terrain-art.ts';
import {classWeapon,bossTextureKey,heroTextureKey,opponentTextureKey,preloadSceneArtwork,weaponDisplay,weaponTextureKey} from './scene-materials.ts';
import {preloadTechniqueArtwork,techniqueTexture,techniques} from './spell-art.ts';
import {smoothMotion} from './visual-motion.ts';
import {boundedFrameDelta,cameraNeeded} from './adaptive-render.ts';
import {traceProjectile,projectileAt} from './projectile-motion.ts';
import {sceneGrade,sceneLight} from './cinematic-light.ts';
import {bossVisual,bossFrame,skillFrame} from './boss-skill-motion.ts';
import {characterPose,crestPose,walkPose} from './character-motion.ts';
import {GAIT_LENGTH} from './hero-kinematics.ts';
const palette:Record<WeaponId,number>={sword:0xe9f2ff,greatsword:0xffb86c,dagger:0xf9efbb,spear:0x99efe0,bow:0xc1ef9e,crossbow:0xf1c692,staff:0x9edbff,spellblade:0xe2b3ff};
type Options={read:()=>SpatialState;move:(p:Point)=>void;ready:()=>void;reduced:boolean;fps?:GraphicsSettings['fps'];low?:boolean;visible?:()=>boolean};
function drawPillars(scene:Phaser.Scene){
 for(const p of pillars){
  const g=scene.add.graphics({x:p.x,y:p.y}).setDepth(p.y);
  g.fillStyle(0x071821,.55).fillEllipse(4,7,p.r*2.5,24);
  g.fillStyle(0x2c414a).fillEllipse(0,2,p.r*2,20);
  g.fillStyle(0x171e2e).fillRoundedRect(-19,-47,38,51,5);
  g.fillStyle(0x526874).fillRoundedRect(-16,-48,32,46,5);
  g.fillStyle(0x809696).fillRect(-13,-43,9,37);
  g.fillStyle(0x98a6a2).fillRoundedRect(-22,-52,44,13,4);
  g.lineStyle(2,0xe4c894,.8).lineBetween(-17,-41,17,-41);
  g.fillStyle(0xb2e6cb).fillTriangle(-4,-32,5,-24,-4,-16);
 }
}

function depthAt(object:Phaser.GameObjects.Components.Depth,y:number,offset=0){
 const depth=Math.floor(y)+offset;
 if(object.depth!==depth)object.setDepth(depth);
}
// Phase 17.3: distinctive enemy silhouettes; their feet remain at the server position.
const outline=0x101522;
function shape(g:Phaser.GameObjects.Graphics,color:number,points:number[],alpha=1){
 g.fillStyle(color,alpha).beginPath().moveTo(points[0],points[1]);
 for(let i=2;i<points.length;i+=2)g.lineTo(points[i],points[i+1]);
 g.closePath().fillPath();
}
function gem(g:Phaser.GameObjects.Graphics,x:number,y:number,r:number,c:number){
 shape(g,outline,[x,y-r-2,x+r*.8+2,y,x,y+r+2,x-r*.8-2,y]);
 shape(g,c,[x,y-r,x+r*.8,y,x,y+r,x-r*.8,y]);
 shape(g,0xe9f4ff,[x,y-r,x,y+r,x-r*.8,y],.75);
}
function foeArt(scene:Phaser.Scene,enemy:SpatialState['enemy']){
 const texture=opponentTextureKey(enemy);
 if(scene.textures.exists(texture)){
  const shadow=scene.add.ellipse(0,3,60,16,0x101522,.55);
  const art=scene.add.image(0,0,texture).setOrigin(.5,1);
  const height=enemy==='training_slime'?44:enemy==='training_wolf'?60:91;
  art.setScale(height/art.height);
  return scene.add.container(0,0,[shadow,art]);
 }
 const g=scene.add.graphics();
 g.fillStyle(0x101522,.55).fillEllipse(0,3,60,16);
 if(enemy==='training_slime'){
  g.fillStyle(outline).fillEllipse(0,-20,66,44);
  g.fillStyle(0x376862).fillEllipse(0,-20,61,40);
  g.fillStyle(0x79c8aa).fillEllipse(-2,-25,53,31);
  g.fillStyle(0xd2f1d4,.63).fillEllipse(-13,-34,23,8);
  g.fillStyle(0x448c7b).fillEllipse(15,-13,22,9);
  for(const [x,y,r] of [[-19,-19,4],[18,-29,3],[9,-7,2]]){g.lineStyle(1,0xdcf8e2,.6).strokeCircle(x,y,r);}
  g.fillStyle(outline).fillEllipse(-11,-21,8,12).fillEllipse(11,-21,8,12);
  g.fillStyle(0xf7ffe5).fillCircle(-12,-24,2).fillCircle(10,-24,2);
  g.lineStyle(1.5,outline).lineBetween(-4,-10,4,-10);
 }else if(enemy==='training_wolf'){
  // Angular ears, mane, forelegs and a separate raised tail.
  shape(g,outline,[-30,-21,-42,-41,-32,-51,-15,-35,20,-38,39,-58,43,-38,34,-20,27,0,14,0,11,-13,-12,-12,-15,0,-28,0]);
  shape(g,0x64738c,[-29,-23,-38,-41,-31,-46,-16,-31,19,-34,38,-53,39,-39,30,-21,24,-3,16,-3,14,-16,-14,-15,-19,-3,-24,-3]);
  shape(g,0x9baac3,[-25,-35,-33,-59,-15,-48,0,-57,15,-48,32,-59,26,-35,30,-22,11,-12,0,-17,-11,-12,-30,-22]);
  shape(g,0x4b5d78,[-29,-53,-18,-45,-25,-39]);shape(g,0x4b5d78,[29,-53,18,-45,25,-39]);
  shape(g,0xd8dce5,[-18,-31,-7,-25,0,-30,7,-25,18,-31,12,-17,0,-13,-12,-17]);
  shape(g,outline,[-17,-35,-5,-32,-8,-27,-16,-29]);shape(g,outline,[17,-35,5,-32,8,-27,16,-29]);
  g.fillStyle(0xe8c47b).fillEllipse(-11,-31,4,3).fillEllipse(11,-31,4,3);
  shape(g,outline,[-5,-21,5,-21,0,-16]);
 }else{
  // Stone sentinel with articulated plates and a luminous core.
  for(const s of [-1,1]){
   shape(g,outline,[s*8,-31,s*26,-31,s*29,-4,s*12,-2]);
   shape(g,0x667182,[s*11,-29,s*23,-28,s*25,-6,s*14,-6]);
   shape(g,outline,[s*20,-67,s*40,-59,s*42,-30,s*30,-23,s*23,-49]);
   shape(g,0x8795a0,[s*23,-63,s*36,-56,s*38,-32,s*31,-28,s*27,-48]);
  }
  shape(g,outline,[-29,-68,0,-78,29,-68,24,-35,0,-24,-24,-35]);
  shape(g,0x697c88,[-25,-66,0,-74,25,-66,21,-38,0,-28,-21,-38]);
  shape(g,0x9daab1,[-24,-65,0,-73,-10,-52,-22,-43]);
  gem(g,0,-49,12,0x83dcca);
  shape(g,outline,[-19,-94,0,-104,19,-94,17,-77,-17,-77]);
  shape(g,0x91a6ad,[-16,-93,0,-100,16,-93,14,-80,-14,-80]);
  g.fillStyle(outline).fillRect(-13,-89,26,7);
  g.fillStyle(0x9af8df).fillRect(-10,-87,20,3);
 }
 return g;
}
function weaponArt(g:Phaser.GameObjects.Graphics,w:WeaponId){
 const c=palette[w];g.clear();
 if(w==='bow'||w==='crossbow'){
  if(w==='crossbow'){
   g.lineStyle(9,outline).lineBetween(-12,0,37,0);
   g.lineStyle(5,0x96724f).lineBetween(-12,0,36,0);
   shape(g,0x8795a6,[7,-5,36,-5,42,0,36,5,7,5]);
   g.lineStyle(5,outline).lineBetween(10,-17,26,0).lineBetween(26,0,10,17);
   g.lineStyle(3,c).lineBetween(10,-17,26,0).lineBetween(26,0,10,17);
   g.lineStyle(1,0xe9e2d3).lineBetween(10,-17,10,17);
  }else{
   g.lineStyle(7,outline).beginPath().arc(7,0,24,-1.15,1.15,false).strokePath();
   g.lineStyle(4,0xa98960).beginPath().arc(7,0,24,-1.15,1.15,false).strokePath();
   g.lineStyle(1.5,c).beginPath().arc(7,0,24,-1.15,1.15,false).strokePath();
   g.lineStyle(1,0xf1e9d6).lineBetween(17,-22,17,22);
  }
 }else if(w==='staff'){
  g.lineStyle(7,outline).lineBetween(-15,0,35,0);
  g.lineStyle(4,0xb39365).lineBetween(-15,0,35,0);
  g.lineStyle(2,c,.8).strokeCircle(35,0,14);
  gem(g,35,0,10,c);
 }else{
  const l=w==='spear'?53:w==='dagger'?20:w==='greatsword'?43:32;
  const h=w==='greatsword'?7:w==='spear'?4:4.5;
  g.lineStyle(6,outline).lineBetween(-12,0,l-6,0);
  g.lineStyle(3,0xa68660).lineBetween(-12,0,l-6,0);
  const x=w==='spear'?l-15:5;
  shape(g,outline,[x,-h-2,l-6,-h-1,l+2,0,l-6,h+1,x,h+2]);
  shape(g,c,[x,-h,l-6,-h,l,0,l-6,h,x,h]);
  shape(g,0xf4f7fa,[x,-h,l-6,-h,l,0,x,0],.8);
  g.lineStyle(5,outline).lineBetween(4,-10,4,10);
  g.lineStyle(3,0xd5b477).lineBetween(4,-9,4,9);
  if(w==='spellblade'){g.lineStyle(2,c,.75).strokeCircle(l-7,0,11);gem(g,l-7,0,5,c);}
 }
}
function bossArt(scene:Phaser.Scene,state:SpatialState){
 const b=bossById(state.dungeon?.id);if(!b)return foeArt(scene,state.enemy);
 const texture=bossTextureKey(b.id);
 if(scene.textures.exists(texture)){
  const shadow=scene.add.ellipse(0,3,70,19,0x101522,.60);
  const art=scene.add.image(0,0,texture).setOrigin(.5,1);
  art.setScale(112/art.height);
  return scene.add.container(0,0,[shadow,art]);
 }
 const c=b.color;
 if(b.id==='moss_king'){
  const body=scene.add.container(0,0,[foeArt(scene,state.enemy)]);
  const g=scene.add.graphics();
  body.add(g);
  for(let i=0;i<5;i++){const x=-24+i*12;shape(g,outline,[x-7,-37,x,-66+(i%2)*10,x+7,-37]);shape(g,c,[x-4,-39,x,-61+(i%2)*10,x+4,-39]);}
  gem(g,0,-33,7,0xe2cc91);return body;
 }
 if(b.id==='moonfang'){
  const body=scene.add.container(0,0,[foeArt(scene,state.enemy)]);
  const g=scene.add.graphics();
  body.add(g);
  for(const s of [-1,1]){shape(g,outline,[s*19,-43,s*37,-70,s*31,-29,s*14,-18]);shape(g,c,[s*22,-43,s*33,-61,s*28,-31,s*17,-24]);}
  g.lineStyle(2,0xe4efff).beginPath().arc(0,-45,11,.15,Math.PI-.15,false).strokePath();return body;
 }
 const g=scene.add.graphics();
 g.fillStyle(outline,.55).fillEllipse(0,3,72,18);
 if(b.id==='storm_wyrm'){
  // Swept wings and a dragon head, not a recolored humanoid.
  for(const s of [-1,1]){
   shape(g,outline,[s*8,-58,s*48,-95,s*57,-66,s*46,-46,s*25,-43,s*20,-28]);
   shape(g,0x304969,[s*11,-57,s*46,-89,s*53,-66,s*43,-49,s*24,-47,s*19,-32]);
   g.lineStyle(2,c,.9).lineBetween(s*13,-56,s*45,-87).lineBetween(s*13,-56,s*43,-49);
  }
  shape(g,outline,[-22,-53,-19,-76,0,-91,19,-76,22,-53,17,-27,8,-10,-8,-10,-17,-27]);
  shape(g,0x456584,[-18,-53,-16,-74,0,-86,16,-74,18,-53,14,-30,7,-14,-7,-14,-14,-30]);
  for(const s of [-1,1]){shape(g,c,[s*9,-76,s*22,-99,s*17,-72]);g.fillStyle(0xf3f7ff).fillEllipse(s*8,-72,7,4);}
  gem(g,0,-42,10,c);
  for(let i=0;i<3;i++)g.lineStyle(2,c,.8).lineBetween(-8,-30+i*6,0,-26+i*6).lineBetween(0,-26+i*6,8,-30+i*6);
 }else if(b.id==='void_emperor'){
  shape(g,outline,[-17,-83,-37,-62,-43,-6,-18,-13,0,-4,18,-13,43,-6,37,-62,17,-83]);
  shape(g,0x332343,[-14,-80,-32,-60,-37,-12,-17,-19,0,-10,17,-19,37,-12,32,-60,14,-80]);
  shape(g,0x694379,[-13,-76,-26,-54,-22,-25,-10,-15,0,-31,10,-15,22,-25,26,-54,13,-76]);
  for(const s of [-1,1]){shape(g,c,[s*14,-66,s*33,-75,s*29,-54,s*12,-48]);g.lineStyle(2,c,.7).lineBetween(s*30,-47,s*35,-15);}
  shape(g,outline,[-21,-93,0,-109,21,-93,17,-71,-17,-71]);
  shape(g,0x79518e,[-18,-92,0,-104,18,-92,14,-75,-14,-75]);
  g.fillStyle(outline).fillRect(-12,-88,24,10);g.fillStyle(c).fillRect(-9,-85,18,3);
  gem(g,0,-56,12,c);
  for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4;gem(g,Math.cos(a)*36,-52+Math.sin(a)*38,5,c);}
 }else{
  // Obsidian guardian: broad fractured armor and asymmetrical shoulders.
  for(const s of [-1,1]){
   shape(g,outline,[s*7,-34,s*28,-35,s*31,-4,s*12,-2]);
   shape(g,0x514b68,[s*11,-32,s*24,-31,s*27,-6,s*15,-6]);
   shape(g,outline,[s*15,-71,s*38,-84,s*47,-59,s*40,-25,s*26,-19]);
   shape(g,0x625b81,[s*19,-69,s*35,-78,s*42,-58,s*36,-28,s*28,-25]);
   g.lineStyle(2,c,.85).lineBetween(s*31,-69,s*28,-51).lineBetween(s*28,-51,s*36,-39);
  }
  shape(g,outline,[-31,-74,0,-83,31,-74,24,-35,0,-23,-24,-35]);
  shape(g,0x595371,[-27,-71,0,-79,27,-71,20,-38,0,-28,-20,-38]);
  gem(g,0,-53,15,c);
  shape(g,outline,[-20,-96,0,-108,20,-96,17,-77,-17,-77]);
  shape(g,0x7b7494,[-16,-95,0,-103,16,-95,13,-80,-13,-80]);
  g.fillStyle(outline).fillRect(-12,-91,24,8);g.fillStyle(c).fillRect(-9,-89,18,3);
 }
 return g;
}
// One baked upper-body sigil per active boss; actual warning geometry is separate.
function bossHaloTexture(scene:Phaser.Scene,id:BossId){
 const key='u4-boss-halo-'+id;
 if(scene.textures.exists(key))return key;
 const p=bossVisual[id],c=bossById(id)?.color??0xdac5ff,g=scene.make.graphics({x:0,y:0},false);
 g.fillStyle(c,.10).fillCircle(64,64,58);
 g.lineStyle(2,c,.9).strokeCircle(64,64,49);
 g.lineStyle(1,c,.55).strokeCircle(64,64,40);
 for(let i=0;i<p.marks;i++){
  const a=i*Math.PI*2/p.marks,dx=Math.cos(a),dy=Math.sin(a),x=64+dx*49,y=64+dy*49;
  const point=(r:number,w:number)=>[x+dx*r-dy*w,y+dy*r+dx*w];
  const polygon=(points:number[][])=>shape(g,c,points.flat(),.95);
  if(p.shape==='leaf')polygon([point(-7,0),point(0,4),point(9,0),point(0,-4)]);
  else if(p.shape==='fang')polygon([point(-6,-5),point(9,0),point(-6,5)]);
  else if(p.shape==='shard')polygon([point(-9,0),point(0,5),point(9,0),point(1,-4)]);
  else if(p.shape==='bolt')polygon([point(-8,4),point(1,-3),point(1,2),point(9,-4),point(0,5)]);
  else{g.fillStyle(c,.85).fillCircle(x,y,5);g.fillStyle(outline,.95).fillCircle(x,y,2);}
 }
 g.generateTexture(key,128,128);g.destroy();return key;
}
// Phase 17.4 — bounded client-only effects, based on confirmed server events.
type Impact={x:number;y:number;at:number;id:number;color:number;kind:'hit'|'enemy_hit'|'phase'|'guard'};
function strokeArc(g:Phaser.GameObjects.Graphics,x:number,y:number,r:number,start:number,end:number,w:number,c:number,a:number){
 g.lineStyle(w,c,a).beginPath().arc(x,y,r,start,end,false).strokePath();
}
function combatTrail(g:Phaser.GameObjects.Graphics,w:WeaponId,v:SpatialEvent,aim:number,age:number,reduced:boolean,painted:boolean){
 const c=palette[w],t=Math.max(0,Math.min(1,age/430)),a=(reduced?.75:1-t)*(painted?.33:1),skill=v.kind==='skill';
 const x=v.x,y=v.y-25,range=spatialWeapons[w].range;
 const core=0xfff5df;
 if(w==='sword'||w==='greatsword'||w==='dagger'){
  const r=w==='greatsword'?64:w==='dagger'?32:42;
  const spread=skill?1.24:1.05,mid=aim+(reduced?0:(t-.5)*.55);
  strokeArc(g,x,y,r,mid-spread,mid+spread,skill?19:13,c,a*.17);
  strokeArc(g,x,y,r,mid-spread,mid+spread,skill?8:5,c,a*.9);
  strokeArc(g,x,y,r-3,mid-spread*.8,mid+spread*.8,2,core,a*.85);
  if(w==='dagger')strokeArc(g,x,y,r-10,mid-1,mid+.7,3,c,a*.8);
 }else if(w==='spellblade'){
  g.lineStyle(5,c,a*.2).strokeCircle(x,y,45);
  g.lineStyle(2,c,a*.85).strokeCircle(x,y,43).strokeCircle(x,y,31);
  for(let i=0;i<6;i++){
   const q=i*Math.PI/3+(reduced?0:t*.6);
   const px=x+Math.cos(q)*43,py=y+Math.sin(q)*43;
   shape(g,c,[px,py-4,px+4,py,px,py+4,px-4,py],a*.8);
  }
  g.lineStyle(skill?7:4,c,a).lineBetween(x,y,x+Math.cos(aim)*range*.65,y+Math.sin(aim)*range*.65);
 }else if(w==='staff'){
  const px=x+Math.cos(aim)*30,py=y+Math.sin(aim)*30;
  g.fillStyle(c,a*.13).fillCircle(px,py,skill?27:23);
  g.lineStyle(2,c,a*.8).strokeCircle(px,py,skill?22:17);
  gem(g,px,py,skill?12:8,c);
 }else{
  // Short visual trails, not new collision or attack indicators.
  const len=w==='spear'?range:60,dx=Math.cos(aim),dy=Math.sin(aim);
  const ex=x+dx*len,ey=y+dy*len,side=skill?8:5;
  shape(g,c,[x-dy*side,y+dx*side,ex,ey,x+dy*side,y-dx*side],a*.25);
  g.lineStyle(skill?5:3,c,a*.9).lineBetween(x,y,ex,ey);
  g.lineStyle(1.5,core,a*.9).lineBetween(x+dx*8,y+dy*8,ex,ey);
 }
}
function drawImpact(g:Phaser.GameObjects.Graphics,impact:Impact,time:number,reduced:boolean){
 const t=Math.max(0,Math.min(1,(time-impact.at)/440)),a=(1-t)*.85;
 const x=impact.x,y=impact.y-22,c=impact.color;
 if(reduced){
  g.lineStyle(2,c,a).strokeCircle(x,y,15);return;
 }
 if(impact.kind==='guard'){
  const r=19+t*23,spin=t*.35;
  strokeArc(g,x,y,r,spin-.8,spin+.8,3,c,a);
  strokeArc(g,x,y,r,Math.PI+spin-.8,Math.PI+spin+.8,3,c,a);
  g.lineStyle(1,0xe1f5ec,a*.55).strokeCircle(x,y,r-5);
  return;
 }
 const phase=impact.kind==='phase';
 const r=8+t*(phase?34:23);
 g.lineStyle(7,c,a*.14).strokeCircle(x,y,r);
 g.lineStyle(2,c,a*.65).strokeCircle(x,y,r);
 if(phase){
  g.lineStyle(1.5,0xf2e3bf,a*.75).strokeCircle(x,y,r*.72);
 }else{
  const flare=7*(1-t)+2;
  shape(g,0xffe9c9,[x-flare*2,y,x,y-flare,x+flare*2,y,x,y+flare],a*.74);
 }
 const count=phase?10:6;
 for(let i=0;i<count;i++){
  const q=i*Math.PI*2/count+(impact.id%7)*.31,dist=8+t*(25+(i%3)*6);
  const dx=Math.cos(q),dy=Math.sin(q),px=x+dx*dist,py=y+dy*dist;
  g.lineStyle(2,c,a).lineBetween(px,py,px+dx*(7*(1-t)+2),py+dy*(7*(1-t)+2));
 }
}
const DODGE_POSE_MS=170;
const DODGE_COLOR=0xa5e7df;

function drawDodge(g:Phaser.GameObjects.Graphics,event:SpatialEvent,time:number,started:number,reduced:boolean){
 const dx=event.tx!-event.x,dy=event.ty!-event.y;
 const length=Math.hypot(dx,dy);if(!Number.isFinite(length)||length<.001)return;
 const nx=-dy/length,ny=dx/length;
 const t=Math.min(1,(time-started)/310),alpha=1-t;
 const x=event.x,y=event.y-10;
 if(reduced){
  g.lineStyle(2,DODGE_COLOR,alpha*.65).strokeEllipse(event.tx!,event.ty!,27,12);
  return;
 }
 const endX=x+dx*Math.min(1,t*1.85),endY=y+dy*Math.min(1,t*1.85);
 g.lineStyle(14,DODGE_COLOR,alpha*.13).lineBetween(x,y,endX,endY);
 g.lineStyle(3,0xd6fff3,alpha*.7).lineBetween(x,y,endX,endY);
 g.lineStyle(1,DODGE_COLOR,alpha*.55).strokeEllipse(x,y+10,18+39*t,8+18*t);
 for(let i=0;i<9;i++){
  const u=i/8*Math.min(1,t*1.85),scatter=((i*13)%17-8)*(1+t);
  const px=x+dx*u+nx*scatter,py=y+dy*u+ny*scatter;
  g.fillStyle(i%3===0?0xf6e5ba:DODGE_COLOR,alpha*.57).fillCircle(px,py,i%3===0?2:1.3);
 }
}

function drawHazard(g:Phaser.GameObjects.Graphics,{x,y,r,pattern}:NonNullable<NonNullable<SpatialState['dungeon']>['hazard']>){
 const fill=0xdb3c59,edge=0xffa17d,shadow=0x421a33;
 if(pattern==='cross'){
  const arm=r*1.7,half=r*.23;
  const corners=[
   [-half,-arm],[half,-arm],[half,-half],[arm,-half],[arm,half],[half,half],
   [half,arm],[-half,arm],[-half,half],[-arm,half],[-arm,-half],[-half,-half],
  ].map(([dx,dy])=>({x:x+dx,y:y+dy}));
  g.fillStyle(fill,.38).fillPoints(corners,true);
  g.lineStyle(5,shadow,.9).strokePoints(corners,true);
  g.lineStyle(2,edge,.95).strokePoints(corners,true);
  for(const side of [-1,1]){
   g.lineStyle(1,edge,.7).lineBetween(x+side*half*1.6,y,x+side*arm*.9,y);
   g.lineBetween(x,y+side*half*1.6,x,y+side*arm*.9);
  }
  return;
 }
 if(pattern==='ring'){
  g.lineStyle(r*.52,fill,.38).strokeCircle(x,y,r*.74);
  g.lineStyle(5,shadow,.9).strokeCircle(x,y,r*.48);
  g.lineStyle(2,edge,.95).strokeCircle(x,y,r*.48);
 }else{
  g.fillStyle(fill,.38).fillCircle(x,y,r);
  g.lineStyle(1,edge,.65).lineBetween(x-6,y,x+6,y).lineBetween(x,y-6,x,y+6);
 }
 g.lineStyle(5,shadow,.9).strokeCircle(x,y,r);
 g.lineStyle(2,edge,.95).strokeCircle(x,y,r);
 for(let i=0;i<12;i++){
  const angle=i*Math.PI/6,dx=Math.cos(angle),dy=Math.sin(angle);
  g.lineStyle(2,edge,.8).lineBetween(x+dx*r*.88,y+dy*r*.88,x+dx*r*.95,y+dy*r*.95);
 }
}

class SpatialScene extends Phaser.Scene{
 private foeKey='';
 private arenaKey='';
 private floor!:Phaser.GameObjects.Image;
 private groundFx!:Phaser.GameObjects.Graphics;
 private groundKey='';
 private directional?:ReturnType<typeof createDirectionalView>;
 private hero!:ReturnType<typeof createHero>;private enemy!:Phaser.GameObjects.Graphics|Phaser.GameObjects.Container;private weapon!:Phaser.GameObjects.Container;private weaponVector!:Phaser.GameObjects.Graphics;private paintedWeapon?:Phaser.GameObjects.Image;private fx!:Phaser.GameObjects.Graphics;
 private impacts:Impact[]=[];
 private snapshot?:SpatialState;
 private snapshotAt=0;
 private shotPaths:ReturnType<typeof traceProjectile>[]=[];
 private impactLight?:Phaser.GameObjects.Image;
 private dodgePose?:{event:SpatialEvent;at:number;x:number;y:number};
 private dodgeEchoes:Phaser.GameObjects.Image[]=[];
 private technique?:{strike:Phaser.GameObjects.Image;echo:Phaser.GameObjects.Image;halo:Phaser.GameObjects.Image;impact:Phaser.GameObjects.Image};
 private firstRenderPending=true;
 private motion=0;
 private gait=0;
 private heading:Point={x:1,y:0};
 private correction:Point={x:0,y:0};
 private bossHalo?:Phaser.GameObjects.Image;
 private bossHaloId?:BossId;
 private phaseAt=-10000;
 private heroHitAt=-1000;private foeHitAt=-1000;
 private shown=0;private effect:SpatialEvent|undefined;private effectAt=0;private numbers:Phaser.GameObjects.Text[]=[];private aim=0;private lastWeapon:WeaponId|undefined;
 constructor(private readonly opt:Options){super('SpatialTraining');}
 preload(){const state=this.opt.read();preloadSceneArtwork(this,state.kind,{weapon:state.weapon,boss:state.dungeon?.id});preloadTechniqueArtwork(this,state.weapon);preloadDirectionalAtlas(this,state.kind,arenaActions,this.opt.reduced);}
 create(){
  const state=this.opt.read();
  this.floor=this.add.image(0,0,arenaTexture(this,bossById(state.dungeon?.id)?.color)).setOrigin(0).setDepth(-10);
  this.arenaKey=state.dungeon?.id??'';
  drawPillars(this);
  this.groundFx=this.add.graphics().setDepth(-5);
  if(!this.opt.low){
   sceneGrade(this,ARENA.width,ARENA.height,ARENA.height+4);
   if(!this.opt.reduced)this.impactLight=sceneLight(this,'warm')?.setVisible(false).setDepth(-4);
  }
  this.hero=createHero(this,state.kind,false,!this.opt.low&&!this.opt.reduced);
  this.directional=createDirectionalView(this,this.hero);
  this.hero.root.setPosition(state.player.x,state.player.y).setScale(.82);
  const artwork=heroTextureKey(state.kind);
  if(!this.opt.reduced&&!this.opt.low&&this.textures.exists(artwork)){
   for(let i=0;i<3;i++){
    const echo=this.add.image(0,0,artwork).setOrigin(.5,1).setVisible(false);
    echo.setScale(86/echo.height);
    this.dodgeEchoes.push(echo);
   }
  }
  this.foeKey=state.dungeon?.room===3?state.dungeon.id:state.enemy;
  this.enemy=(state.dungeon?.room===3?bossArt(this,state):foeArt(this,state.enemy)).setPosition(state.foe.x,state.foe.y);
  this.weaponVector=this.add.graphics();
  this.weapon=this.add.container(0,0,[this.weaponVector]);
  this.fx=this.add.graphics().setDepth(ARENA.height+20);
  const spark=techniqueTexture('spark');
  if(this.textures.exists(spark)){
   const layer=(depth:number)=>this.add.image(0,0,spark).setDepth(depth).setVisible(false);
   this.technique={strike:layer(ARENA.height+19),echo:layer(ARENA.height+18),halo:layer(ARENA.height+17),impact:layer(ARENA.height+21)};
  }
  this.syncBossHalo(state.dungeon?.id);
  this.shown=Math.max(0,state.eventId-1);
  this.input.on('pointerdown',(p:Phaser.Input.Pointer)=>this.opt.move({x:Math.round(p.worldX),y:Math.round(p.worldY)}));
  this.game.events.once(Phaser.Core.Events.POST_RENDER,()=>{this.firstRenderPending=false;this.opt.ready();});
 }
 private syncBossHalo(id?:BossId){
  if(this.bossHaloId===id)return;
  if(this.bossHalo){
   const key=this.bossHalo.texture.key;
   this.bossHalo.destroy();this.bossHalo=undefined;this.textures.remove(key);
  }
  this.bossHaloId=id;
  if(id&&!this.opt.low)this.bossHalo=this.add.image(0,0,bossHaloTexture(this,id)).setVisible(false);
 }
 private paintTechnique(weapon:WeaponId,age:number){
  const layers=this.technique,event=this.effect;
  if(!layers)return false;
  const frame=skillFrame(weapon,age,event?.kind==='skill',!!this.opt.low,this.opt.reduced);
  const data=techniques[weapon],key=techniqueTexture(data.art);
  const show=!!event&&frame.visible&&this.textures.exists(key);
  layers.strike.setVisible(show);
  const halo=show&&frame.halo&&this.textures.exists(techniqueTexture('sigil'));
  const echo=show&&frame.echo;
  layers.halo.setVisible(halo);layers.echo.setVisible(echo);
  if(!show||!event)return false;
  const t=age/460,{alpha,expansion,drift}=frame,aim=this.aim;
  const x=event.x+Math.cos(aim)*data.distance*drift;
  const y=event.y-25+Math.sin(aim)*data.distance*drift;
  const angle=aim+data.roll+frame.roll;
  if(layers.strike.texture.key!==key)layers.strike.setTexture(key);
  layers.strike.setVisible(true).setPosition(x,y).setRotation(angle)
   .setDisplaySize(data.width*expansion,data.height*expansion).setAlpha(alpha);
  if(halo){
   const rune=techniqueTexture('sigil');
   if(layers.halo.texture.key!==rune)layers.halo.setTexture(rune);
   layers.halo.setVisible(true).setPosition(event.x,event.y-15)
    .setDisplaySize(72+85*t,72+85*t).setRotation(aim+t*.66).setAlpha(alpha*.49);
  }
  if(echo){
   if(layers.echo.texture.key!==key)layers.echo.setTexture(key);
   layers.echo.setVisible(true).setPosition(x-9*Math.sin(aim),y+9*Math.cos(aim))
    .setRotation(aim-data.roll).setDisplaySize(data.width*expansion*.86,data.height*expansion*.87).setAlpha(alpha*.53);
  }
  return true;
 }
 private paintHit(time:number){
  const layer=this.technique?.impact;
  if(!layer&&!this.impactLight)return;
  let hit:Impact|undefined;
  for(let i=this.impacts.length-1;i>=0;i--){
   const item=this.impacts[i];
   if(item.kind==='hit'||item.kind==='enemy_hit'||item.kind==='phase'){hit=item;break;}
  }
  const lifetime=hit?time-hit.at:400;
  layer?.setVisible(!!hit&&lifetime<320);
  this.impactLight?.setVisible(!!hit&&lifetime<320);
  if(!hit||lifetime>=320)return;
  const t=lifetime/320,scale=this.opt.reduced?.72:.58+t*.82;
  const size=(hit.kind==='phase'?116:72)*scale;
  this.impactLight?.setPosition(hit.x,hit.y+4).setDisplaySize(size*2.6,size*1.35).setAlpha(.52*(1-t)**2);
  layer?.setPosition(hit.x,hit.y-20).setRotation(this.opt.reduced?0:hit.id*.32)
   .setDisplaySize(size,size).setAlpha((1-t)*(this.opt.reduced?.34:.9));
 }
 update(time:number,dt:number){const s=this.opt.read(),p=this.hero.root;
 const visible=cameraNeeded(this.firstRenderPending,this.opt.visible?.()!==false);
 if(this.cameras.main.visible!==visible)this.cameras.main.setVisible(visible);
 // Keep authoritative snapshots and combat presentation clocks advancing offscreen.
 const previousSnapshot=this.snapshot;
 const snapshotChanged=s!==previousSnapshot;
 const roomChanged=!!previousSnapshot&&previousSnapshot.dungeon?.room!==s.dungeon?.room;
 const previousPose=snapshotChanged&&previousSnapshot ? arenaPlayerPose(previousSnapshot,time-this.snapshotAt) : undefined;
 if(snapshotChanged){
  this.snapshot=s;this.snapshotAt=time;
  if(!this.opt.reduced)this.shotPaths=s.shots.map(traceProjectile);
 }
 const arenaKey=s.dungeon?.id??'';
 if(arenaKey!==this.arenaKey){
  const previousTexture=this.floor.texture.key;
  const nextTexture=arenaTexture(this,bossById(arenaKey)?.color);
  if(nextTexture!==previousTexture){
   this.floor.setTexture(nextTexture);
   this.textures.remove(previousTexture);
  }
  this.arenaKey=arenaKey;
  this.syncBossHalo(s.dungeon?.id);
 }
 const key=s.dungeon?.room===3?s.dungeon.id:s.enemy;if(key!==this.foeKey){this.phaseAt=-10000;this.foeHitAt=-1000;this.enemy.destroy();this.enemy=(s.dungeon?.room===3?bossArt(this,s):foeArt(this,s.enemy)).setPosition(s.foe.x,s.foe.y);this.foeKey=key;}const e=this.enemy;
 const frame=boundedFrameDelta(dt,100),k=this.opt.reduced?1:1-Math.exp(-frame/65);
 const px=p.x,py=p.y;
 if(roomChanged){
  this.dodgePose=undefined;
  this.correction={x:0,y:0};
  this.gait=0;
  this.motion=0;
 }
 // Start a confirmed dodge before applying the new snapshot's endpoint.
 const newDodge=snapshotChanged&&!roomChanged ? s.events.find(event=>event.id>this.shown
  &&event.kind==='dodge'&&event.tx!==undefined&&event.ty!==undefined&&s.now-event.at<550) : undefined;
 if(newDodge)this.dodgePose={event:newDodge,at:time,x:p.x,y:p.y};
 const dash=this.dodgePose;
 if(dash&&!this.opt.reduced&&time-dash.at<DODGE_POSE_MS){
  const progress=dodgeMotion((time-dash.at)/DODGE_POSE_MS).travel;
  p.setPosition(Phaser.Math.Linear(dash.x,dash.event.tx!,progress),Phaser.Math.Linear(dash.y,dash.event.ty!,progress));
 }else if(dash&&!this.opt.reduced&&time-dash.at<DODGE_POSE_MS+frame){
  p.setPosition(dash.event.tx!,dash.event.ty!);
  this.correction={x:0,y:0};
 }else if(this.opt.reduced||roomChanged||s.outcome!=='active'){
  p.setPosition(s.player.x,s.player.y);
 }else{
  const target=arenaPlayerPose(s,time-this.snapshotAt);
  if(previousPose){
   const dx=previousPose.x+this.correction.x-target.x;
   const dy=previousPose.y+this.correction.y-target.y;
   // Blend ordinary clock differences. Reset discontinuities after a stale connection.
   this.correction=Math.hypot(dx,dy)<32?{x:dx,y:dy}:{x:0,y:0};
  }
  this.correction.x=smoothMotion(this.correction.x,0,frame,100);
  this.correction.y=smoothMotion(this.correction.y,0,frame,100);
  p.setPosition(target.x+this.correction.x,target.y+this.correction.y);
 }
 e.setPosition(Phaser.Math.Linear(e.x,s.foe.x,k),Phaser.Math.Linear(e.y,s.foe.y,k));
 depthAt(p,p.y);
 depthAt(e,e.y,.2);
 depthAt(this.weapon,p.y,.1);
 const travel=roomChanged||s.outcome!=='active'||(dash&&time-dash.at<DODGE_POSE_MS+frame)?0:Math.hypot(p.x-px,p.y-py);
 const speed=frame>0?Math.min(1,travel*1000/(frame*ARENA.playerSpeed)):0;
 this.motion=smoothMotion(this.motion,speed,frame,58);
 this.gait=(this.gait+travel)%GAIT_LENGTH;
 if(travel>.001){
  this.heading.x=smoothMotion(this.heading.x,(p.x-px)/travel,frame,40);
  this.heading.y=smoothMotion(this.heading.y,(p.y-py)/travel,frame,40);
 }
 const activeDash=!this.opt.reduced&&dash&&time-dash.at<DODGE_POSE_MS?dash:undefined;
 const dashX=activeDash?activeDash.event.tx!-activeDash.x:0,dashY=activeDash?activeDash.event.ty!-activeDash.y:0;
 const dashLength=Math.max(1,Math.hypot(dashX,dashY));
 const pendingStrike=snapshotChanged?s.events.filter(event=>event.id>this.shown&&(event.kind==='attack'||event.kind==='skill')).at(-1):undefined;
 const busyPose=!!pendingStrike||!!this.effect&&time-this.effectAt<430;
 if(activeDash){
  this.hero.body.scaleX=stableFacing(this.hero.body.scaleX,dashX,dashY);
 }else if(pendingStrike&&pendingStrike.tx!==undefined&&pendingStrike.ty!==undefined){
  this.hero.body.scaleX=stableFacing(this.hero.body.scaleX,pendingStrike.tx-pendingStrike.x,pendingStrike.ty-pendingStrike.y);
 }else if(busyPose){
  this.hero.body.scaleX=stableFacing(this.hero.body.scaleX,Math.cos(this.aim),Math.sin(this.aim));
 }else if(s.guardUntil>s.now){
  this.hero.body.scaleX=stableFacing(this.hero.body.scaleX,e.x-p.x,e.y-p.y);
 }else if(this.motion>.22){
  this.hero.body.scaleX=stableFacing(this.hero.body.scaleX,this.heading.x,this.heading.y);
 }
 const dungeon=s.dungeon?.room===3?s.dungeon:undefined;
 if(dungeon){
  const pose=bossFrame(dungeon.id,dungeon.phase,s.enemyHp,s.outcome==='active',!!this.opt.low,this.opt.reduced,time,time-this.phaseAt,time-this.foeHitAt);
  e.setScale(pose.scaleX,pose.scaleY);
  if(this.bossHalo){
   this.bossHalo.setVisible(pose.auraVisible);
   if(pose.auraVisible){
    const size=96*pose.scaleY*pose.auraScale;
    this.bossHalo.setPosition(e.x,e.y-54*pose.scaleY).setDepth(Math.floor(e.y)-.1)
     .setDisplaySize(size,size).setAlpha(pose.auraAlpha).setRotation(pose.auraRotation);
   }
  }
 }else{
  e.setScale(this.opt.reduced?1:1+Math.sin(time*.006)*.025,1);
  this.bossHalo?.setVisible(false);
 }
 if(snapshotChanged)for(const event of s.events)if(event.id>this.shown){
  if(event.kind==='room'){this.dodgePose=undefined;this.phaseAt=-10000;}
  if(event.kind==='phase'&&s.dungeon?.room===3&&s.now-event.at>=0&&s.now-event.at<600)this.phaseAt=time-(s.now-event.at);
  if(event.kind==='attack'||event.kind==='skill'){
   this.effect=event;this.effectAt=time;
   if(event.tx!==undefined&&event.ty!==undefined){
    this.aim=Math.atan2(event.ty-event.y,event.tx-event.x);
   }
  }
  if(event.kind==='hit'||event.kind==='enemy_hit'||event.kind==='phase'||event.kind==='guard'){
   const color=event.kind==='enemy_hit'?0xff9a9c:event.kind==='guard'?0xa7e5e3:event.kind==='phase'?(bossById(s.dungeon?.id)?.color??0xdac5ff):palette[s.weapon];
   if(this.impacts.length>=8)this.impacts.shift();
   this.impacts.push({x:event.x,y:event.y,id:event.id,kind:event.kind,at:time,color});
   if(event.kind==='hit')this.foeHitAt=time;
   if(event.kind==='enemy_hit')this.heroHitAt=time;
  }
  if(event.amount!==undefined){
   if(this.numbers.length>=12){const old=this.numbers.shift();if(old){this.tweens.killTweensOf(old);old.destroy();}}
   const n=this.add.text(event.x,event.y-56,'-'+event.amount,{fontFamily:'sans-serif',fontStyle:'bold',fontSize:'22px',color:event.kind==='enemy_hit'?'#ffb1b0':'#fff0bd',stroke:'#101522',strokeThickness:4}).setOrigin(.5).setDepth(ARENA.height+40);
   this.numbers.push(n);
   this.tweens.add({targets:n,y:n.y-(this.opt.reduced?0:26),alpha:0,duration:700,onComplete:()=>{this.numbers=this.numbers.filter(x=>x!==n);n.destroy();}});
  }
  this.shown=event.id;
 }
 if(this.lastWeapon!==s.weapon){
  this.paintedWeapon?.destroy();
  this.paintedWeapon=undefined;
  const texture=weaponTextureKey(s.weapon);
  const painted=this.textures.exists(texture);
  this.weaponVector.setVisible(!painted);
  if(painted){
   const display=weaponDisplay[s.weapon];
   const image=this.add.image(0,0,texture).setOrigin(.5,display.grip).setRotation(display.turn);
   image.setScale(display.height*.72/image.height);
   this.weapon.add(image);
   this.paintedWeapon=image;
  }else{
   weaponArt(this.weaponVector,s.weapon);
  }
  this.lastWeapon=s.weapon;
 }
 const age=time-this.effectAt,active=this.effect&&age<430,angle=active?this.aim:Math.atan2(e.y-p.y,e.x-p.x);
 // Animate the upper body only. Root, target, camera, and hazard geometry are untouched.
 const guard=s.outcome==='active'&&s.guardUntil>s.now;
 if(this.hero.crest){
  const crest=crestPose(age,!!this.effect&&this.effect.kind==='skill',guard,s.outcome==='active',!!this.opt.low,this.opt.reduced);
  this.hero.crest.setVisible(crest.alpha>0).setAlpha(crest.alpha).setScale(crest.scale);
 }
 const fade=(at:number)=>this.opt.reduced?0:Math.max(0,1-(time-at)/160)**2;
 this.hero.body.setAlpha(1-.20*fade(this.heroHitAt));
 e.setAlpha(s.enemyHp?1-.22*fade(this.foeHitAt):.3);
 const atlasShown=this.directional?.update({dx:activeDash?dashX:active?Math.cos(angle):p.x-px,dy:activeDash?dashY:active?Math.sin(angle):p.y-py,travel,running:false,scale:p.scaleX,reduced:this.opt.reduced,reset:roomChanged||s.outcome!=='active',allowed:s.weapon===classWeapon[s.kind]&&!(active&&this.effect?.kind==='skill'),guard,attack:active?age/430:undefined,dodge:activeDash?(time-activeDash.at)/DODGE_POSE_MS:undefined})??false;
 if(!atlasShown){
  const walking=walkPose(s.kind,this.gait,this.motion,time,this.opt.reduced);
  const walkingBlend=this.opt.reduced?0:this.motion;
  this.hero.rig?.walk(this.gait,walkingBlend,0,this.heading.x*this.hero.body.scaleX,this.heading.y,p.scaleX,{root:{x:p.x,y:p.y},dt:frame,enabled:!this.opt.reduced&&!roomChanged&&s.outcome==='active'&&!(dash&&time-dash.at<DODGE_POSE_MS+frame),dodge:activeDash?{progress:(time-activeDash.at)/DODGE_POSE_MS,x:dashX*this.hero.body.scaleX/dashLength,y:dashY/dashLength}:undefined});
  this.hero.setStride(walking.stride);
  this.hero.body.y=this.hero.rig?0:walking.bob;
  const motionPose=characterPose(s.kind,s.weapon,active?age:430,this.effect?.kind==='skill',guard,time-this.heroHitAt,this.opt.reduced);
  const pose=motionPose.lean,swing=motionPose.swing;
  this.hero.rig?.attack(s.weapon,active?age:430,this.effect?.kind==='skill',guard,Math.sin(angle),this.opt.reduced);
  // Painted rigs animate their hands independently; don't drag their planted boots through the ground.
  if(this.hero.rig){
   this.hero.body.x=0;
   this.hero.body.y=0;
   this.hero.body.rotation=0;
  }else{
   this.hero.body.x=Math.cos(angle)*pose*4;
   this.hero.body.y-=motionPose.lift;
   this.hero.body.rotation=pose*.055*Math.cos(angle);
  }
  const hand=this.hero.rig?.grip();
  if(hand){
   const point=this.hero.body.getWorldTransformMatrix().transformPoint(hand.x,hand.y);
   this.weapon.setPosition(point.x,point.y).setRotation(angle+swing);
  }else{
   this.weapon.setPosition(p.x+Math.cos(angle)*motionPose.reach,p.y-motionPose.height+Math.sin(angle)*(8+pose*3)).setRotation(angle+swing);
  }
 }
 if(this.directional)this.weapon.setVisible(!atlasShown);
 this.fx.clear();
 const z=s.outcome==='active'?s.dungeon?.hazard:undefined;
 const glide=this.dodgePose;
 if(glide&&time-glide.at<310){
  drawDodge(this.fx,glide.event,time,glide.at,this.opt.reduced);
  const {event}=glide,life=(time-glide.at)/310;
  for(let i=0;i<this.dodgeEchoes.length;i++){
   const echo=this.dodgeEchoes[i],fraction=Math.min(.84,life*1.55)-i*.19;
   const x=Phaser.Math.Linear(event.x,event.tx!,Math.max(0,fraction));
   const y=Phaser.Math.Linear(event.y,event.ty!,Math.max(0,fraction));
   echo.setPosition(x,y).setDepth(y-.2).setFlipX(event.tx!<event.x).setAlpha((1-life)*(.30-i*.055)).setVisible(fraction>=0&&!atlasShown);
  }
 }else if(glide||this.dodgeEchoes[0]?.visible){
  this.dodgePose=undefined;
  for(const echo of this.dodgeEchoes)echo.setVisible(false);
 }
 if(z&&!this.opt.reduced&&z.pattern!=='cross'){
  const remaining=Math.max(0,z.at-s.now-(time-this.snapshotAt));
  const pulse=.22+.42*(1-Math.min(1,remaining/900));
  this.fx.lineStyle(1.5,0xffc498,pulse).strokeCircle(z.x,z.y,z.r-3);
  if(z.pattern==='ring')this.fx.strokeCircle(z.x,z.y,z.r*.48+3);
 }
 // Rebuild ground graphics only when the authoritative hazard or target changes.
 if(snapshotChanged||!this.groundKey){
 const groundKey=JSON.stringify([z?.pattern,z?.x,z?.y,z?.r,s.target.x,s.target.y]);
 if(groundKey!==this.groundKey){
  this.groundKey=groundKey;this.groundFx.clear();
  if(z)drawHazard(this.groundFx,z);
  const {x,y}=s.target;
  this.groundFx.lineStyle(3,0x1b2d36,.9).strokeCircle(x,y,8);
  this.groundFx.lineStyle(1.5,0xe8f5d5,.9).strokeCircle(x,y,8);
  this.groundFx.fillStyle(0xf4f3cd,.9).fillCircle(x,y,2);
  for(const [dx,dy] of [[0,-1],[0,1],[-1,0],[1,0]]){
   this.groundFx.lineStyle(1,0xe8f5d5,.8).lineBetween(x+dx*9,y+dy*9,x+dx*13,y+dy*13);
  }
 }
 }
 if(s.guardUntil>s.now&&s.outcome==='active'){
  this.fx.lineStyle(3,0xb5f1eb,.8).strokeCircle(p.x,p.y-27,36);
  this.fx.lineStyle(1,0xd8f8ef,.55).strokeCircle(p.x,p.y-27,31);
 }
 for(let i=0;i<s.shots.length;i++){
   const shot=s.shots[i],c=shot.owner==='enemy'?0xf6a879:palette[s.weapon],r=Math.max(4,shot.radius*.6);
   const path=this.shotPaths[i];
   const pose=path?projectileAt(path,time-this.snapshotAt):shot;
   const {x}=pose,y=pose.y-16;
  if(!this.opt.reduced&&!this.opt.low){
   this.fx.lineStyle(r*1.7,c,.19).lineBetween(x-shot.vx*.055,y-shot.vy*.055,x,y);
   this.fx.lineStyle(Math.max(2,r*.8),c,.76).lineBetween(x-shot.vx*.035,y-shot.vy*.035,x,y);
  }
  this.fx.fillStyle(c,.23).fillCircle(x,y,r+3);
  this.fx.fillStyle(c).fillCircle(x,y,r);
  this.fx.fillStyle(0xfff5df,.9).fillCircle(x,y,Math.max(1.5,r*.43));
 }
 const painted=this.paintTechnique(s.weapon,age);
 if(active&&this.effect)combatTrail(this.fx,s.weapon,this.effect,this.aim,age,this.opt.reduced,painted);
 if(this.impacts.length)this.impacts=this.impacts.filter(v=>time-v.at<440);
 this.paintHit(time);
 for(const impact of this.impacts)drawImpact(this.fx,impact,time,this.opt.reduced||!!this.opt.low);
 }
}
export function mountSpatial(parent:HTMLDivElement,options:Options){const limit=options.reduced?30:options.fps??60;return new PacedGame({type:options.low?Phaser.CANVAS:Phaser.AUTO,parent,width:ARENA.width,height:ARENA.height,backgroundColor:'#111f2b',audio:{noAudio:true},render:{antialias:true,roundPixels:false},scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},scene:[new SpatialScene(options)]},limit);}
