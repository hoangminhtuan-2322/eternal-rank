import Phaser from 'phaser';
import {WORLD,VIEW,obstacles,move,cameraFor,type Direction,type Point,type GraphicsSettings,type HeroClass} from '../../../packages/game-core/src/exploration.ts';
import {drawTerrain,drawProp,createHero} from './world-art.ts';
import {preloadSceneArtwork} from './scene-materials.ts';
import {smoothMotion} from './visual-motion.ts';
import {lightingProfile} from './environment-light.ts';
import {weatherClock,weatherProfile,rainDrop,fogBand} from './environment-weather.ts';
export type Telemetry={x:number;y:number;cameraX:number;cameraY:number;fps:number;moving:boolean;particles:number;renderer:'webgl'|'canvas';rain:number;lighting:Atmosphere['light'];weather:Atmosphere['weather']};
export type Atmosphere={light:'cycle'|'day'|'night';weather:'clear'|'mist'|'rain'};
export type WorldOptions={position:Point;kind:HeroClass;settings:GraphicsSettings;input:()=>ReadonlySet<Direction>;onFrame:(value:Telemetry)=>void;onReady:()=>void;atmosphere?:()=>Atmosphere;decorationsVisible?:()=>boolean};
class GenesisScene extends Phaser.Scene{
 private hero!:ReturnType<typeof createHero>;
 private motes:Phaser.GameObjects.Arc[]=[];
 private position:Point;
 private atmosphereLayer!:Phaser.GameObjects.Graphics;
 private reflections:Phaser.GameObjects.Image[]=[];
 private lastAtmosphere=-1000;
 private atmosphereTime=0;
 private atmosphereKey='';
 private lastMotes=-1000;
 private rain=0;
 private appliedAtmosphere:Atmosphere={light:'cycle',weather:'clear'};
 private lastReport=-1000;
 private gait=0;
 private walkBlend=0;
 private frames=0;
 private sampleStart=0;
 private measuredFps=0;
 constructor(private readonly options:WorldOptions){super('Genesis');this.position={...options.position};}
 preload(){preloadSceneArtwork(this,this.options.kind);}
 create(){
  drawTerrain(this);for(const o of obstacles)drawProp(this,o);
  this.hero=createHero(this,this.options.kind);
  this.hero.root.setPosition(this.position.x,this.position.y).setDepth(this.position.y);
  this.cameras.main.setBounds(0,0,WORLD.width,WORLD.height);
  const c=cameraFor(this.position);this.cameras.main.setScroll(c.x,c.y);
  this.cameras.main.startFollow(this.hero.root,true,1,1);
  if(!this.options.settings.reduced&&this.options.settings.quality==='high'){
   for(let i=0;i<36;i++){const x=100+(i*137)%1400,y=80+(i*173)%940;
    this.motes.push(this.add.circle(x,y,1.5+i%3*.4,i%2?0xc5f6b7:0xf7e1a1,.65).setDepth(3000));
   }
  }
  // One shared, small radial texture for the three existing crystal/shrine objects.
  if(this.options.settings.quality==='high'){
   const key='u2-reflected-light';
   if(!this.textures.exists(key)){
    const tex=this.textures.createCanvas(key,128,128);
    if(tex){
     const ctx=tex.context,gradient=ctx.createRadialGradient(64,64,0,64,64,64);
     gradient.addColorStop(0,'rgba(159,226,239,0.64)');
     gradient.addColorStop(.35,'rgba(111,198,224,0.32)');
     gradient.addColorStop(1,'rgba(111,198,224,0)');
     ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);tex.refresh();
    }
   }
   if(this.textures.exists(key)){
    for(const o of obstacles){
     if(o.kind!=='crystal'&&o.kind!=='shrine')continue;
     this.reflections.push(this.add.image(o.x,o.y+3,key).setDepth(-90)
      .setDisplaySize(o.r*4.8,o.r*2.5).setAlpha(0));
    }
   }
  }
  this.atmosphereLayer=this.add.graphics().setScrollFactor(0).setDepth(4000);
  this.game.events.once(Phaser.Core.Events.POST_RENDER,this.options.onReady);
 }
 // Screen-space decoration only: no changes to world coordinates or collision.
 private paintAtmosphere(time:number,delta:number){
  const v=this.options.atmosphere?.()??{light:'cycle',weather:'clear'};
  const reduced=this.options.settings.reduced,low=this.options.settings.quality==='low';
  const visible=this.options.decorationsVisible?.()!==false;
  this.atmosphereTime=weatherClock(this.atmosphereTime,delta,visible,reduced);
  const animated=!reduced&&visible&&(!low||v.light==='cycle');
  const rainAnimated=animated&&!low&&v.weather==='rain';
  const key=v.light+'/'+v.weather+'/'+low+'/'+reduced+'/'+visible;
  const interval=!animated?Infinity:rainAnimated?50:!low&&v.weather==='mist'?100:500;
  if(key===this.atmosphereKey&&(time-this.lastAtmosphere<interval||v.light!=='cycle'&&!rainAnimated&&(v.weather!=='mist'||low||!animated)))return;
  const weather=weatherProfile(v.weather,this.atmosphereTime,visible,reduced,low);
  this.appliedAtmosphere=v;
  this.rain=weather.rainCount;
  this.lastAtmosphere=time;this.atmosphereKey=key;
  const g=this.atmosphereLayer;g.clear();
  const {width:w,height:h}=VIEW;
  const light=lightingProfile(v.light,v.weather,this.atmosphereTime,reduced,low);
  g.fillStyle(0x302654,light.coolAlpha).fillRect(0,0,w,h);
  g.fillStyle(0xe2b781,light.warmAlpha).fillRect(0,0,w,h);
  // Update only with the existing throttled atmosphere pass, never each frame.
  for(const reflection of this.reflections)reflection.setAlpha(Math.min(.68,light.glowAlpha*weather.reflectionBoost));
  this.hero.shadow.setPosition(light.shadowX,light.shadowY)
   .setScale(light.shadowScale,1).setFillStyle(0x101522,light.shadowAlpha);
  // Layered soft-edged bands, bounded to four; low quality uses two.
  for(let i=0;i<weather.fogBands;i++){
   const band=fogBand(i,w,h,this.atmosphereTime,weather.wind,weather.animated);
   const alpha=(v.weather==='mist'?.048:.030)*weather.intensity;
   g.fillStyle(0xc9d6e6,alpha*.44).fillEllipse(band.x,band.y,band.width,band.height);
   g.fillStyle(0xc9d6e6,alpha*.36).fillEllipse(band.x,band.y,band.width*.92,band.height*.66);
   g.fillStyle(0xd5e1ed,alpha*.20).fillEllipse(band.x,band.y,band.width*.8,band.height*.34);
  }
  // Two depth layers, same total particle budget as the earlier build.
  for(let i=0;i<weather.rainCount;i++){
   const d=rainDrop(i,w,h,this.atmosphereTime,weather.wind,weather.intensity);
   g.lineStyle(d.width, i<24?0xb2c8df:0xe1ebf7,d.alpha)
    .lineBetween(d.x,d.y,d.x+d.dx,d.y+d.dy);
  }
 }
 update(time:number,delta:number){
  const input=this.options.input();
  const next=input.size?move(this.position,input,delta):this.position;
  const dx=next.x-this.position.x,dy=next.y-this.position.y,moving=Math.abs(dx)+Math.abs(dy)>.001;
  this.position=next;if(moving)this.hero.root.setPosition(next.x,next.y).setDepth(next.y);
  if(dx!==0)this.hero.body.scaleX=dx<0?-1:1;
  const animate=!this.options.settings.reduced;
  const frame=Math.min(delta,50);
  this.walkBlend=smoothMotion(this.walkBlend,moving?1:0,frame,84);
  if(animate)this.gait+=frame*(.009+.008*this.walkBlend);
  const stride=Math.sin(this.gait);
  this.hero.setStride(animate?stride*.39*this.walkBlend:0);
  this.hero.body.y=animate?Phaser.Math.Linear(Math.sin(time*.003)*1.2,-Math.abs(stride)*3.8,this.walkBlend):0;
  const visible=this.options.decorationsVisible?.()!==false;
  if(visible&&time-this.lastMotes>=50){
   this.lastMotes=time;
   for(let i=0;i<this.motes.length;i++){const m=this.motes[i];m.y=80+(i*173)%940+Math.sin(time*.001+i)*9;m.alpha=.4+Math.sin(time*.002+i)*.25;}
  }
  this.paintAtmosphere(time,delta);
  if(!this.sampleStart)this.sampleStart=time;
  this.frames++;if(time-this.sampleStart>=1000){this.measuredFps=Math.round(this.frames*1000/(time-this.sampleStart));this.frames=0;this.sampleStart=time;}
  if(time-this.lastReport>=160){
   this.lastReport=time;const camera=this.cameras.main;
   this.options.onFrame({x:Math.round(next.x*10)/10,y:Math.round(next.y*10)/10,cameraX:Math.round(camera.scrollX),cameraY:Math.round(camera.scrollY),fps:this.measuredFps,moving,particles:this.motes.length,renderer:this.game.renderer.type===Phaser.WEBGL?'webgl':'canvas',rain:this.rain,lighting:this.appliedAtmosphere.light,weather:this.appliedAtmosphere.weather});
  }
 }
}
export function mountGenesis(parent:HTMLDivElement,options:WorldOptions){
 return new Phaser.Game({type:options.settings.quality==='low'?Phaser.CANVAS:Phaser.AUTO,parent,width:VIEW.width,height:VIEW.height,backgroundColor:'#102631',audio:{noAudio:true},render:{antialias:options.settings.quality==='high',roundPixels:true},fps:{target:options.settings.fps||60,limit:options.settings.fps,smoothStep:false},scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},scene:[new GenesisScene(options)]});
}
