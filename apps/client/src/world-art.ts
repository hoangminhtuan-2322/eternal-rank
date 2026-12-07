import Phaser from 'phaser';
import {obstacles,type HeroClass} from '../../../packages/game-core/src/exploration.ts';
import type {WeaponId} from '../../../packages/game-core/src/combat.ts';
import {sanctuaryTexture} from './terrain-art.ts';
import {classWeapon,heroGrip,heroTextureKey,propTextureKey,weaponDisplay,weaponTextureKey} from './scene-materials.ts';
import {weaponStrikeAngle,advancedStrikeAngle} from './combat-presentation.ts';
import {classMotion} from './character-motion.ts';
import {createPaintedRig} from './hero-rig.ts';
const ink=0x142333;
export const palette:Record<HeroClass,{hair:number;coat:number;trim:number;weapon:number}>={
 berserker:{hair:0x263b58,coat:0xa64654,trim:0xf7c36b,weapon:0xdce8f5},
 ranger:{hair:0xa36e3d,coat:0x287f79,trim:0xb3ead4,weapon:0xe7b77c},
 elementalist:{hair:0xa99cdb,coat:0x6552a2,trim:0xdcd3ff,weapon:0x86e4fc}
};
export function drawTerrain(scene:Phaser.Scene){
 scene.add.image(0,0,sanctuaryTexture(scene)).setOrigin(0).setDepth(-100);
}
export function drawProp(scene:Phaser.Scene,o:typeof obstacles[number]){
 const painted=propTextureKey(o.kind);
 if(scene.textures.exists(painted)){
  scene.add.ellipse(o.x,o.y+4,o.r*2.05,o.r*.54,ink,.42).setDepth(o.y-1);
  const art=scene.add.image(o.x,o.y,painted).setOrigin(.5,.94).setDepth(o.y);
  const height={tree:145,pillar:110,crystal:83,shrine:117}[o.kind];
  art.setScale(Math.min(height/art.height,o.r*2.58/art.width));
  // Only the painted tree sprite may sway; its separate ground shadow stays fixed.
  return o.kind==='tree'?art:undefined;
 }
 const key='origin-prop-'+o.kind+'-'+o.r;
 if(scene.textures.exists(key)){scene.add.image(o.x,o.y,key).setOrigin(.5,176/208).setDepth(o.y);return;}
 const g=scene.make.graphics({x:0,y:0},false);
 g.translateCanvas(96,176);
 g.fillStyle(ink,.32).fillEllipse(0,6,o.r*2.2,27);
 if(o.kind==='tree'){
  g.fillStyle(ink).fillRoundedRect(-11,-86,22,91,6);
  g.fillStyle(0x8b7655).fillRoundedRect(-7,-82,14,83,4);
  g.fillStyle(0xc4a57a,.6).fillRect(-4,-62,4,52);
  for(const [x,y,r] of [[-34,-78,38],[30,-82,39],[0,-116,48],[0,-76,52]]){
   g.fillStyle(ink).fillEllipse(x,y,r*2.16,r*1.88);
   g.fillStyle(0x2b584e).fillEllipse(x,y,r*2,r*1.76);
   for(let i=0;i<8;i++){
    const angle=i*Math.PI/4;
    const dx=Math.cos(angle)*r*.58,dy=Math.sin(angle)*r*.45;
    const shade=i>=4?0x64866b:0x395f53;
    g.fillStyle(shade,.82).fillEllipse(x+dx,y+dy-6,r*.84,r*.57);
    g.lineStyle(1,0xa1b782,.4).lineBetween(x+dx-5,y+dy-7,x+dx+3,y+dy-11);
   }
   g.fillStyle(0x8aa27a,.45).fillEllipse(x-9,y-18,r*.92,r*.38);
  }
  for(let i=0;i<6;i++){g.fillStyle(0xd8cf91,.75).fillCircle(-35+i*13,-107+(i*19)%42,2);}
 }else if(o.kind==='pillar'){
  g.fillStyle(ink).fillRoundedRect(-27,-25,54,32,5);g.fillStyle(0x73877e).fillRoundedRect(-24,-27,48,30,4);
  g.fillStyle(0xb0b6a0).fillRoundedRect(-16,-95,32,77,4);g.fillStyle(0x718a80).fillRect(5,-90,11,65);
  g.fillStyle(0xc1c8b0).fillRoundedRect(-23,-104,46,15,4);
  g.fillStyle(0x59646d).fillRect(-21,-96,42,5);
  g.lineStyle(2,0x526f69).lineBetween(-8,-80,-8,-35);
  g.lineStyle(1,0xc8bd95,.8).lineBetween(-13,-89,13,-89).lineBetween(-13,-37,13,-37);
  poly(g,0x4a5966,[0,-78,6,-67,0,-56,-6,-67]);
  poly(g,0xd5bf86,[0,-75,4,-67,0,-59,-4,-67],.75);
 }else if(o.kind==='crystal'){
  g.fillStyle(0x8cdce3,.12).fillCircle(0,-22,48);
  for(const [x,y,s] of [[-15,-5,.65],[15,-3,.8],[0,-8,1.2]]){
   g.fillStyle(ink).fillTriangle(x-14*s,y,x,y-55*s,x+14*s,y);g.fillStyle(0x63c6cd).fillTriangle(x-11*s,y-3,x,y-49*s,x+11*s,y-3);g.fillStyle(0xd5f7ee).fillTriangle(x-10*s,y-3,x,y-49*s,x+1,y-8);
  }
 }else{
  g.fillStyle(0x9aab96).fillRoundedRect(-46,-22,92,28,8);
  g.fillStyle(0x526c65).fillRoundedRect(-37,-37,74,20,7);
  g.fillStyle(0x77e4d1,.14).fillCircle(0,-66,58);
  g.fillStyle(0x77e4d1,.25).fillCircle(0,-66,42);
  g.fillStyle(ink).fillTriangle(-25,-35,0,-115,25,-35);
  g.fillStyle(0x66cbd1).fillTriangle(-21,-38,0,-108,21,-38);
  g.fillStyle(0xe8fff1).fillTriangle(-21,-38,0,-108,0,-42);
  g.lineStyle(2,0xe7dba4,.85).strokeEllipse(0,-33,72,20);
 }
 g.generateTexture(key,192,208);g.destroy();
 scene.add.image(o.x,o.y,key).setOrigin(.5,176/208).setDepth(o.y);
}
// Phase 17.3: articulated silhouettes with a baked upper-body sprite.
function poly(g:Phaser.GameObjects.Graphics,c:number,points:number[],alpha=1){
 g.fillStyle(c,alpha).beginPath().moveTo(points[0],points[1]);
 for(let i=2;i<points.length;i+=2)g.lineTo(points[i],points[i+1]);
 g.closePath().fillPath();
}
function heroTexture(scene:Phaser.Scene,kind:HeroClass,armed:boolean){
 const key='hero-v17-'+kind+'-'+(armed?'armed':'unarmed');
 if(scene.textures.exists(key))return key;
 const p=palette[kind],g=scene.make.graphics({x:0,y:0},false);
 g.translateCanvas(64,112);
 const dark=0x101522,steel=0x75839b,shine=0xe4e8f1,skin=0xf3c6a6,shade=0xca8d83;
 // Cloak silhouette, lining, and folds. Each class has its own outline.
 if(kind==='berserker'){
  poly(g,dark,[-19,-66,-33,-17,-25,-3,0,-12,26,-7,22,-65]);
  poly(g,0x6b293d,[-17,-63,-29,-18,-23,-7,-4,-17,22,-11,18,-62]);
  poly(g,0x9a3d4e,[-16,-58,-24,-16,-12,-22,0,-57]);
 }else if(kind==='ranger'){
  poly(g,dark,[-20,-65,-34,-12,-18,-18,-2,-9,20,-18,25,-64]);
  poly(g,0x1b5552,[-18,-61,-29,-16,-14,-23,-2,-13,17,-22,21,-60]);
  poly(g,0x3a927e,[-15,-58,-22,-22,-9,-33,0,-59]);
 }else{
  poly(g,dark,[-19,-64,-33,-8,-14,-13,0,-4,16,-13,33,-8,19,-64]);
  poly(g,0x403466,[-16,-60,-27,-12,-13,-19,0,-10,14,-19,27,-12,16,-60]);
  g.lineStyle(2,p.trim,.65).lineBetween(-16,-56,-24,-15).lineBetween(16,-56,24,-15);
 }
 // Torso: fitted armor, collar, segmented waist and embroidered panels.
 poly(g,dark,[-18,-67,-26,-58,-19,-34,-13,-20,13,-20,19,-34,26,-58,18,-67]);
 poly(g,p.coat,[-17,-64,-21,-57,-15,-35,-10,-25,10,-25,15,-35,21,-57,17,-64]);
 poly(g,0x212c40,[-12,-62,0,-53,12,-62,9,-42,0,-36,-9,-42]);
 poly(g,p.trim,[-16,-64,-3,-55,-7,-50,-20,-57]);
 poly(g,p.trim,[16,-64,3,-55,7,-50,20,-57]);
 g.lineStyle(1.5,p.trim,.85).lineBetween(0,-53,0,-37).lineBetween(-12,-39,-8,-28).lineBetween(12,-39,8,-28);
 g.fillStyle(dark).fillRoundedRect(-15,-35,30,8,2);
 g.fillStyle(p.trim).fillRoundedRect(-4,-36,8,10,2);
 g.fillStyle(0x3c3040).fillRect(-2,-34,4,5);
 // Sleeves, metal or cloth bracers and hands.
 for(const side of [-1,1]){
  const x=side*21;
  poly(g,dark,[x-6,-60,x+6,-60,x+8,-35,x+5,-26,x-5,-26,x-8,-35]);
  poly(g,p.coat,[x-4,-57,x+4,-57,x+5,-43,x-5,-43]);
  poly(g,kind==='berserker'?steel:p.trim,[x-5,-43,x+5,-43,x+4,-31,x-4,-31]);
  g.lineStyle(1,shine,.7).lineBetween(x-3,-41,x+3,-41);
  g.fillStyle(shade).fillCircle(x,-27,4.5);g.fillStyle(skin).fillCircle(x-1,-28,3.2);
 }
 if(kind==='berserker'){
  for(const side of [-1,1]){
   poly(g,dark,[side*13,-62,side*22,-69,side*32,-57,side*21,-49]);
   poly(g,steel,[side*15,-62,side*22,-66,side*29,-57,side*21,-53]);
   poly(g,shine,[side*15,-62,side*22,-66,side*25,-61]);
   g.lineStyle(2,p.trim).lineBetween(side*17,-52,side*27,-57);
  }
 }else if(kind==='ranger'){
  poly(g,0x163a3e,[-23,-66,-9,-73,17,-66,21,-54,7,-58,-5,-52,-22,-57]);
  g.lineStyle(3,0xb89965).lineBetween(-14,-59,12,-36);
 }else{
  poly(g,p.trim,[-18,-64,-9,-70,0,-62,9,-70,18,-64,9,-55,0,-58,-9,-55]);
  poly(g,p.weapon,[0,-60,4,-54,0,-49,-4,-54]);
 }
 // Neck and face: smaller head, tapered jaw, eyes and layered anime hair.
 g.fillStyle(shade).fillRoundedRect(-6,-73,12,12,3);
 poly(g,dark,[-20,-85,-14,-100,7,-104,19,-92,20,-76,9,-64,-6,-64,-18,-75]);
 poly(g,p.hair,[-18,-86,-12,-99,7,-101,17,-90,18,-76,8,-70,-9,-70,-17,-76]);
 poly(g,shade,[-14,-88,13,-88,15,-77,9,-68,0,-65,-9,-69,-15,-78]);
 poly(g,skin,[-13,-87,12,-87,13,-78,7,-70,0,-67,-8,-71,-13,-79]);
 g.fillStyle(0xffe7cf).fillEllipse(-5,-81,10,11);
 g.fillStyle(0xfff9ec).fillEllipse(-6,-81,9,6).fillEllipse(7,-81,9,6);
 g.fillStyle(kind==='ranger'?0x25786f:kind==='elementalist'?0x7359a4:0x476486).fillEllipse(-5,-81,4.5,6).fillEllipse(8,-81,4.5,6);
 g.fillStyle(dark).fillEllipse(-5,-81,2.5,4).fillEllipse(8,-81,2.5,4);
 g.fillStyle(0xffffff).fillCircle(-6,-83,1.1).fillCircle(7,-83,1.1);
 g.lineStyle(1.3,dark).lineBetween(-11,-85,-3,-84).lineBetween(3,-84,11,-85);
 g.lineStyle(1,0xb77771).lineBetween(0,-75,1,-73).lineBetween(-2,-70,3,-70);
 // Class-specific fringe and accents.
 if(kind==='berserker'){
  poly(g,p.hair,[-20,-87,-23,-99,-12,-97,-5,-106,0,-99,13,-104,21,-91,13,-82,10,-94,1,-84,-4,-96,-13,-80]);
  poly(g,0x63748b,[-17,-97,-5,-103,-9,-94,0,-98,-9,-86]);
 }else if(kind==='ranger'){
  poly(g,p.hair,[-19,-87,-17,-98,0,-104,16,-97,19,-86,10,-81,8,-94,-6,-85,-12,-79,-12,-92]);
  poly(g,0xd9a362,[-15,-97,-1,-102,12,-95,-1,-94,-10,-86]);
  poly(g,0x1d615a,[-18,-92,-28,-100,-23,-84,-15,-79]);
  g.lineStyle(1.5,0xb1d7a6).lineBetween(-26,-97,-17,-83);
 }else{
  poly(g,p.hair,[-19,-92,-13,-103,4,-106,17,-97,21,-85,14,-78,9,-96,-2,-81,-3,-95,-16,-82]);
  poly(g,0xe0d3f6,[-12,-101,4,-104,14,-96,1,-97,-4,-90]);
  poly(g,p.trim,[-6,-94,0,-98,6,-94,0,-89]);
  g.fillStyle(p.weapon).fillCircle(0,-94,2.6);
 }
 // Engraved fittings and asymmetric materials help identify the class at game scale.
 if(kind==='berserker'){
  poly(g,0x5b303d,[-15,-48,-8,-43,-11,-37,-17,-42]);
  g.lineStyle(1.5,shine,.7).lineBetween(-23,-56,-19,-54).lineBetween(19,-54,23,-56);
  g.fillStyle(p.trim).fillCircle(-16,-53,2).fillCircle(16,-53,2);
 }else if(kind==='ranger'){
  poly(g,0x203d3d,[-20,-88,-25,-95,-19,-105,-7,-109,9,-108,22,-101,23,-91,15,-95,8,-101,-8,-100,-15,-94]);
  g.lineStyle(1.6,p.trim,.6).lineBetween(-21,-96,-16,-103).lineBetween(-16,-103,-7,-107).lineBetween(-7,-107,8,-106);
 }else{
  poly(g,dark,[-13,-91,-10,-98,-5,-94,0,-103,5,-94,10,-98,13,-91,0,-86]);
  poly(g,p.trim,[-11,-92,-9,-96,-5,-92,0,-100,5,-92,9,-96,11,-92,0,-88]);
  g.fillStyle(p.weapon).fillCircle(0,-94,2);
 }
 // Material-specific engraved trim for the procedural fallback.
 if(kind==='berserker'){
  for(const side of [-1,1]){
   g.lineStyle(1,shine,.52).lineBetween(side*18,-61,side*25,-58).lineBetween(side*19,-58,side*24,-55);
   g.fillStyle(p.trim,.9).fillCircle(side*20,-51,1.4);
  }
  poly(g,0x90a2b7,[-9,-42,0,-39,9,-42,7,-34,0,-30,-7,-34],.72);
 }else if(kind==='ranger'){
  for(let i=0;i<4;i++)g.lineStyle(1,p.trim,.65).lineBetween(-12+i*3,-54+i*5,-8+i*3,-52+i*5);
  poly(g,0xc7ac70,[0,-48,4,-44,0,-40,-4,-44],.85);
 }else{
  for(const side of [-1,1]){
   g.lineStyle(1,p.trim,.72).lineBetween(side*7,-46,side*12,-39).lineBetween(side*12,-39,side*8,-32);
  }
  poly(g,p.weapon,[0,-46,5,-40,0,-34,-5,-40],.92);
  g.fillStyle(shine,.82).fillCircle(0,-40,1.5);
 }
 if(armed)drawHeldWeapon(g,kind);
 g.generateTexture(key,128,128);g.destroy();return key;
}

