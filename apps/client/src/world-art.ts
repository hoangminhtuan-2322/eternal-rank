import Phaser from 'phaser';
import {WORLD,obstacles,type HeroClass} from '../../../packages/game-core/src/exploration.ts';
const ink=0x192a35;
export const palette:Record<HeroClass,{hair:number;coat:number;trim:number;weapon:number}>={
 berserker:{hair:0x263b58,coat:0xa64654,trim:0xf7c36b,weapon:0xdce8f5},
 ranger:{hair:0xa36e3d,coat:0x287f79,trim:0xb3ead4,weapon:0xe7b77c},
 elementalist:{hair:0xa99cdb,coat:0x6552a2,trim:0xdcd3ff,weapon:0x86e4fc}
};
export function drawTerrain(scene:Phaser.Scene){
 const g=scene.make.graphics({x:0,y:0},false);
 g.fillStyle(0x254d49).fillRect(0,0,WORLD.width,WORLD.height);
 g.fillStyle(0x2c5b50).fillEllipse(800,650,1420,870);
 g.fillStyle(0x356c58).fillEllipse(800,680,1180,720);
 g.fillStyle(0x426f58).fillEllipse(800,685,730,410);
 // Ancient stone road and sanctuary plaza.
 g.lineStyle(106,0x25443f,.75).lineBetween(800,100,800,1090);
 g.lineStyle(80,0x798575,1).lineBetween(800,100,800,1090);
 g.lineStyle(64,0x9b9b80,1).lineBetween(800,100,800,1090);
 g.fillStyle(0x576f65).fillEllipse(800,330,400,310);
 g.fillStyle(0x8b9d86).fillEllipse(800,330,368,280);
 g.fillStyle(0x6f8b7a).fillEllipse(800,330,326,242);
 g.lineStyle(3,0xb7c5a4,.8).strokeEllipse(800,330,316,232);
 for(let y=110;y<1100;y+=34){g.lineStyle(1,0x516b5f,.55).lineBetween(770,y,830,y);g.lineBetween(y%68===0?784:815,y,y%68===0?784:815,y+34);}
 // River at the eastern edge: decorative terrain, not a hidden collision.
 g.fillStyle(0x23565f,.8).fillEllipse(1580,540,210,1060);
 g.fillStyle(0x3f8990,.7).fillEllipse(1593,540,150,1040);
 for(let i=0;i<46;i++){const y=20+(i*67)%1060,x=1530+(i*31)%65;g.lineStyle(2,0x91d5cc,.32).lineBetween(x,y,x+14,y+2);}
 // Stable deterministic flecks; no per-frame texture generation.
 for(let i=0;i<510;i++){
  const x=22+(i*137+19)%1555,y=20+(i*251+31)%1060;
  if(Math.abs(x-800)<58||Math.hypot(x-800,y-330)<190||x>1480)continue;
  g.fillStyle(i%3===0?0xa9c48b:0x163d3b,.33).fillEllipse(x,y,5+i%7,3+i%4);
  if(i%11===0){g.lineStyle(1,0x9dd197,.7).lineBetween(x,y,x-4,y-7);g.lineBetween(x,y,x+3,y-6);g.fillStyle(i%2?0xe7cb8d:0xcaa5e4,.9).fillCircle(x-4,y-8,2);}
 }
 g.lineStyle(8,0x152e35,.9).strokeRect(0,0,WORLD.width,WORLD.height);
 g.generateTexture('origin-terrain',WORLD.width,WORLD.height);g.destroy();
 scene.add.image(0,0,'origin-terrain').setOrigin(0,0).setDepth(-100);
}
export function drawProp(scene:Phaser.Scene,o:typeof obstacles[number]){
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
   g.fillStyle(ink).fillCircle(x,y,r+3);g.fillStyle(0x285849).fillCircle(x,y,r);g.fillStyle(0x3c8062).fillCircle(x-8,y-9,r*.8);g.fillStyle(0x79ab73,.65).fillEllipse(x-12,y-16,r*1.15,r*.65);
  }
  for(let i=0;i<6;i++){g.fillStyle(0xd8cf91,.75).fillCircle(-35+i*13,-107+(i*19)%42,2);}
 }else if(o.kind==='pillar'){
  g.fillStyle(ink).fillRoundedRect(-27,-25,54,32,5);g.fillStyle(0x73877e).fillRoundedRect(-24,-27,48,30,4);
  g.fillStyle(0xb0b6a0).fillRoundedRect(-16,-95,32,77,4);g.fillStyle(0x718a80).fillRect(5,-90,11,65);
  g.fillStyle(0xc1c8b0).fillRoundedRect(-23,-104,46,15,4);g.lineStyle(2,0x526f69).lineBetween(-8,-80,-8,-35);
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
export function createHero(scene:Phaser.Scene,kind:HeroClass,armed=true){
 const p=palette[kind],root=scene.add.container(0,0);
 const shadow=scene.add.ellipse(0,1,45,13,ink,.5);
 const body=scene.add.container(0,0);
 const leg=(x:number)=>{const g=scene.add.graphics({x,y:-16});g.fillStyle(ink).fillRoundedRect(-6,-1,12,23,5);g.fillStyle(0x61748a).fillRoundedRect(-4,0,8,13,3);g.fillStyle(0xd3d8d5).fillRoundedRect(-5,14,10,5,2);return g;};
 const left=leg(-9),right=leg(9);
 const art=scene.add.graphics();
 // Chibi silhouette, layered cape, armor, oversized anime eyes and hair.
 art.fillStyle(ink).fillTriangle(-18,-46,-30,-8,24,-13);
 art.fillStyle(p.coat).fillTriangle(-15,-43,-25,-11,20,-15);
 art.fillStyle(ink).fillRoundedRect(-19,-51,38,36,9);
 art.fillStyle(p.coat).fillRoundedRect(-16,-49,32,31,8);
 art.fillStyle(p.trim).fillRoundedRect(-15,-32,30,6,2);
 art.fillStyle(0xf6e2bd).fillCircle(0,-29,4);
 art.fillStyle(ink).fillRoundedRect(-27,-46,13,25,5).fillRoundedRect(14,-46,13,25,5);
 art.fillStyle(p.trim).fillRoundedRect(-24,-43,8,19,3).fillRoundedRect(16,-43,8,19,3);
 art.fillStyle(0xffd8b5).fillCircle(-20,-22,5).fillCircle(20,-22,5);
 art.fillStyle(ink).fillCircle(0,-65,25);
 art.fillStyle(p.hair).fillCircle(0,-66,23);
 art.fillStyle(0xffd8b5).fillRoundedRect(-19,-77,38,29,13);
 art.fillStyle(0xf2ad96).fillEllipse(-12,-55,8,4).fillEllipse(12,-55,8,4);
 art.fillStyle(0xfff7e9).fillEllipse(-8,-63,11,13).fillEllipse(9,-63,11,13);
 art.fillStyle(0x34455c).fillEllipse(-6,-62,6,9).fillEllipse(11,-62,6,9);
 art.fillStyle(0xffffff).fillCircle(-7,-65,2).fillCircle(10,-65,2);
 art.lineStyle(2,0xa97169).lineBetween(-2,-52,4,-52);
 art.fillStyle(p.hair).fillTriangle(-24,-69,-12,-91,10,-73).fillTriangle(-12,-84,4,-91,-3,-63).fillTriangle(2,-86,24,-70,13,-62).fillTriangle(-22,-76,-19,-55,-9,-80);
 art.fillStyle(p.trim,.42).fillTriangle(-17,-78,-8,-87,3,-80);
 if(armed&&kind==='berserker'){
  art.lineStyle(5,ink).lineBetween(24,-20,47,-78);art.lineStyle(3,p.weapon).lineBetween(24,-20,47,-78);
  art.fillStyle(p.trim).fillRoundedRect(20,-40,21,5,2);
 }else if(armed&&kind==='ranger'){
  art.lineStyle(4,ink).beginPath().arc(17,-41,26,-1.03,1.03,false).strokePath();
  art.lineStyle(2,p.weapon).beginPath().arc(17,-41,26,-1.03,1.03,false).strokePath();
  art.lineStyle(1,0xf9f3d6).lineBetween(30,-63,30,-19);
 }else if(armed){
  art.lineStyle(5,ink).lineBetween(28,-8,32,-75);art.lineStyle(3,p.trim).lineBetween(28,-8,32,-75);
  art.fillStyle(p.weapon,.25).fillCircle(32,-79,15);art.fillStyle(p.weapon).fillTriangle(25,-77,32,-94,40,-77);art.fillStyle(0xe7fbff).fillCircle(32,-81,4);
 }
 body.add([left,right,art]);root.add([shadow,body]);return {root,body,left,right};
}
