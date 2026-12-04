import type Phaser from 'phaser';
import {WORLD} from '../../../packages/game-core/src/exploration.ts';
import {ARENA} from '../../../packages/game-core/src/spatial-combat.ts';

type Brush = CanvasRenderingContext2D;

function ellipse(ctx:Brush,x:number,y:number,rx:number,ry:number,color:string){
 ctx.beginPath();
 ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);
 ctx.fillStyle=color;
 ctx.fill();
}

function line(ctx:Brush,color:string,width:number,...points:number[]){
 ctx.beginPath();
 ctx.moveTo(points[0],points[1]);
 for(let i=2;i<points.length;i+=2)ctx.lineTo(points[i],points[i+1]);
 ctx.strokeStyle=color;
 ctx.lineWidth=width;
 ctx.stroke();
}

function seedRandom(seed:number){
 return ()=>{
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return seed/4294967296;
 };
}

function paintedTexture(scene:Phaser.Scene,key:string,width:number,height:number,paint:(ctx:Brush)=>void){
 if(scene.textures.exists(key))return key;
 const texture=scene.textures.createCanvas(key,width,height);
 if(!texture)throw new Error('Unable to create terrain texture: '+key);
 paint(texture.context);
 texture.refresh();
 return key;
}

function light(ctx:Brush,x:number,y:number,radius:number,color:string){
 const gradient=ctx.createRadialGradient(x,y,0,x,y,radius);
 gradient.addColorStop(0,color);
 gradient.addColorStop(1,'transparent');
 ctx.fillStyle=gradient;
 ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
}

function seal(ctx:Brush,x:number,y:number,rx:number,ry:number,color:string){
 ctx.save();
 ctx.translate(x,y);
 ctx.scale(rx,ry);
 ctx.strokeStyle=color;
 ctx.lineWidth=.017;
 for(const r of [.56,.81,1]){
  ctx.beginPath();
  ctx.arc(0,0,r,0,Math.PI*2);
  ctx.stroke();
 }
 for(let i=0;i<12;i++){
  ctx.save();
  ctx.rotate(i*Math.PI/6);
  line(ctx,color,.017,.81,0,.9,-.04,.97,0,.9,.04,.81,0);
  ctx.restore();
 }
 line(ctx,color,.017,0,-.53,.31,0,0,.53,-.31,0,0,-.53);
 ctx.restore();
}

export function sanctuaryTexture(scene:Phaser.Scene){
 return paintedTexture(scene,'origin-terrain',WORLD.width,WORLD.height,ctx=>{
  const {width,height}=WORLD;
  const random=seedRandom(7312);
  const base=ctx.createLinearGradient(0,0,width,height);
  base.addColorStop(0,'#102631');
  base.addColorStop(.54,'#245049');
  base.addColorStop(1,'#122e39');
  ctx.fillStyle=base;
  ctx.fillRect(0,0,width,height);
  light(ctx,800,410,685,'#82ae7444');
  light(ctx,1250,870,390,'#4e87b740');
  light(ctx,235,250,370,'#67699752');
  for(let i=0;i<1500;i++){
   const x=random()*width,y=random()*height;
   const r=2+random()*15;
   ellipse(ctx,x,y,r,r*.42,i%3?'#a1ce9520':'#071e3050');
   if(i%7===0){
    line(ctx,'#95c9a659',1,x,y,x-3,y-7,x+2,y-5,x,y);
    ellipse(ctx,x+2,y-5,1.4,1.4,i%2?'#bdb6ec':'#dbc391');
   }
  }
  // River and its near bank are paint layers over the original walkable map.
  ellipse(ctx,1632,550,192,585,'#17323f');
  ellipse(ctx,1640,550,182,578,'#285d69');
  ellipse(ctx,1659,550,176,571,'#153e58');
  for(let i=0;i<122;i++){
   const y=random()*height;
   const x=1640-177*Math.sqrt(1-((y-550)/578)**2)+random()*75;
   if(x<width)line(ctx,i%3?'#77c6cb50':'#d1ede980',i%3?1:2,x,y,x+8+random()*29,y-1);
  }
  // Stone causeway and terraced shrine plaza.
  ctx.fillStyle='#193b3d';
  ctx.fillRect(749,96,102,1004);
  ctx.fillStyle='#646f67';
  ctx.fillRect(757,96,86,1004);
  ctx.fillStyle='#8a9380';
  ctx.fillRect(764,96,72,1004);
  for(let y=106;y<height;y+=26){
   line(ctx,'#3e5c59',2,764,y,836,y);
   line(ctx,'#aeb3a0',1,764,y+2,835,y+2);
   line(ctx,'#5b7470',1,781+y%39,y+2,781+y%39,y+25);
  }
  line(ctx,'#e7c892aa',2,761,98,761,height,839,height,839,98);
  ellipse(ctx,800,330,204,157,'#16363a');
  ellipse(ctx,800,325,196,150,'#adb293');
  ellipse(ctx,800,323,188,140,'#4f7167');
  ellipse(ctx,800,319,173,128,'#638a79');
  light(ctx,800,315,141,'#9bdbab55');
  seal(ctx,800,317,164,117,'#e6ddab99');
  for(let y=494;y<height;y+=128){
   line(ctx,'#e4dbc090',1.5,800,y-11,813,y,800,y+11,787,y,800,y-11);
  }
  ctx.strokeStyle='#17313d';
  ctx.lineWidth=8;
  ctx.strokeRect(1,1,width-2,height-2);
 });
}

function hex(color:number){
 return '#'+color.toString(16).padStart(6,'0');
}

export function arenaTexture(scene:Phaser.Scene,accent=0x70cbb5){
 return paintedTexture(scene,'spatial-floor-'+accent,ARENA.width,ARENA.height,ctx=>{
  const {width,height}=ARENA;
  const random=seedRandom(599);
  const color=hex(accent);
  ctx.fillStyle='#111f2b';
  ctx.fillRect(0,0,width,height);
  light(ctx,width/2,height/2,430,color+'65');
  ctx.fillStyle='#142531';
  ctx.fillRect(24,24,width-48,height-48);
  ctx.strokeStyle=color+'90';
  ctx.lineWidth=2;
  ctx.strokeRect(24,24,width-48,height-48);
  ctx.fillStyle='#2d4650';
  ctx.fillRect(49,48,width-98,height-96);
  for(let y=52;y<height-50;y+=32){
   for(let x=53;x<width-50;x+=43){
    ctx.fillStyle=random()<.35?'#3d5660':'#334e58';
    ctx.fillRect(x,y,Math.min(40,width-52-x),Math.min(29,height-49-y));
    line(ctx,'#6a87954a',1,x,y,x+Math.min(40,width-52-x),y);
   }
  }
  light(ctx,width/2,height/2,225,color+'2e');
  seal(ctx,width/2,height/2,99,87,color+'91');
  for(const x of [38,width-38]){
   for(let y=47;y<height-31;y+=43){
    line(ctx,color+'9b',1.5,x-6,y,x,y-9,x+6,y,x,y+9,x-6,y);
   }
  }
  for(const x of [67,width-67])for(const y of [62,height-62]){
   light(ctx,x,y,47,color+'55');
   ellipse(ctx,x,y,6,6,color);
   ellipse(ctx,x,y,2.5,2.5,'#efffeb');
  }
 });
}
