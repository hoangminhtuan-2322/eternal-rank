import Phaser from 'phaser';
import {stableFacing} from './foot-placement.ts';
import {PacedGame} from './paced-game.ts';
import {WORLD,VIEW,obstacles,move,stepWalk,cameraFor,type Direction,type Point,type GraphicsSettings,type HeroClass} from '../../../packages/game-core/src/exploration.ts';
import {drawTerrain,drawProp,createHero} from './world-art.ts';
import {heroTextureKey,preloadSceneArtwork} from './scene-materials.ts';
import {preloadDirectionalAtlas,createDirectionalView,explorationActions,paintedDirectionalEnabled} from './directional-view.ts';
import {smoothMotion} from './visual-motion.ts';
import {lightingProfile} from './environment-light.ts';
import {weatherClock,weatherProfile,rainDrop,rainFrame,fogBand} from './environment-weather.ts';
import {MOTE_COUNT,ENVIRONMENT_INTERVAL,inView,treeSway,motePose,reflectionPulse} from './environment-motion.ts';
import {atmosphereInterval,VisibleFps} from './render-budget.ts';
import {AdaptiveDecorations,boundedFrameDelta,cameraNeeded} from './adaptive-render.ts';
import {walkPose} from './character-motion.ts';
import {GAIT_LENGTH} from './hero-kinematics.ts';
import {sceneGrade,sceneLight} from './cinematic-light.ts';
import {createTrialBeacon} from './trial-beacon.ts';
export type Telemetry={x:number;y:number;cameraX:number;cameraY:number;fps:number;moving:boolean;particles:number;renderer:'webgl'|'canvas';rain:number;lighting:Atmosphere['light'];weather:Atmosphere['weather']};
export type Atmosphere={light:'cycle'|'day'|'night';weather:'clear'|'mist'|'rain'};
export type WorldOptions={usePainted?:boolean;landmarks?:readonly (Point&{label:string;kind:'npc'|'gate'})[];position:Point;kind:HeroClass;settings:GraphicsSettings;input:()=>ReadonlySet<Direction>;facing?:(dx:number,dy:number)=>Point;motionReset?:()=>number;running?:()=>boolean;onFrame:(value:Telemetry)=>void;onReady:()=>void;trialCheckpoint?:(point:Point,moving:boolean)=>Point|undefined;atmosphere?:()=>Atmosphere;decorationsVisible?:()=>boolean};
class GenesisScene extends Phaser.Scene{
 private beacon!:ReturnType<typeof createTrialBeacon>;
 private hero!:ReturnType<typeof createHero>;
 private directional?:ReturnType<typeof createDirectionalView>;
 private motes:Phaser.GameObjects.Arc[]=[];
 private position:Point;
 private velocity:Point={x:0,y:0};
 private resetVersion=0;
 private atmosphereLayer!:Phaser.GameObjects.Graphics;
 private reflections:Phaser.GameObjects.Image[]=[];
 private trees:Phaser.GameObjects.Image[]=[];
 private reflectionBase=0;
 private environmentWind=0;
 private grade?:ReturnType<typeof sceneGrade>;
 private lantern?:Phaser.GameObjects.Image;
 private cameraPosition:Point={x:0,y:0};
 private lastAtmosphere=-1000;
 private atmosphereTime=0;
 private atmosphereKey='';
 private lastMotes=-1000;
 private rain=0;
 private appliedAtmosphere:Atmosphere={light:'cycle',weather:'clear'};
 private lastReport=-1000;
 private gait=0;
 private heading:Point={x:1,y:0};
 private paintedHeading:Point={x:0,y:1};
 private paintedDirectional=false;
 private nextFoot=0;
 private footfalls:{light:Phaser.GameObjects.Ellipse;at:number}[]=[];
 private walkBlend=0;
 private readonly fpsSample=new VisibleFps();
 private readonly decorationBudget=new AdaptiveDecorations();
 private wasVisible=true;
 private firstRenderPending=true;
 private reportedMoving=false;
 constructor(private readonly options:WorldOptions){super('Genesis');this.position={...options.position};}
 preload(){preloadSceneArtwork(this,this.options.kind);if(!this.options.usePainted)preloadDirectionalAtlas(this,this.options.kind,explorationActions,this.options.settings.reduced);}
 create(){
  drawTerrain(this);
  this.beacon=createTrialBeacon(this,this.options.settings);
  const animateEnvironment=!this.options.settings.reduced&&this.options.settings.quality==='high';
  for(const o of obstacles){
   const tree=drawProp(this,o);
   if(animateEnvironment&&tree)this.trees.push(tree);
  }
  for(const p of this.options.landmarks??[]){
   if(p.kind==='gate'){
    this.add.ellipse(p.x,p.y,84,42,0x92d6f1,.19).setStrokeStyle(2,0xade6fc,.9).setDepth(p.y-1);
    this.add.text(p.x,p.y-14,'✦',{fontSize:'30px',color:'#b5e7ff'}).setOrigin(.5,1).setDepth(p.y);
   }else{
    const key=heroTextureKey(this.options.kind);
    this.add.ellipse(p.x,p.y,38,12,0x101522,.45).setDepth(p.y-1);
    if(this.textures.exists(key)){const actor=this.add.image(p.x,p.y,key).setOrigin(.5,1).setDepth(p.y);actor.setScale(78/actor.height);}
    else this.add.circle(p.x,p.y-24,10,0xcbb888).setDepth(p.y);
   }
   this.add.text(p.x,p.y-88,p.label,{fontSize:'12px',fontFamily:'system-ui',color:'#f8dfa8',backgroundColor:'#17242b',padding:{x:5,y:3}}).setOrigin(.5,1).setDepth(p.y+1);
  }
  this.hero=createHero(this,this.options.kind);
  if(!this.options.usePainted)this.directional=createDirectionalView(this,this.hero);
  this.paintedDirectional=!!this.options.usePainted||paintedDirectionalEnabled();
  if(animateEnvironment){
   for(let i=0;i<6;i++)this.footfalls.push({
    light:this.add.ellipse(0,0,9,5,0xe7c988,.15).setVisible(false),at:-1000,
   });
  }
  this.hero.root.setPosition(this.position.x,this.position.y).setDepth(this.position.y);
  this.cameras.main.setBounds(0,0,WORLD.width,WORLD.height);
  this.cameraPosition=cameraFor(this.position);
  this.cameras.main.setScroll(this.cameraPosition.x,this.cameraPosition.y);
  if(this.options.settings.quality==='high'){
   this.grade=sceneGrade(this,VIEW.width,VIEW.height,3995);
   this.lantern=sceneLight(this,'cool')?.setDisplaySize(128,71).setDepth(-85).setAlpha(0);
  }
  if(!this.options.settings.reduced&&this.options.settings.quality==='high'){
   for(let i=0;i<MOTE_COUNT;i++){
    const pose=motePose(i,0,0,0,0);
    this.motes.push(this.add.circle(pose.x,pose.y,pose.near?2.1:1.1,i%2?0xc5f6b7:0xf7e1a1,pose.alpha).setDepth(pose.near?3000:-80));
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
  this.game.events.once(Phaser.Core.Events.POST_RENDER,()=>{
   this.firstRenderPending=false;
   this.options.onReady();
  });
 }
 // Screen-space decoration only: no changes to world coordinates or collision.
 private paintAtmosphere(time:number,delta:number,visible:boolean,budget:1|2){
  const v=this.options.atmosphere?.()??{light:'cycle',weather:'clear'};
  const reduced=this.options.settings.reduced,low=this.options.settings.quality==='low';
  this.atmosphereTime=weatherClock(this.atmosphereTime,delta,visible,reduced);
  const key=v.light+'/'+v.weather+'/'+low+'/'+reduced+'/'+visible;
  const interval=atmosphereInterval(v.light,v.weather,visible,reduced,low)*budget;
  if(key===this.atmosphereKey&&time-this.lastAtmosphere<interval)return;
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
  this.reflectionBase=Math.min(.68,light.glowAlpha*weather.reflectionBoost);
  this.environmentWind=weather.wind;
  this.grade?.warm?.setAlpha(.16+.24*(1-light.night)*weather.intensity);
  this.grade?.cool?.setAlpha(.15+.27*light.night);
  this.lantern?.setAlpha(.07+.22*light.night);
  for(let i=0;i<this.reflections.length;i++){
   const alpha=visible&&!reduced&&!low?reflectionPulse(this.reflectionBase,i,this.atmosphereTime):this.reflectionBase;
   this.reflections[i].setAlpha(alpha);
  }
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
  if(weather.rainCount){
   const frame=rainFrame(this.atmosphereTime);
   for(let i=0;i<weather.rainCount;i++){
    const d=rainDrop(i,w,h,this.atmosphereTime,weather.wind,weather.intensity,frame);
    // All drops within a depth layer share the same width and alpha.
    if(i===0||i===24)g.lineStyle(d.width,i<24?0xb2c8df:0xe1ebf7,d.alpha);
    g.lineBetween(d.x,d.y,d.x+d.dx,d.y+d.dy);
   }
  }
 }
 // Decorative motion shares the paused local clock and never changes gameplay coordinates.
 private updateEnvironment(time:number,visible:boolean,budget:1|2){
  if(this.options.settings.reduced||this.options.settings.quality==='low'||!visible)return;
  if(time-this.lastMotes<ENVIRONMENT_INTERVAL*budget)return;
  this.lastMotes=time;
  const camera=this.cameras.main,{width,height}=VIEW,sx=camera.scrollX,sy=camera.scrollY;
  for(let i=0;i<this.trees.length;i++){
   const tree=this.trees[i];
   if(inView(tree.x,tree.y,sx,sy,width,height,160))tree.setRotation(treeSway(i,this.atmosphereTime,this.environmentWind));
  }
  for(let i=0;i<this.motes.length;i++){
   const m=this.motes[i],pose=motePose(i,this.atmosphereTime,sx,sy,this.environmentWind);
   const visible=inView(pose.x,pose.y,sx,sy,width,height);
   m.setVisible(visible);
   if(visible)m.setPosition(pose.x,pose.y).setAlpha(pose.alpha);
  }
  for(let i=0;i<this.reflections.length;i++){
   const light=this.reflections[i];
   if(inView(light.x,light.y,sx,sy,width,height,160))light.setAlpha(reflectionPulse(this.reflectionBase,i,this.atmosphereTime));
  }
 }
 update(time:number,rawDelta:number){
  const delta=boundedFrameDelta(rawDelta,100);
  const input=this.options.input(),reset=this.options.motionReset?.()??0;
  const running=this.options.running?.()===true;
  const resetChanged=reset!==this.resetVersion;
  if(resetChanged){
   this.resetVersion=reset;
   this.velocity={x:0,y:0};
  }
  const nextState=this.options.settings.reduced
   ?{position:input.size?move(this.position,input,delta,running):this.position,velocity:{x:0,y:0}}
   :stepWalk({position:this.position,velocity:this.velocity},input,delta,running);
  this.velocity=nextState.velocity;
  const next=nextState.position;
  const dx=next.x-this.position.x,dy=next.y-this.position.y,moving=Math.abs(dx)+Math.abs(dy)>.001;
  this.position=next;if(moving)this.hero.root.setPosition(next.x,next.y).setDepth(next.y);
  const target=cameraFor(next),camera=this.cameraPosition;
  if(this.options.settings.reduced){
   camera.x=target.x;camera.y=target.y;
  }else{
   camera.x=Math.abs(target.x-camera.x)<.025?target.x:smoothMotion(camera.x,target.x,delta,45);
   camera.y=Math.abs(target.y-camera.y)<.025?target.y:smoothMotion(camera.y,target.y,delta,45);
  }
  this.cameras.main.setScroll(camera.x,camera.y);
  this.lantern?.setPosition(next.x,next.y+1);
  const visible=this.options.decorationsVisible?.()!==false;
  // Avoid software/GPU rendering of the offscreen Sanctuary. Keep simulation and mobile input alive.
  const cameraVisible=cameraNeeded(this.firstRenderPending,visible,input.size>0||moving);
  if(this.cameras.main.visible!==cameraVisible)this.cameras.main.setVisible(cameraVisible);
  const visibilityChanged=visible!==this.wasVisible;
  this.wasVisible=visible;
  // Local movement remains responsive even if mobile controls are outside the canvas.
  if(visible||moving||visibilityChanged||this.reportedMoving){
   const frame=delta,travel=Math.hypot(dx,dy);
   if(moving){
    this.heading.x=smoothMotion(this.heading.x,dx/travel,frame,40);
    this.heading.y=smoothMotion(this.heading.y,dy/travel,frame,40);
    if(!this.paintedDirectional)this.hero.body.scaleX=stableFacing(this.hero.body.scaleX,this.heading.x,this.heading.y);
   }
   const speed=frame>0?travel*1000/frame:0;
   const strength=Math.min(1,speed/WORLD.speed);
   const effort=Phaser.Math.Clamp((speed-WORLD.speed)/(WORLD.runSpeed-WORLD.speed),0,1);
   this.walkBlend=smoothMotion(this.walkBlend,strength,frame,55);
   const previous=this.gait;
   this.gait=(this.gait+travel)%GAIT_LENGTH;
   const intent=this.options.facing?.(dx,dy);
   if(this.paintedDirectional&&intent){
    const magnitude=Math.hypot(intent.x,intent.y)||1;
    this.paintedHeading.x=smoothMotion(this.paintedHeading.x,intent.x/magnitude,frame,85);
    this.paintedHeading.y=smoothMotion(this.paintedHeading.y,intent.y/magnitude,frame,85);
    this.hero.body.scaleX=stableFacing(this.hero.body.scaleX,this.paintedHeading.x,this.paintedHeading.y);
   }
   const atlasShown=this.directional?.update({dx,dy,travel,running:effort>.45,scale:1,reduced:this.options.settings.reduced,reset:resetChanged,dt:frame,intent,committedIntent:!!intent})??false;
   if(!atlasShown){
    const pose=walkPose(this.options.kind,this.gait,this.walkBlend,time,this.options.settings.reduced);
    this.hero.rig?.walk(this.gait,this.options.settings.reduced?0:this.walkBlend,effort,(this.paintedDirectional?this.paintedHeading.x:this.heading.x)*this.hero.body.scaleX,this.paintedDirectional?this.paintedHeading.y:this.heading.y,1,{root:next,dt:frame,enabled:!this.options.settings.reduced});
    this.hero.setStride(pose.stride*(1+effort*.16));
    this.hero.body.y=this.hero.rig ? 0 : pose.bob*(1+effort*.22);
    const lean=this.hero.rig||this.options.settings.reduced||!moving?0:.037*dx/travel*this.walkBlend*(1+effort*.55);
    this.hero.body.rotation=smoothMotion(this.hero.body.rotation,lean,frame,40);
   }
   const halfStep=GAIT_LENGTH/2;
   if(visible&&travel>0&&this.footfalls.length&&Math.floor((previous+travel)/halfStep)>Math.floor(previous/halfStep)){
    const foot=this.footfalls[this.nextFoot];
    foot.at=time;
    const offset=this.nextFoot%2?4:-4;
    foot.light.setPosition(next.x-dx*.8-dy/travel*offset,next.y-dy*.8+dx/travel*offset+2)
     .setDepth(next.y-.1).setScale(.65).setVisible(true);
    this.nextFoot=(this.nextFoot+1)%this.footfalls.length;
   }
   for(const foot of this.footfalls){
    if(!foot.light.visible)continue;
    const progress=(time-foot.at)/220;
    if(progress>=1)foot.light.setVisible(false);
    else foot.light.setScale(.65+progress*.9).setAlpha(.27*(1-progress));
   }
  }
  const checkpoint=this.options.trialCheckpoint?.(next,moving);
  this.beacon(checkpoint,camera,time,visible);
  const previousAtmosphere=this.appliedAtmosphere;
  const budget=this.decorationBudget.sample(time,visible&&!this.options.settings.reduced&&this.options.settings.quality==='high',this.options.settings.fps);
  this.paintAtmosphere(time,delta,visible,budget);
  this.updateEnvironment(time,visible,budget);
  const measuredFps=this.fpsSample.sample(time,visible);
  if(previousAtmosphere!==this.appliedAtmosphere||visibilityChanged||moving!==this.reportedMoving||((visible||moving)&&time-this.lastReport>=160)){
   this.reportedMoving=moving;
   this.lastReport=time;const camera=this.cameras.main;
   this.options.onFrame({x:Math.round(next.x*10)/10,y:Math.round(next.y*10)/10,cameraX:Math.round(camera.scrollX),cameraY:Math.round(camera.scrollY),fps:measuredFps,moving,particles:this.motes.length,renderer:this.game.renderer.type===Phaser.WEBGL?'webgl':'canvas',rain:this.rain,lighting:this.appliedAtmosphere.light,weather:this.appliedAtmosphere.weather});
  }
 }
}
export function mountGenesis(parent:HTMLDivElement,options:WorldOptions){
 return new PacedGame({type:options.settings.quality==='low'?Phaser.CANVAS:Phaser.AUTO,parent,width:VIEW.width,height:VIEW.height,backgroundColor:'#102631',audio:{noAudio:true},render:{antialias:true,roundPixels:false},scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},scene:[new GenesisScene(options)]},options.settings.fps);
}
