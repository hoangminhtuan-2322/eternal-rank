import type Phaser from 'phaser';
import {attackHands,groundedGait,GAIT_LENGTH,solveLimb,strikeMotion,type Joint} from './hero-kinematics.ts';
import {FootPlacement,fitContacts,attackWeight,upperBodyLean,pivotOffset,pivotPoint,directionalMotion,dodgeMotion,type FootPose,type Point} from './foot-placement.ts';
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
 limbs.forEach(({joint,end,outline},i)=>{
  const left=Math.max(0,Math.min(...outline.map(point=>point[0])));
  const right=Math.min(width,Math.max(...outline.map(point=>point[0])));
  const top=Math.max(0,Math.min(...outline.map(point=>point[1])));
  const bottom=Math.min(height,Math.max(...outline.map(point=>point[1])));
  const upperBottom=Math.min(bottom,joint[1]+5);
  const lowerTop=Math.max(top,joint[1]-5);
  if(upperBottom>top)pieces.push({key:prefix+i+'-upper',outline,box:{x:left,y:top,w:right-left,h:upperBottom-top}});
  const bootTop=Math.max(top,end[1]-5);
  const lowerBottom=prefix==='leg'?Math.min(bottom,end[1]+6):bottom;
  if(lowerBottom>lowerTop)pieces.push({key:prefix+i+'-lower',outline,box:{x:left,y:lowerTop,w:right-left,h:lowerBottom-lowerTop}});
  if(prefix==='leg'&&bottom>bootTop)pieces.push({key:prefix+i+'-boot',outline,box:{x:left,y:bootTop,w:right-left,h:bottom-bootTop}});
 });
 return pieces;
}