// Exploration keeps a separate held weapon so artwork can be reused in the arena.
function drawHeldWeapon(g:Phaser.GameObjects.Graphics,kind:HeroClass){
 const p=palette[kind],dark=0x101522,shine=0xe4e8f1;
 if(kind==='berserker'){
  poly(g,dark,[25,-28,39,-79,50,-94,51,-75,30,-24]);
  poly(g,0xa7b7cd,[28,-30,42,-79,49,-90,47,-76,31,-29]);
  poly(g,shine,[42,-79,49,-90,44,-76,30,-30]);
  g.lineStyle(5,0x241e29).lineBetween(22,-23,29,-39);
  g.lineStyle(4,p.trim).lineBetween(22,-41,38,-35);
 }else if(kind==='ranger'){
  g.lineStyle(6,dark).beginPath().arc(17,-47,30,-1.16,1.16,false).strokePath();
  g.lineStyle(3,p.weapon).beginPath().arc(17,-47,30,-1.16,1.16,false).strokePath();
  g.lineStyle(1.3,shine).lineBetween(29,-74,29,-19);
  g.lineStyle(2,p.trim).lineBetween(41,-51,46,-47);
 }else{
  g.lineStyle(6,dark).lineBetween(28,-5,32,-89);
  g.lineStyle(3,p.trim).lineBetween(28,-5,32,-89);
  g.fillStyle(p.weapon,.18).fillCircle(32,-91,18);
  poly(g,dark,[21,-90,32,-110,43,-90,32,-79]);
  poly(g,p.weapon,[24,-90,32,-106,40,-90,32,-83]);
  poly(g,0xe9fcff,[24,-90,32,-106,32,-85]);
 }
}
// A small cached insignia behind the shoulders, never a ground hazard.
function heroCrest(scene:Phaser.Scene,kind:HeroClass){
 const key='hero-crest-u3-'+kind;
 if(!scene.textures.exists(key)){
  const g=scene.make.graphics({x:0,y:0},false),color=classMotion[kind].crest;
  g.fillStyle(color,.10).fillCircle(48,48,46);
  g.fillStyle(color,.13).fillCircle(48,48,36);
  g.lineStyle(2,color,.9).strokeCircle(48,48,42);
  g.lineStyle(1,color,.6).strokeCircle(48,48,35);
  for(let i=0;i<8;i++){
   const a=i*Math.PI/4,x=48+Math.cos(a)*39,y=48+Math.sin(a)*39;
   poly(g,color,[x,y-3,x+3,y,x,y+3,x-3,y],.88);
  }
  if(kind==='berserker'){
   poly(g,color,[48,13,71,28,66,57,48,79,30,57,25,28],.25);
   g.lineStyle(2,color,.82).lineBetween(48,16,48,77);
  }else if(kind==='ranger'){
   g.lineStyle(2,color,.82).beginPath().arc(48,48,29,-1.1,1.1,false).strokePath();
   g.lineBetween(61,22,61,74);
  }else{
   g.lineStyle(2,color,.82).strokeTriangle(48,17,75,64,21,64);
   g.strokeTriangle(48,79,75,32,21,32);
  }
  g.generateTexture(key,96,96);g.destroy();
 }
 return scene.add.image(0,-56,key).setVisible(false);
}
export function createHero(scene:Phaser.Scene,kind:HeroClass,armed=true,detail=false){
 const p=palette[kind],root=scene.add.container(0,0);
 const shadow=scene.add.ellipse(0,1,43,13,0x101522,.52);
 const body=scene.add.container(0,0);
 root.add(shadow);
 const crest=detail?heroCrest(scene,kind):undefined;
 if(crest)root.add(crest);
 root.add(body);
 const painted=heroTextureKey(kind);
 if(scene.textures.exists(painted)){
  const rig=createPaintedRig(scene,body,painted,kind);
  const art=rig?undefined:scene.add.image(0,0,painted).setOrigin(.5,1);
  if(art){art.setScale(106/art.height);body.add(art);}
  let held:Phaser.GameObjects.Image|undefined,heldId=classWeapon[kind];
  if(armed){
   const item=classWeapon[kind];
   const texture=weaponTextureKey(item);
   if(scene.textures.exists(texture)){
    const {x,y}=rig?.grip()??heroGrip[kind],display=weaponDisplay[item];
    const weapon=scene.add.image(x,y,texture).setOrigin(.5,display.grip).setRotation(.38);
    weapon.setScale(display.height/weapon.height);
    body.add(weapon);held=weapon;
   }else{
    const weapon=scene.add.graphics();
    drawHeldWeapon(weapon,kind);
    body.add(weapon);
   }
  }
  return {root,body,shadow,crest,rig,setWeapon:(id:WeaponId)=>{if(!held||heldId===id||!scene.textures.exists(weaponTextureKey(id)))return;heldId=id;const display=weaponDisplay[id];held.setTexture(weaponTextureKey(id)).setOrigin(.5,display.grip).setScale(display.height/held.height);},setStrike:(age:number,skill:boolean,vertical:number,reduced:boolean,advanced=false)=>{if(!held)return;const hand=rig?.grip();if(hand)held.setPosition(hand.x,hand.y);held.setRotation((advanced?advancedStrikeAngle:weaponStrikeAngle)(heldId,age,skill,vertical,reduced));},setStride:(stride:number)=>{
   if(art)art.rotation=stride*.2;
   if(held){
    const hand=rig?.grip();
    if(hand)held.setPosition(hand.x,hand.y);
    held.rotation=.38-stride*.3;
   }
  }};
 }
 const leg=(x:number)=>{
  const g=scene.add.graphics({x,y:-25});
  poly(g,0x111723,[-6,-2,6,-2,7,13,5,25,-7,25,-7,12]);
  poly(g,0x414e63,[-4,0,4,0,4,12,-4,12]);
  poly(g,kind==='berserker'?0x8390a4:0x35434d,[-5,12,5,12,4,21,-5,21]);
  g.fillStyle(p.trim,.85).fillRect(-4,13,8,2);
  g.fillStyle(0x222b3b).fillRoundedRect(-7,20,14,5,2);
  g.lineStyle(1,0xc9b99e,.65).lineBetween(-5,21,5,21);return g;
 };
 const left=leg(-8),right=leg(8);
 const art=scene.add.image(0,0,heroTexture(scene,kind,armed)).setOrigin(.5,112/128);
 body.add([left,right,art]);
 return {root,body,shadow,crest,rig:undefined,setWeapon:(_id:WeaponId)=>{},setStrike:(_age:number,_skill:boolean,_vertical:number,_reduced:boolean,_advanced=false)=>{},setStride:(stride:number)=>{left.rotation=stride;right.rotation=-stride;}};
}
