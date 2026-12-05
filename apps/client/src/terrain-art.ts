import type Phaser from 'phaser';
import {WORLD,obstacles} from '../../../packages/game-core/src/exploration.ts';
import {ARENA} from '../../../packages/game-core/src/spatial-combat.ts';

import {groundTextureKey} from './scene-materials.ts';
import {groundDetails,riverEdge,shadowProfile} from './environment-art.ts';

type Brush = CanvasRenderingContext2D;

function paintStoneGrain(scene: Phaser.Scene, ctx: Brush, width: number, height: number, opacity: number) {
 if (!scene.textures.exists(groundTextureKey)) return;
 const image = scene.textures.get(groundTextureKey).getSourceImage();
 if (!(image instanceof HTMLImageElement)) return;
 const pattern = ctx.createPattern(image, 'repeat');
 if (!pattern) return;
 ctx.save();
 ctx.globalAlpha = opacity;
 ctx.globalCompositeOperation = 'soft-light';
 ctx.fillStyle = pattern;
 ctx.fillRect(0, 0, width, height);
 ctx.restore();
}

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

// Static, seeded terrain art. The game-core collision geometry is never modified.
function polygon(ctx:Brush,color:string,points:number[]){
 ctx.beginPath();ctx.moveTo(points[0],points[1]);
 for(let i=2;i<points.length;i+=2)ctx.lineTo(points[i],points[i+1]);
 ctx.closePath();ctx.fillStyle=color;ctx.fill();
}
function stone(ctx:Brush,x:number,y:number,w:number,h:number,tone:string){
 // Chipped edges are stable per stone and baked once with the terrain.
 const variation=(Math.floor(x)*17+Math.floor(y)*23)%7;
 const a=2+variation%3,b=2+(variation+1)%4;
 polygon(ctx,'#0a111b80',[x+3,y+5,x+w+3,y+5,x+w+3,y+h+4,x+3,y+h+4]);
 polygon(ctx,tone,[x+a,y,x+w-b,y+1,x+w,y+b,x+w-1,y+h-a,x+w-a,y+h,x+b,y+h-1,x,y+h-b,x+1,y+a]);
 line(ctx,'#c9c0ad48',1,x+a,y+1,x+w-b,y+2,x+w-1,y+b+1);
 line(ctx,'#11131c66',1,x+b,y+h-2,x+w-a,y+h-1,x+w-2,y+h-a);
 if(variation>3&&w>20&&h>15){
  line(ctx,'#17212c59',1,x+w*.48,y+2,x+w*.42,y+h*.28,x+w*.57,y+h*.51,x+w*.52,y+h*.73);
 }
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
  base.addColorStop(0,'#17243a');
  base.addColorStop(.48,'#354c4d');
  base.addColorStop(1,'#15283a');
  ctx.fillStyle=base;
  ctx.fillRect(0,0,width,height);
  // Large, soft pools of color make the terrain read as a moonlit landscape.
  light(ctx,800,350,690,'#bbbd8244');
  light(ctx,1250,870,390,'#648db746');
  light(ctx,235,250,370,'#8b72a34b');
  light(ctx,480,865,290,'#b9a16a26');
  for(let i=0;i<145;i++){
   const x=random()*width,y=random()*height;
   light(ctx,x,y,25+random()*71,i%3===0?'#1324352d':'#90aa6b15');
  }
  for(let i=0;i<1500;i++){
   const x=random()*width,y=random()*height;
   const r=1+random()*7;
   polygon(ctx,i%3?'#a4bf9820':'#101b2c31',[x-r,y,x-r*.3,y-r*.37,x+r*.7,y-r*.16,x+r,y+r*.18,x+r*.2,y+r*.41]);
   if(i%7===0){
    line(ctx,'#95c9a659',1,x,y,x-3,y-7,x+2,y-5,x,y);
    ellipse(ctx,x+2,y-5,1.4,1.4,i%2?'#bdb6ec':'#dbc391');
   }
  }
  // Leaf litter and small grass clumps remain purely decorative.
  for(let i=0;i<420;i++){
   const x=random()*width,y=random()*height;
   if(Math.abs(x-800)<65||(x-800)**2/225**2+(y-325)**2/175**2<1)continue;
   const h=3+random()*8;
   line(ctx,'#172e30aa',1.3,x-3,y+1,x,y-h,x+2,y);
   line(ctx,'#96b68b80',1,x,y,x+4,y-h*.7);
   if(i%8===0)ellipse(ctx,x+4,y-h*.7,2,1.4,i%16===0?'#e3c4a6':'#b4a2d2');
  }
  // Weathered meadow: seeded micro-stones and moss, baked into the same texture.
  for(const d of groundDetails(width,height)){
   if(Math.abs(d.x-800)<122||(d.x-800)**2/223**2+(d.y-325)**2/176**2<1||d.x>riverEdge(d.y)-22)continue;
   if(d.variant===0){
    ellipse(ctx,d.x+1,d.y+2,d.size,d.size*.44,'#0b172b65');
    polygon(ctx,'#8d9b9760',[d.x-d.size,d.y,d.x-d.size*.4,d.y-d.size*.5,d.x+d.size*.6,d.y-d.size*.4,d.x+d.size,d.y+d.size*.2]);
    line(ctx,'#cad0bc5e',1,d.x-d.size*.4,d.y-d.size*.5,d.x+d.size*.6,d.y-d.size*.4);
   }else{
    ellipse(ctx,d.x,d.y,d.size*1.2,d.size*.45,d.variant===1?'#80976b38':'#213d3c50');
   }
  }
  // River and its near bank are paint layers over the original walkable map.
  ellipse(ctx,1632,550,198,589,'#101b2b');
  ellipse(ctx,1634,550,190,583,'#827b6a');
  ellipse(ctx,1640,550,183,578,'#32536a');
  ellipse(ctx,1659,550,176,571,'#1a3654');
  light(ctx,1585,390,154,'#c1d4df45');
  for(let i=0;i<122;i++){
   const y=random()*height;
   const x=riverEdge(y)+6+random()*75;
   if(x<width)line(ctx,i%3?'#77c6cb50':'#d1ede980',i%3?1:2,x,y,x+8+random()*29,y-1);
  }
  // Broken shoreline highlights follow the existing elliptical river bank.
  for(let y=12;y<height-8;y+=19){
   const x=riverEdge(y);
   if(x>width-7)continue;
   line(ctx,'#b8d1c34a',1,x-3,y,x+2,y+7,x+9,y+13);
   if(y%3===0)ellipse(ctx,x-9,y+4,4,2,'#9baf9385');
  }
  // Weathered terrace slabs mark the route to the sanctuary without changing its collision geometry.
  for(const side of [-1,1]){
   const inner=800+side*82, outer=800+side*118;
   line(ctx,'#191d29b0',6,inner,487,inner,1020);
   line(ctx,'#bcab8b65',2,outer,510,outer,1014);
   for(let y=518;y<1010;y+=48){
    const edge=Math.min(inner,outer)+3;
    stone(ctx,edge,y,Math.abs(inner-outer)-6,16,Math.floor(y/48)%2===0?'#59636b':'#636765');
    line(ctx,'#c1a47a58',1,inner,y+23,outer,y+23);
   }
  }
  // A broad, beveled flagstone causeway follows the existing central path.
  ctx.fillStyle='#172630';ctx.fillRect(740,96,120,1004);
  ctx.fillStyle='#625c60';ctx.fillRect(748,96,104,1004);
  ctx.fillStyle='#292d38';ctx.fillRect(756,96,88,1004);
  const stones=['#72797b','#666e72','#7e817e','#59686d','#8a8780'];
  for(let y=100;y<height;y+=28){
   const split=781+Math.floor(random()*33);
   const h=Math.min(26,height-y);
   stone(ctx,759,y,split-761,h,stones[Math.floor(random()*stones.length)]);
   stone(ctx,split,y,841-split,h,stones[Math.floor(random()*stones.length)]);
   if(y%3===1)line(ctx,'#252b3580',1,split+5,y+5,split+12,y+12,split+10,y+17);
  }
  for(let y=100;y<height;y+=36){
   const h=Math.min(33,height-y);
   stone(ctx,745,y,11,h,'#82796b');stone(ctx,844,y,11,h,'#82796b');
  }
  line(ctx,'#d8b58199',2,757,98,757,height,843,height,843,98);
  // The spawn seal and trailheads are baked into the flagstones.
  const gate=WORLD.spawn;
  ellipse(ctx,gate.x,gate.y+3,43,28,'#17262e');
  ellipse(ctx,gate.x,gate.y,40,25,'#40545a');
  ellipse(ctx,gate.x,gate.y,35,21,'#263c47');
  seal(ctx,gate.x,gate.y,35,21,'#ead09eb5');
  for(const side of [-1,1]){
   const lampX=gate.x+side*121;
   light(ctx,lampX,gate.y,54,'#ebaa5454');
   stone(ctx,lampX-8,gate.y-17,16,13,'#8c8069');
   ellipse(ctx,lampX,gate.y-15,5.8,3.2,'#fee7ad');
   for(let i=0;i<5;i++){
    const x=gate.x+side*(66+i*10),y=gate.y-2+i%2*4;
    stone(ctx,x-4,y,9,7,i%2?'#837f67':'#696f63');
   }
  }
  // Concentric masonry, individually cut radial stones, and engraved rune inlay.
  ellipse(ctx,804,338,211,162,'#111c28b0');
  ellipse(ctx,800,331,204,157,'#424b51');
  ellipse(ctx,800,325,198,151,'#b0a78c');
  ellipse(ctx,800,323,190,143,'#303f49');
  ellipse(ctx,800,319,178,132,'#5f7475');
  ctx.save();ctx.translate(800,319);ctx.scale(1,.74);
  for(let i=0;i<40;i++){
   const a=i*Math.PI/20,b=a+Math.PI/20-.016;
   ctx.beginPath();ctx.arc(0,0,186,a,b);ctx.arc(0,0,171,b,a,true);ctx.closePath();
   ctx.fillStyle=i%3===0?'#aaa18a':'#8e8b7d';ctx.fill();
   line(ctx,'#262e3888',1,171*Math.cos(a),171*Math.sin(a),186*Math.cos(a),186*Math.sin(a));
  }
  ctx.restore();
  ellipse(ctx,800,319,152,112,'#485c64');
  for(let y=221;y<422;y+=25)for(let x=650;x<955;x+=30){
   if((x-800)**2/144**2+(y-319)**2/104**2<.83)ellipse(ctx,x,y,12,4,'#a6aeb00c');
  }
  ctx.save();
  ctx.translate(800,319);
  ctx.scale(1,.74);
  for(let i=0;i<8;i++){
   ctx.rotate(Math.PI/4);
   polygon(ctx,'#182c3c8a',[0,-145,19,-118,0,-91,-19,-118]);
   line(ctx,'#bdab8888',1.5,0,-140,15,-118,0,-96,-15,-118,0,-140);
  }
  ctx.restore();
  // Surface texture stays in one canvas; no new per-frame draw layer.
  paintStoneGrain(scene,ctx,width,height,.88);
  for(let i=0;i<24;i++){
   const a=i*Math.PI/12;
   const x=800+Math.cos(a)*158,y=319+Math.sin(a)*115;
   ellipse(ctx,x+1,y+2,3.2,2,'#14232c80');
   ellipse(ctx,x,y,2.1,1.3,'#ddc79a99');
  }
  light(ctx,800,315,145,'#a2cde94a');
  seal(ctx,800,317,164,117,'#e6d9adbf');
  seal(ctx,800,317,91,65,'#a0d2e18c');
  for(let y=494;y<height;y+=128){
   line(ctx,'#e4dbc090',1.5,800,y-11,813,y,800,y+11,787,y,800,y-11);
  }
  // Painted contact shadows anchor the existing props without adding collisions.
  for(const o of obstacles){
   const p=shadowProfile(o.r,o.kind);
   for(let i=0;i<3;i++){
    const scale=1-i*.17;
    ellipse(ctx,o.x+p.dx,o.y+p.dy,p.rx*scale,p.ry*scale,i===0?'#10182722':i===1?'#10182730':'#1018273c');
   }
   if(o.kind==='tree'){
    for(let i=0;i<12;i++){
     const a=random()*Math.PI*2,r=o.r*(.76+random()*.5);
     ellipse(ctx,o.x+Math.cos(a)*r,o.y+Math.sin(a)*r*.48,3+random()*5,2,i%2?'#a5a17b35':'#15283155');
    }
   }else if(o.kind==='crystal'||o.kind==='shrine'){
    light(ctx,o.x,o.y-5,o.r*2.6,o.kind==='crystal'?'#83c6ec3d':'#b9dfe840');
   }
  }
  // Edge shading is baked once; no per-frame lighting passes.
  const edge=ctx.createRadialGradient(width/2,height/2,height*.26,width/2,height/2,width*.61);
  edge.addColorStop(0,'#080d1900');edge.addColorStop(1,'#080d1959');
  ctx.fillStyle=edge;ctx.fillRect(0,0,width,height);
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
  // Dark cathedral floor: restrained contrast keeps red hazard telegraphs legible.
  const bg=ctx.createLinearGradient(0,0,width,height);
  bg.addColorStop(0,'#121523');bg.addColorStop(.52,'#252c39');bg.addColorStop(1,'#121927');
  ctx.fillStyle=bg;ctx.fillRect(0,0,width,height);
  ctx.fillStyle='#1c2330';ctx.fillRect(24,24,width-48,height-48);
  ctx.strokeStyle=color+'90';ctx.lineWidth=2;ctx.strokeRect(24,24,width-48,height-48);
  ctx.strokeStyle='#a08d754d';ctx.lineWidth=1;ctx.strokeRect(30,30,width-60,height-60);
  ctx.fillStyle='#202731';ctx.fillRect(49,48,width-98,height-96);
  const stoneTones=['#39404d','#424955','#343d49','#4a505b','#3b4350'];
  for(let y=52;y<height-50;y+=32){
   for(let x=53;x<width-50;x+=43){
    const w=Math.min(40,width-52-x),h=Math.min(29,height-49-y);
    if(w<7||h<7)continue;
    stone(ctx,x,y,w,h,stoneTones[Math.floor(random()*stoneTones.length)]);
    if(random()<.24&&w>24&&h>18)line(ctx,'#11192568',1,x+6,y+5,x+17,y+12,x+13,y+17,x+23,y+21);
   }
  }
  for(const y of [39,height-39])for(let x=56;x<width-50;x+=43){
   line(ctx,'#b4a08970',1,x-7,y,x,y-5,x+7,y,x,y+5,x-7,y);
  }
  paintStoneGrain(scene,ctx,width,height,.66);
  // Low-contrast worn masonry accents; preserve telegraph contrast.
  for(const d of groundDetails(width,height,851,180)){
   if(d.x<52||d.x>width-52||d.y<51||d.y>height-51)continue;
   ellipse(ctx,d.x,d.y,d.size*.8,d.size*.24,d.variant===0?'#b2b5b41c':'#121a2429');
  }
  // Recessed metal channel and inlaid corners frame the arena at low contrast.
  for(const offset of [14,18]){
   ctx.strokeStyle=offset===14?'#121723':'#a4917552';
   ctx.lineWidth=offset===14?5:1;
   ctx.strokeRect(offset,offset,width-offset*2,height-offset*2);
  }
  for(const x of [57,width-57])for(const y of [56,height-56]){
   ellipse(ctx,x,y,31,22,'#161d29');
   ellipse(ctx,x,y,27,19,'#746a5d');
   ellipse(ctx,x,y,23,16,'#252c37');
  }
  light(ctx,width/2,height/2,225,color+'26');
  seal(ctx,width/2,height/2,99,87,color+'91');
  seal(ctx,width/2,height/2,119,106,color+'3d');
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