export function createPaintedRig(scene:Phaser.Scene,body:Phaser.GameObjects.Container,textureKey:string,kind:MotionClass) {
 const image=scene.textures.get(textureKey).getSourceImage();
 if(!(image instanceof HTMLImageElement||image instanceof HTMLCanvasElement)||image.height!==height)return undefined;
 const model=heroModels[kind],width=image.width;
 const key=textureKey+'-grounded-rig';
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
  const boot=parts.find(p=>p.key===prefix+index+'-boot');
  return {...limb,upper:upper?make(upper,limb.start):undefined,lower:lower?make(lower,limb.joint):undefined,boot:boot?make(boot,limb.end):undefined};
 });
 const legs=limbs(model.legs,'leg'),arms=limbs(model.arms,'arm');
 const core=make(torso,[width/2,height]);
 const screenX=(x:number)=>(x-width/2)*scale;
 const screenY=(y:number)=>(y-height)*scale;
 type RigLimb=typeof legs[number];
 let hipX=0,hipY=0;
 let armSwingX=0,armSwingY=0;
 const contacts=new FootPlacement(model.legs.map(leg=>({x:screenX(leg.end[0]),y:screenY(leg.end[1])})));
 let feet:FootPose[]|undefined;
 let contactEpoch=0,contactValid=false,contactSign=body.scaleX;
 let lastContactRoot:Point|undefined;
 const solved:Point[]=[];
 let preferredX=0,preferredY=0;
 const applyContacts=(weightX=0,weightY=0)=>{
  if(!feet)return;
  const pose=fitContacts(model.legs,feet,scale,preferredX+weightX,preferredY+weightY);
  hipX=pose.hipX;hipY=pose.hipY;
  core.setPosition(hipX,hipY);
  legs.forEach((leg,i)=>{
   const target=pose.targets[i];
   solved[i]=move(leg,target.x,target.y);
   leg.boot?.setRotation(0);
  });
 };
 const move=(limb:RigLimb,dx:number,dy:number)=>{
  const {start,joint,end}=limb;
  if(dx===hipX&&dy===hipY){
   limb.upper?.setPosition(screenX(start[0])+hipX,screenY(start[1])+hipY).setRotation(0);
   limb.lower?.setPosition(screenX(joint[0])+hipX,screenY(joint[1])+hipY).setRotation(0);
   limb.boot?.setPosition(screenX(end[0])+hipX,screenY(end[1])+hipY);
   return {x:screenX(end[0])+hipX,y:screenY(end[1])+hipY};
  }
  const pose=solveLimb(start,joint,end,{x:end[0]+(dx-hipX)/scale,y:end[1]+(dy-hipY)/scale});
  limb.upper?.setPosition(screenX(start[0])+hipX,screenY(start[1])+hipY).setRotation(pose.upperAngle);
  limb.lower?.setPosition(screenX(pose.x)+hipX,screenY(pose.y)+hipY).setRotation(pose.lowerAngle);
  const tip={x:screenX(pose.tipX)+hipX,y:screenY(pose.tipY)+hipY};
  limb.boot?.setPosition(tip.x,tip.y);
  return tip;
 };
 for(const limb of legs){
  if(limb.upper)body.add(limb.upper);
  if(limb.lower)body.add(limb.lower);
  if(limb.boot)body.add(limb.boot);
 }
 // Only the upper artwork pivots: boots and knee chains remain in body space.
 const upper=scene.add.container(0,0);
 body.add(upper);
 upper.add(core);
 for(const limb of arms){if(limb.upper)upper.add(limb.upper);if(limb.lower)upper.add(limb.lower);}
 let pivot:Point={x:0,y:0},angle=0,projectionWidth=1,directionalLean=0,dodgeActive=false;
 let directionX=0,directionY=0,walkBlend=0,runBlend=0;
 const tilt=(value:number)=>{
  angle=value;
  pivot={x:hipX+screenX((model.legs[0].start[0]+model.legs[1].start[0])/2),
   y:hipY+screenY((model.legs[0].start[1]+model.legs[1].start[1])/2)};
  const offset=pivotOffset(pivot,angle,projectionWidth);
  upper.setPosition(offset.x,offset.y).setRotation(angle).setScale(projectionWidth,1);
 };
 let grip=move(arms[1],0,0);
 for(const limb of [...legs,arms[0]])move(limb,0,0);
 return {
  resetContacts(){contacts.reset();feet=undefined;contactValid=false;lastContactRoot=undefined;contactEpoch++;},
  contactSnapshot(){
   if(!contactValid||!feet||solved.length!==legs.length)return undefined;
   const matrix=body.getWorldTransformMatrix(),anchors=contacts.anchorIds();
   if(!lastContactRoot||anchors.length!==feet.length)return undefined;
   return {epoch:contactEpoch,root:{...lastContactRoot},feet:feet.map((f,i)=>({anchor:anchors[i],planted:f.planted,point:matrix.transformPoint(solved[i].x,solved[i].y)}))};
  },
  walk(distance:number,blend:number,running:number,x:number,y:number,worldScale=1,contact?:{root:Point;dt:number;enabled:boolean;crouch?:number;dodge?:{progress:number;x:number;y:number}}){
   directionX=x;directionY=y;walkBlend=blend;runBlend=running;
   const directional=directionalMotion(x,y,blend,running);
   projectionWidth=directional.width;
   directionalLean=directional.lean;
   const dash=contact?.dodge;
   dodgeActive=!!dash;
   const dodging=dash?dodgeMotion(dash.progress):undefined;
   if(contact){
    const sign=body.scaleX<0?-1:1;
    const continuous=!!lastContactRoot&&Math.hypot(contact.root.x-lastContactRoot.x,contact.root.y-lastContactRoot.y)<=45&&contact.dt>0&&contact.dt<=100&&contactSign===sign;
    contactValid=contact.enabled&&!dash;
    if(!continuous||!contactValid)contactEpoch++;
    lastContactRoot={...contact.root};contactSign=sign;
    feet=contacts.sample(contact.root,contact.dt,body.scaleX,worldScale,contact.enabled);
    preferredX=x*blend*(1+running);
    preferredY=blend*(2.5+running)+directional.hipDrop+((contact.crouch??0)*4);
    if(dash&&dodging){
     const dx=dash.x,dy=dash.y;
     preferredX=dx*dodging.crouch*2;
     preferredY=dodging.crouch*6;
     feet=feet.map((f,i)=>({...f,planted:false,x:dx*dodging.tuck*(i===0?-1:1),y:dy*dodging.tuck*(i===0?-1:1)-dodging.tuck,lift:dodging.tuck}));
    }
    applyContacts();
    const swing=Math.max(-6,Math.min(6,(feet[1].x-feet[0].x)*.13));
    armSwingX=swing*blend;
    armSwingY=Math.max(-3,Math.min(3,(feet[1].y-feet[0].y)*.10))*blend+directional.armDepth*.5;
   }else{
    contacts.reset();feet=undefined;contactValid=false;lastContactRoot=undefined;contactEpoch++;
    const cycle=distance/GAIT_LENGTH*Math.PI*2;
    const pose=groundedGait(model.legs,distance,blend,running,x,y,scale,worldScale);
    hipX=pose.hipX;hipY=pose.hipY;
    core.setPosition(hipX,hipY);
    legs.forEach((leg,i)=>{
     const target=pose.targets[i];
     move(leg,target.x,target.y);
     leg.boot?.setRotation(-target.lift*Math.sin(cycle+i*Math.PI)*x*.022);
    });
    armSwingX=pose.armX;armSwingY=pose.armY;
   }
   if(dash&&dodging){
    move(arms[0],hipX-dash.x*dodging.brace,hipY-dodging.brace);
    grip=move(arms[1],hipX+dash.x*dodging.brace,hipY-dodging.brace);
   }else{
    move(arms[0],hipX+armSwingX,hipY+armSwingY);
    grip=move(arms[1],hipX-armSwingX,hipY-armSwingY);
   }
   tilt(upperBodyLean(directionX,directionY,walkBlend,runBlend)+directionalLean+(dash&&dodging?dash.x*dodging.lean:0));
  },
  attack(weapon:MotionWeapon,age:number,skill:boolean,guard:boolean,vertical:number,reduced:boolean){
   if(reduced||dodgeActive||!(age>=0&&age<430||guard))return;
   const ranged=weapon==='bow'||weapon==='crossbow',heavy=weapon==='staff'||weapon==='greatsword';
   const strike=strikeMotion(age,skill,ranged,heavy);
   const weight=attackWeight(strike.draw,strike.drive,guard,heavy,ranged);
   applyContacts(weight.x,weight.y);
   const [left,right]=attackHands(weapon,age,skill,guard,vertical);
   const residual=guard?.25:1-.7*Math.sin(Math.PI*age/430)**2;
   grip=move(arms[1],hipX+right.x-armSwingX*residual,hipY+right.y-armSwingY*residual);
   move(arms[0],hipX+left.x+armSwingX*residual,hipY+left.y+armSwingY*residual);
   tilt(upperBodyLean(directionX,directionY,walkBlend,runBlend,strike.draw,strike.drive,guard,heavy)+directionalLean);
  },
  grip(){return pivotPoint(grip,pivot,angle,projectionWidth);},
 };
}
