import type Phaser from 'phaser';
import {attackHands,footCycle,GAIT_LENGTH,solveLimb,type Joint} from './hero-kinematics.ts';
import type {MotionClass,MotionWeapon} from './character-motion.ts';
import {heroModels,type Limb} from './hero-model.ts';

const height = 384;
const layeredHeight = 106;
const scale = layeredHeight/height;

type Box = {x:number;y:number;w:number;h:number};
type Piece = {key:string;box:Box;outline?:readonly Joint[]};
function outlinePath(ctx:CanvasRenderingContext2D,p:readonly Joint[]) {
 ctx.beginPath();
 ctx.moveTo(p[0][0],p[0][1]);
 for(const [x,y] of p.slice(1))ctx.lineTo(x,y);
 ctx.closePath();
}
function limbPieces(limbs:readonly Limb[],prefix:string,width:number) {
 const pieces:Piece[]=[];
 limbs.forEach(({joint,outline},i)=>{
  const left=Math.max(0,Math.min(...outline.map(point=>point[0])));
  const right=Math.min(width,Math.max(...outline.map(point=>point[0])));
  const top=Math.max(0,Math.min(...outline.map(point=>point[1])));
  const bottom=Math.min(height,Math.max(...outline.map(point=>point[1])));
  const upperBottom=Math.min(bottom,joint[1]+5);
  const lowerTop=Math.max(top,joint[1]-5);
  if(upperBottom>top)pieces.push({key:prefix+i+'-upper',outline,box:{x:left,y:top,w:right-left,h:upperBottom-top}});
  if(bottom>lowerTop)pieces.push({key:prefix+i+'-lower',outline,box:{x:left,y:lowerTop,w:right-left,h:bottom-lowerTop}});
 });
 return pieces;
}

export function createPaintedRig(scene:Phaser.Scene,body:Phaser.GameObjects.Container,textureKey:string,kind:MotionClass) {
 const image=scene.textures.get(textureKey).getSourceImage();
 if(!(image instanceof HTMLImageElement||image instanceof HTMLCanvasElement)||image.height!==height)return undefined;
 const model=heroModels[kind],width=image.width;
 const key=textureKey+'-rig';
 const parts=[...limbPieces(model.legs,'leg',width),...limbPieces(model.arms,'arm',width)];
 const torso:Piece={key:'torso',box:{x:0,y:0,w:width,h:height}};
 if(!scene.textures.exists(key)){
  const atlas=scene.textures.createCanvas(key,width+4,[torso,...parts].reduce((sum,p)=>sum+p.box.h+4,0));
  if(!atlas)return undefined;
  const ctx=atlas.context;
  let top=2;
  for(const piece of [torso,...parts]){
   const {x,y,w,h}=piece.box;
   ctx.save();
   ctx.translate(2-x,top-y);
   ctx.beginPath();
   ctx.rect(x,y,w,h);
   ctx.clip();
   if(piece.outline){outlinePath(ctx,piece.outline);ctx.clip();}
   ctx.drawImage(image,0,0);
   if(piece===torso){
    ctx.globalCompositeOperation='destination-out';
    for(const limb of [...model.legs,...model.arms]){outlinePath(ctx,limb.outline);ctx.fill();}
   }
   ctx.restore();
   atlas.add(piece.key,0,2,top,w,h);
   top+=h+4;
  }
  atlas.refresh();
 }
 const make=(piece:Piece,pivot:Joint)=>{
  const {x,y,w,h}=piece.box;
  return scene.add.image(0,0,key,piece.key)
   .setOrigin((pivot[0]-x)/w,(pivot[1]-y)/h).setScale(scale);
 };
 const limbs=(specs:readonly Limb[],prefix:string)=>specs.map((limb,index)=>{
  const upper=parts.find(p=>p.key===prefix+index+'-upper');
  const lower=parts.find(p=>p.key===prefix+index+'-lower');
  return {...limb,upper:upper?make(upper,limb.start):undefined,lower:lower?make(lower,limb.joint):undefined};
 });
 const legs=limbs(model.legs,'leg'),arms=limbs(model.arms,'arm');
 const core=make(torso,[width/2,height]);
 const screenX=(x:number)=>(x-width/2)*scale;
 const screenY=(y:number)=>(y-height)*scale;
 type RigLimb=typeof legs[number];
 const move=(limb:RigLimb,dx:number,dy:number)=>{
  const {start,joint,end}=limb;
  if(dx===0&&dy===0){
   limb.upper?.setPosition(screenX(start[0]),screenY(start[1])).setRotation(0);
   limb.lower?.setPosition(screenX(joint[0]),screenY(joint[1])).setRotation(0);
   return {x:screenX(end[0]),y:screenY(end[1])};
  }
  const pose=solveLimb(start,joint,end,{x:end[0]+dx/scale,y:end[1]+dy/scale});
  limb.upper?.setPosition(screenX(start[0]),screenY(start[1])).setRotation(pose.upperAngle);
  limb.lower?.setPosition(screenX(pose.x),screenY(pose.y)).setRotation(pose.lowerAngle);
  return {x:screenX(pose.tipX),y:screenY(pose.tipY)};
 };
 for(const limb of legs){if(limb.upper)body.add(limb.upper);if(limb.lower)body.add(limb.lower);}
 body.add(core);
 for(const limb of arms){if(limb.upper)body.add(limb.upper);if(limb.lower)body.add(limb.lower);}
 let grip=move(arms[1],0,0);
 for(const limb of [...legs,arms[0]])move(limb,0,0);
 return {
  walk(distance:number,blend:number,running:number,x:number,y:number){
   legs.forEach((leg,i)=>{
    const step=footCycle(distance,i*.5,blend,running);
    move(leg,step.advance*x,step.advance*y*.43-step.lift);
   });
   const swing=Math.cos(distance/GAIT_LENGTH*Math.PI*2)*blend*(4+running*2);
   move(arms[0],swing*x,-Math.abs(swing)*.35);
   grip=move(arms[1],-swing*x,-Math.abs(swing)*.35);
  },
  attack(weapon:MotionWeapon,age:number,skill:boolean,guard:boolean,vertical:number,reduced:boolean){
   if(reduced||!(age>=0&&age<430||guard))return;
   const [left,right]=attackHands(weapon,age,skill,guard,vertical);
   grip=move(arms[1],right.x,right.y);
   move(arms[0],left.x,left.y);
  },
  grip(){return grip;},
 };
}
