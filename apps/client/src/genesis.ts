import Phaser from 'phaser';
import {stableFacing} from './foot-placement.ts';
import {turnHeading,blendBodyPose,RenderCadence,type BodyPose} from './motion-polish.ts';
import {PacedGame} from './paced-game.ts';
import {FrameWorkProfile} from './frame-work-profile.ts';
import {sprintWeight,atlasLocomotionAllowed} from './locomotion-presentation.ts';
import {WORLD,VIEW,obstacles,move,stepWalk,cameraFor,type Direction,type Point,type GraphicsSettings,type HeroClass} from '../../../packages/game-core/src/exploration.ts';
import {drawTerrain,drawProp,createHero} from './world-art.ts';
import {heroTextureKey,preloadSceneArtwork,heroArtwork,classWeapon,weaponArtwork,weaponTextureKey,opponentArtwork,opponentTextureKey} from './scene-materials.ts';
import {preloadDirectionalAtlas,createDirectionalView,explorationActions,paintedDirectionalEnabled} from './directional-view.ts';
import type {CombatView,OpenAction} from '../../../packages/game-core/src/open-world-combat.ts';
import type {EnemyId,WeaponId} from '../../../packages/game-core/src/combat.ts';
import type {WorldPlayer} from '../../../packages/game-core/src/world-sync.ts';
import {combatCamera,combatCameraStep,layoutCombatLabels,type LabelAnchor,mobPose,advancedMobPose,overlapOpacity,peerLabelLane,withinCombatView} from './combat-presentation.ts';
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
export type Telemetry={bossHazards?:number;combatTargets?:{id:string;x:number;y:number}[];combatStrikes?:number;combatSkillEffects?:number;peersRendered?:number;x:number;y:number;cameraX:number;cameraY:number;fps:number;moving:boolean;particles:number;renderer:'webgl'|'canvas';rain:number;lighting:Atmosphere['light'];weather:Atmosphere['weather']};
export type Atmosphere={light:'cycle'|'day'|'night';weather:'clear'|'mist'|'rain'};
export type WorldOptions={sharedWorld?:()=>{self:Point;peers:WorldPlayer[];combat?:CombatView}|undefined;combatEnabled?:boolean;interactiveEnabled?:boolean;selectedTarget?:()=>string;combatAction?:(action:OpenAction)=>void;usePainted?:boolean;directionalPreview?:boolean;landmarks?:readonly (Point&{label:string;kind:'npc'|'gate'})[];position:Point;kind:HeroClass;settings:GraphicsSettings;input:()=>ReadonlySet<Direction>;facing?:(dx:number,dy:number)=>Point;motionReset?:()=>number;running?:()=>boolean;onFrame:(value:Telemetry)=>void;onReady:()=>void;trialCheckpoint?:(point:Point,moving:boolean)=>Point|undefined;atmosphere?:()=>Atmosphere;decorationsVisible?:()=>boolean};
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
 private labelLayoutAt=-1000;
 private labelOffsets=new Map<string,number|null>();
 private gait=0;
 private heading:Point={x:1,y:0};
 private paintedHeading:Point={x:0,y:1};
 private paintedDirectional=false;
 private nextFoot=0;
 private footfalls:{light:Phaser.GameObjects.Ellipse;at:number}[]=[];
 private walkBlend=0;
 private runWeight=0;
 private readonly fpsSample=new VisibleFps();
 private readonly decorationBudget=new AdaptiveDecorations();
 private wasVisible=true;
 private peers=new Map<string,{hero:ReturnType<typeof createHero>;label:Phaser.GameObjects.Text;position:Point;gait:number;blend:number;runWeight:number;striking:boolean;heading:Point}>();
 private foes=new Map<string,{sprite:Phaser.GameObjects.Image;hp:Phaser.GameObjects.Rectangle;track:Phaser.GameObjects.Rectangle;label:Phaser.GameObjects.Text;ring:Phaser.GameObjects.Ellipse;shadow:Phaser.GameObjects.Ellipse;hazard?:Phaser.GameObjects.Ellipse;base:number;gait:number;motionBlend:number;state:CombatView['mobs'][number]['state'];stateAt:number;hitAt:number;lastHp:number;pose:BodyPose}>();
 private loot=new Map<string,Phaser.GameObjects.Text>();
 private combatEffects:{view:Phaser.GameObjects.Text;until:number}[]=[];
 private lastCombatEvent=0;
 private combatEpoch='';
 private dungeonFloor?:Phaser.GameObjects.Image;
 private dungeonSigil?:Phaser.GameObjects.Ellipse;
 private dungeonRoomLabel?:Phaser.GameObjects.Text;
 private dungeonRegion=false;
 private surfaceNpcViews:{setVisible:(v:boolean)=>unknown}[]=[];
 private regionLabel?:Phaser.GameObjects.Text;
 private strikes=new Map<string,{at:number;skill:boolean;target:Point;weapon?:WeaponId}>();
 private impacts:{view:Phaser.GameObjects.Ellipse;until:number;start:number}[]=[];
 private trails:{view:Phaser.GameObjects.Ellipse;from:Point;to:Point;start:number;until:number}[]=[];
 private firstRenderPending=true;
 private reportedMoving=false;
 private workProfile?:FrameWorkProfile;
 private localPoseUntil=Infinity;
 private localPoseInitialized=false;
 constructor(private readonly options:WorldOptions){super('Genesis');this.position={...options.position};}
 preload(){preloadSceneArtwork(this,this.options.kind);if(this.options.sharedWorld)for(const kind of ['berserker','ranger','elementalist'] as const){if(kind===this.options.kind)continue;this.load.image(heroTextureKey(kind),heroArtwork[kind]);const w=classWeapon[kind];this.load.image(weaponTextureKey(w),weaponArtwork[w]);}if(this.options.combatEnabled)for(const id of Object.keys(weaponArtwork) as WeaponId[])if(!Object.values(classWeapon).includes(id))this.load.image(weaponTextureKey(id),weaponArtwork[id]);if(this.options.combatEnabled)for(const kind of Object.keys(opponentArtwork) as EnemyId[])this.load.image(opponentTextureKey(kind),opponentArtwork[kind]);if(!this.options.usePainted||this.options.directionalPreview)preloadDirectionalAtlas(this,this.options.kind,explorationActions,this.options.settings.reduced);}
 create(){
  drawTerrain(this);
  if(this.options.combatEnabled){
   this.add.rectangle(WORLD.width/2,900,WORLD.width,2,0xca8858,.65).setDepth(1);
   this.regionLabel=this.add.text(WORLD.width/2,905,'WILDS · PvE',{fontSize:'12px',color:'#ebc5a4',stroke:'#14221d',strokeThickness:3}).setOrigin(.5,0).setDepth(2);
  }
  this.beacon=createTrialBeacon(this,this.options.settings);
  const animateEnvironment=!this.options.settings.reduced&&this.options.settings.quality==='high';
  for(const o of obstacles){
   const tree=drawProp(this,o);
   if(animateEnvironment&&tree)this.trees.push(tree);
  }
  for(const p of this.options.landmarks??[]){
   const before=this.children.list.length;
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
   if(p.kind==='npc')for(const child of this.children.list.slice(before)){if('setVisible' in child)this.surfaceNpcViews.push(child as unknown as {setVisible:(v:boolean)=>unknown});}
  }
  this.hero=createHero(this,this.options.kind);
  if(this.options.combatEnabled)this.hero.shadow.setStrokeStyle(1.5,0xade5ef,.85);
  if(!this.options.usePainted||this.options.directionalPreview)this.directional=createDirectionalView(this,this.hero);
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
  // Extra telemetry is opt-in and loopback-only; no production frame overhead.
  if(this.options.interactiveEnabled&&['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&new URLSearchParams(location.search).get('ugw05-metrics')==='1'){
   const cadence=new RenderCadence(),canvas=this.game.canvas,profile=new FrameWorkProfile();
   this.workProfile=profile;
   let renderStart:number|undefined;
   const preRender=()=>{renderStart=performance.now();};
   let previous:ReturnType<NonNullable<typeof this.hero.rig>['contactSnapshot']>,samples=0,sum=0,max=0;
   const observe=()=>{
    const visible=!document.hidden&&this.cameras.main.visible;
    const now=performance.now();
    if(visible&&renderStart!==undefined)profile.record('render',now-renderStart);else if(!visible)profile.reset();
    renderStart=undefined;
    const result=cadence.sample(now,visible);
    const current=visible?this.hero.rig?.contactSnapshot():undefined;
    if(current&&previous&&current.epoch===previous.epoch&&Math.hypot(current.root.x-previous.root.x,current.root.y-previous.root.y)>.01){
     for(let i=0;i<current.feet.length;i++){const f=current.feet[i],p=previous.feet[i];if(f.planted&&p?.planted&&f.anchor===p.anchor){const slip=Math.hypot(f.point.x-p.point.x,f.point.y-p.point.y);if(Number.isFinite(slip)){samples++;sum+=slip;max=Math.max(max,slip);}}}
    }
    previous=current;
    if(result){canvas.dataset.ugw05Render=JSON.stringify({...result,foot:{samples,mean:samples?sum/samples:0,max}});
     canvas.dataset.ugw05Work=JSON.stringify({renderer:this.game.renderer.type===Phaser.WEBGL?'webgl':'canvas',windowFrames:result.count,phases:profile.flush()});
    }
   };
   this.game.events.on(Phaser.Core.Events.PRE_RENDER,preRender);
   this.game.events.on(Phaser.Core.Events.POST_RENDER,observe);
   this.events.once('shutdown',()=>{this.game.events.off(Phaser.Core.Events.PRE_RENDER,preRender);this.game.events.off(Phaser.Core.Events.POST_RENDER,observe);this.workProfile=undefined;delete canvas.dataset.ugw05Render;delete canvas.dataset.ugw05Work;});
  }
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
 private updateRegion(c:CombatView|undefined){
  if(!c)return;
  const inside=!!c.dungeon;
  if(inside!==this.dungeonRegion){
   this.dungeonRegion=inside;
   for(const view of this.surfaceNpcViews)view.setVisible(!inside);
   this.regionLabel?.setVisible(!inside);
   if(inside&&!this.dungeonFloor){
    const key='ugw042-stone-floor';
    if(!this.textures.exists(key)){
     const tex=this.textures.createCanvas(key,WORLD.width,300);
     if(tex){const ctx=tex.context;ctx.fillStyle='#354044';ctx.fillRect(0,0,WORLD.width,300);
      for(let y=0;y<300;y+=36)for(let x=-40;x<WORLD.width;x+=80){const px=x+(y%72?40:0);ctx.fillStyle=['#424b4c','#394547','#4a5352'][Math.abs((x/40+y/36)|0)%3];ctx.fillRect(px+1,y+1,78,34);ctx.fillStyle='#58605a';ctx.fillRect(px+2,y+2,76,2);ctx.fillStyle='#252f33';ctx.fillRect(px+2,y+32,76,2);}
      const shade=ctx.createLinearGradient(0,0,0,300);shade.addColorStop(0,'rgba(24,34,42,.18)');shade.addColorStop(.55,'rgba(20,24,30,0)');shade.addColorStop(1,'rgba(15,18,26,.42)');ctx.fillStyle=shade;ctx.fillRect(0,0,WORLD.width,300);tex.refresh();}
    }
    if(this.textures.exists(key))this.dungeonFloor=this.add.image(0,800,key).setOrigin(0).setDepth(-95);
    this.dungeonSigil=this.add.ellipse(800,986,200,92,0x90b3b6,.08).setStrokeStyle(2,0xb7d4ca,.55).setDepth(-94);
    this.dungeonRoomLabel=this.add.text(800,805,'',{fontSize:'13px',color:'#d8e5da',stroke:'#20292d',strokeThickness:3}).setOrigin(.5,0).setDepth(2);
   }
   this.dungeonFloor?.setVisible(inside);this.dungeonSigil?.setVisible(inside);this.dungeonRoomLabel?.setVisible(inside);
  }
  if(c.dungeon){const text='MOSS CAVERN · '+c.dungeon.room+'/3';if(this.dungeonRoomLabel?.text!==text)this.dungeonRoomLabel?.setText(text);}
 }
 private updateCombat(c:CombatView|undefined,delta:number,time:number){
  if(c&&c.epoch!==this.combatEpoch){for(const e of this.combatEffects)e.view.destroy();this.combatEffects=[];for(const e of this.impacts)e.view.destroy();this.impacts=[];for(const e of this.trails)e.view.destroy();this.trails=[];this.labelOffsets.clear();this.labelLayoutAt=-1000;}
  this.updateRegion(c);
  const camera=this.cameraPosition,selected=this.options.selectedTarget?.();
  const mobs=c?.mobs.filter(m=>withinCombatView(m,camera,115)&&(m.hp>0||this.foes.has(m.id)))??[],ids=new Set(mobs.map(m=>m.id));
  for(const [id,v] of this.foes)if(!ids.has(id)){v.sprite.destroy();v.hp.destroy();v.track.destroy();v.label.destroy();v.ring.destroy();v.shadow.destroy();v.hazard?.destroy();this.foes.delete(id);}
  for(const m of mobs){
   let v=this.foes.get(m.id);
   if(!v){
    const sprite=this.add.image(m.x,m.y,opponentTextureKey(m.kind)).setOrigin(.5,1).setInteractive({useHandCursor:true});
    const base=(m.boss?132:m.kind==='training_sentinel'?100:68)/Math.max(1,sprite.height);
    sprite.setScale(base);
    sprite.on('pointerdown',(pointer:Phaser.Input.Pointer)=>{if(pointer.leftButtonDown())this.options.combatAction?.({kind:'attack',target:m.id});});
    const shadow=this.add.ellipse(m.x,m.y,46,15,0x0a1218,.45);
    const ring=this.add.ellipse(m.x,m.y,55,23,0xe7bb68,.12).setStrokeStyle(2,0xffd980,.95).setVisible(false);
    const track=this.add.rectangle(m.x,m.y-76,50,5,0x211b1b);
    const hp=this.add.rectangle(m.x-25,m.y-76,50,4,0xc74d42).setOrigin(0,.5);
    const label=this.add.text(m.x,m.y-88,'',{fontSize:'11px',color:'#ffdbba',stroke:'#201717',strokeThickness:3}).setOrigin(.5,1);
    v={sprite,hp,track,label,ring,shadow,base,gait:0,motionBlend:0,state:m.state,stateAt:time,hitAt:-1000,lastHp:m.hp,pose:{sx:1,sy:1,angle:0,alpha:1}};this.foes.set(m.id,v);
   }
   if(v.state!==m.state){v.state=m.state;v.stateAt=time;if(m.hp>0)v.sprite.setInteractive({useHandCursor:true});else v.sprite.disableInteractive();}
   if(m.hp<v.lastHp)v.hitAt=time;
   v.lastHp=m.hp;
   const x=smoothMotion(v.sprite.x,m.x,delta,75),y=smoothMotion(v.sprite.y,m.y,delta,75);
   const travel=Math.hypot(x-v.sprite.x,y-v.sprite.y);
   v.gait=(v.gait+travel)%(this.options.interactiveEnabled?192:14);
   v.motionBlend=smoothMotion(v.motionBlend,m.state==='chase'?Math.min(1,travel*1000/Math.max(1,delta)/85):0,delta,100);
   if(Math.abs(m.x-v.sprite.x)>1)v.sprite.setFlipX(m.x<v.sprite.x);
   const targetPose=this.options.interactiveEnabled?advancedMobPose(m.kind,m.state,v.gait,v.motionBlend,time-v.stateAt,time-v.hitAt,this.options.settings.reduced,!!m.boss):mobPose(m.kind,m.state,v.gait,time-v.stateAt,time-v.hitAt,this.options.settings.reduced);
   const pose=this.options.interactiveEnabled?blendBodyPose(v.pose,targetPose,delta,this.options.settings.reduced):targetPose;
   v.pose=pose;
   if(v.sprite.depth!==y)v.sprite.setDepth(y);
   v.sprite.setPosition(x,y).setScale(v.base*pose.sx,v.base*pose.sy).setRotation(pose.angle).setAlpha(pose.alpha).setVisible(m.hp>0||time-v.stateAt<440);
   const tint=time-v.hitAt<130?0xff9c86:m.state==='windup'?0xffc58b:0xffffff;
   if(v.sprite.tintTopLeft!==tint)v.sprite.setTint(tint);
   v.shadow.setPosition(x,y+2).setDepth(y-2).setAlpha(.45*pose.alpha).setVisible(m.hp>0);
   v.ring.setPosition(x,y).setDepth(y-1).setVisible(m.hp>0&&selected===m.id);
   if(m.hazard){if(!v.hazard)v.hazard=this.add.ellipse(m.hazard.x,m.hazard.y,m.hazard.radius*2,m.hazard.radius*2,0xf0523e,.18).setStrokeStyle(2,0xff9d76,.95).setDepth(-1);v.hazard.setPosition(m.hazard.x,m.hazard.y).setDisplaySize(m.hazard.radius*2,m.hazard.radius*2).setVisible(true);}
   else if(v.hazard)v.hazard.setVisible(false);
   const top=y-v.sprite.displayHeight-7;
   v.track.setPosition(x,top).setDepth(y+1).setVisible(m.hp>0);
   v.hp.setPosition(x-25,top).setScale(m.hp/m.maxHp,1).setDepth(y+2).setVisible(m.hp>0);
   const name=m.boss?'Moss King · P'+m.phase:m.kind==='training_slime'?'Slime':m.kind==='training_wolf'?'Wolf':'Sentinel';
   const title=m.hazard?'! '+name+' · '+(m.hazard.remainingMs/1000).toFixed(1)+'s':m.state==='windup'?'! '+name:name;
   v.label.setPosition(x,top-4).setDepth(y+3).setVisible(m.hp>0);
   if(v.label.text!==title)v.label.setText(title);
  }
  const drops=c?.drops.filter(d=>withinCombatView(d,camera,85))??[],dropIds=new Set(drops.map(d=>d.id));
  for(const [id,v] of this.loot)if(!dropIds.has(id)){v.destroy();this.loot.delete(id);}
  for(const d of drops)if(!this.loot.has(d.id)){
   const v=this.add.text(d.x,d.y-12,'◆ Ore',{fontSize:'14px',color:'#ffd788',stroke:'#282019',strokeThickness:4}).setOrigin(.5,1).setDepth(d.y+1).setInteractive({useHandCursor:true});
   v.on('pointerdown',(p:Phaser.Input.Pointer)=>{if(p.leftButtonDown())this.options.combatAction?.({kind:'pickup',target:d.id});});this.loot.set(d.id,v);
  }
  if(!c){for(const e of this.combatEffects)e.view.destroy();this.combatEffects=[];this.strikes.clear();for(const e of this.impacts)e.view.destroy();this.impacts=[];for(const e of this.trails)e.view.destroy();this.trails=[];return;}
  if(c.epoch!==this.combatEpoch){this.combatEpoch=c.epoch;this.lastCombatEvent=0;this.strikes.clear();}
  for(const [id,strike] of this.strikes)if(time-strike.at>=430)this.strikes.delete(id);
  for(const e of c.events){
   if(e.id<=this.lastCombatEvent)continue;this.lastCombatEvent=e.id;
   if(e.kind==='attack'||e.kind==='skill'){
    this.strikes.set(e.actor,{at:time,skill:e.kind==='skill',target:{x:e.x,y:e.y},weapon:e.weapon});
    const ranged=e.weapon==='bow'||e.weapon==='crossbow'||e.weapon==='staff';
    const origin=e.actor===c.selfId?this.position:this.peers.get(e.actor)?.position;
    if(origin&&ranged&&!this.options.settings.reduced&&withinCombatView(e,camera,60)){
     if(this.trails.length>=12)this.trails.shift()?.view.destroy();
     const from={x:origin.x,y:origin.y-43},to={x:e.x,y:e.y-27};
     const color=e.weapon==='staff'?0x9bd9ff:0xffe4a6;
     const trail=this.add.ellipse(from.x,from.y,e.kind==='skill'?35:23,4,color,.9).setRotation(Math.atan2(to.y-from.y,to.x-from.x)).setDepth(Math.max(origin.y,e.y)+6);
     this.trails.push({view:trail,from,to,start:time,until:time+150});
    }
   }
   if(!['attack','skill','hit','kill','pickup'].includes(e.kind)||!withinCombatView(e,camera,60))continue;
   if(this.combatEffects.length>=24)this.combatEffects.shift()?.view.destroy();
   const view=this.add.text(e.x+(e.id%2?32:-32),e.y-48-(e.id%3)*12,e.kind==='pickup'?'+ Ore':e.kind==='kill'?'✦':String(e.amount),{fontSize:e.kind==='skill'?'23px':'16px',fontStyle:'bold',color:e.kind==='hit'?'#ff7979':'#ffd788',stroke:'#1a1411',strokeThickness:4}).setOrigin(.5).setDepth(e.y+5);
   this.combatEffects.push({view,until:time+650});
   if(e.kind==='skill'&&!this.options.settings.reduced){if(this.impacts.length>=12)this.impacts.shift()?.view.destroy();const color=e.weapon==='staff'||e.weapon==='spellblade'?0x90c9ff:e.weapon==='bow'||e.weapon==='crossbow'?0xb6f0a5:0xffd298;const ring=this.add.ellipse(e.x,e.y,34,18,color,.15).setStrokeStyle(2,color,.9).setDepth(e.y+1);this.impacts.push({view:ring,start:time,until:time+350});}
  }
  this.combatEffects=this.combatEffects.filter(e=>{if(time>=e.until){e.view.destroy();return false;}e.view.y-=delta*.045;e.view.alpha=Math.min(1,(e.until-time)/200);return true;});
  this.impacts=this.impacts.filter(e=>{if(time>=e.until){e.view.destroy();return false;}const t=(time-e.start)/350;e.view.setScale(1+2*t).setAlpha(1-t);return true;});
  this.trails=this.trails.filter(e=>{if(time>=e.until){e.view.destroy();return false;}const t=(time-e.start)/(e.until-e.start);e.view.setPosition(e.from.x+(e.to.x-e.from.x)*t,e.from.y+(e.to.y-e.from.y)*t).setAlpha(1-t*.65);return true;});
  this.hero.setWeapon(c.weapon);this.hero.body.setAlpha(c.hp===0?.45:1);
 }
 private applyStrike(id:string,hero:ReturnType<typeof createHero>,kind:HeroClass,p:Point,time:number){
  const strike=this.strikes.get(id);if(!strike)return;
  const dx=strike.target.x-p.x,dy=strike.target.y-p.y;
  hero.body.scaleX=stableFacing(hero.body.scaleX,dx,dy);
  const weapon=strike.weapon??classWeapon[kind];hero.setWeapon(weapon);
  hero.rig?.attack(weapon,time-strike.at,strike.skill,false,dy/(Math.hypot(dx,dy)||1),this.options.settings.reduced);
  hero.setStrike(time-strike.at,strike.skill,dy/(Math.hypot(dx,dy)||1),this.options.settings.reduced,this.options.interactiveEnabled);
 }
 private updatePeers(players:WorldPlayer[],delta:number,time:number){
  const camera=this.cameras.main;
  // Only instantiate rigs near the visible view. The server already filters by interest radius.
  const visible=players.filter(p=>p.x>=camera.scrollX-100&&p.x<=camera.scrollX+VIEW.width+100&&p.y>=camera.scrollY-100&&p.y<=camera.scrollY+VIEW.height+100);
  const ids=new Set(visible.map(p=>p.id));
  for(const [id,view] of this.peers)if(!ids.has(id)){view.hero.root.destroy(true);view.label.destroy();this.peers.delete(id);}
  for(const p of visible){
   let v=this.peers.get(p.id);
   if(!v){
    const hero=createHero(this,p.kind);
    const label=this.add.text(p.x,p.y-114,p.name,{fontSize:'12px',color:'#d8f1ff',stroke:'#10212a',strokeThickness:3}).setOrigin(.5,1);
    v={hero,label,position:{x:p.x,y:p.y},gait:0,blend:0,runWeight:0,striking:false,heading:{x:0,y:1}};this.peers.set(p.id,v);
   }
   const dx=p.x-v.position.x,dy=p.y-v.position.y,travel=Math.hypot(dx,dy);
   const actualSpeed=delta>0?travel*1000/delta:0;
   v.hero.root.setPosition(p.x,p.y);
   const depth=this.options.interactiveEnabled&&Math.hypot(p.x-this.position.x,p.y-this.position.y)<30?Math.min(p.y,this.position.y-.01):p.y;
   if(v.hero.root.depth!==depth)v.hero.root.setDepth(depth);
   v.label.setPosition(p.x,p.y-114-(this.options.combatEnabled&&!this.options.interactiveEnabled?peerLabelLane(this.position,p,visible):0)).setDepth(p.y+2).setVisible(true);
   const distance=Math.hypot(p.x-this.position.x,p.y-this.position.y);
   v.hero.root.setAlpha(this.options.interactiveEnabled?overlapOpacity(distance,this.options.settings.reduced):this.options.combatEnabled&&distance<30?.72:1);
   const correction=travel>=(this.options.interactiveEnabled?45:60);
   const moving=travel>.01&&!correction;
   if(correction){v.hero.rig?.resetContacts();if(this.options.interactiveEnabled)v.blend=0;}
   const strikeAim=this.strikes.get(p.id)?.target;
   if(!this.options.interactiveEnabled&&moving)v.hero.body.scaleX=stableFacing(v.hero.body.scaleX,dx/travel,dy/travel);
   v.gait=(v.gait+(moving?travel:0))%GAIT_LENGTH;
   v.blend=smoothMotion(v.blend,moving?Math.min(1,actualSpeed/WORLD.speed):0,delta,65);
   const oldHeading=moving?{x:dx/travel,y:dy/travel}:Math.hypot(p.vx,p.vy)>1?{x:p.vx/Math.hypot(p.vx,p.vy),y:p.vy/Math.hypot(p.vx,p.vy)}:{x:0,y:1};
   const targetHeading=strikeAim?{x:strikeAim.x-p.x,y:strikeAim.y-p.y}:moving?{x:dx,y:dy}:Math.hypot(p.vx,p.vy)>1?{x:p.vx,y:p.vy}:v.heading;
   if(this.options.interactiveEnabled){v.heading=turnHeading(v.heading,targetHeading,delta,!!strikeAim||correction||this.options.settings.reduced);v.hero.body.scaleX=stableFacing(v.hero.body.scaleX,v.heading.x,v.heading.y);}
   const heading=this.options.interactiveEnabled?v.heading:oldHeading;
   const rawEffort=Phaser.Math.Clamp((actualSpeed-WORLD.speed)/(WORLD.runSpeed-WORLD.speed),0,1);
   const effort=this.options.interactiveEnabled?(v.runWeight=sprintWeight(v.runWeight,correction?0:rawEffort,delta,correction||this.options.settings.reduced)):rawEffort;
   const striking=this.strikes.has(p.id),refresh=moving||v.blend>.005||correction||striking||v.striking;
   if(refresh)v.hero.rig?.walk(v.gait,this.options.settings.reduced?0:v.blend,effort,heading.x*v.hero.body.scaleX,heading.y,1,{root:p,dt:delta,enabled:!this.options.settings.reduced});
   if(refresh)v.hero.setStride(walkPose(p.kind,v.gait,v.blend,time,this.options.settings.reduced).stride);
   this.applyStrike(p.id,v.hero,p.kind,p,time);v.striking=striking;
   v.position={x:p.x,y:p.y};
  }
 }
 private arrangeLabels(time:number){
  const selected=this.options.selectedTarget?.();
  if(time-this.labelLayoutAt>=160){
   this.labelLayoutAt=time;
   const anchors:LabelAnchor[]=[];
   for(const [id,v] of this.foes)if(v.lastHp>0)anchors.push({id:'m:'+id,x:v.track.x,y:v.track.y+4,width:Math.max(54,v.label.width),height:23,priority:id===selected?3:2});
   for(const [id,v] of this.peers)anchors.push({id:'p:'+id,x:v.label.x,y:v.label.y,width:Math.min(180,v.label.width),height:18,priority:1});
   this.labelOffsets=layoutCombatLabels(anchors,this.cameraPosition);
  }
  for(const [id,v] of this.foes)if(v.lastHp>0){const lane=this.labelOffsets.get('m:'+id);const show=lane!==null||id===selected;const dy=lane??0;v.track.y+=dy;v.hp.y+=dy;v.label.y+=dy;v.track.setVisible(show);v.hp.setVisible(show);v.label.setVisible(show);}
  for(const [id,v] of this.peers){const lane=this.labelOffsets.get('p:'+id);v.label.y+=lane??0;v.label.setVisible(lane!==null);}
 }
 update(time:number,rawDelta:number){
  const profile=this.workProfile;profile?.begin(performance.now(),!document.hidden);
  const delta=boundedFrameDelta(rawDelta,100);
  const input=this.options.input(),reset=this.options.motionReset?.()??0;
  const running=this.options.running?.()===true;
  const resetChanged=reset!==this.resetVersion;
  if(resetChanged){
   this.resetVersion=reset;
   this.velocity={x:0,y:0};
  }
  const shared=this.options.sharedWorld?.();
  const nextState=this.options.sharedWorld?{position:shared?.self??this.position,velocity:{x:0,y:0}}:this.options.settings.reduced
   ?{position:input.size?move(this.position,input,delta,running):this.position,velocity:{x:0,y:0}}
   :stepWalk({position:this.position,velocity:this.velocity},input,delta,running);
  this.velocity=nextState.velocity;
  const next=nextState.position;
  const dx=next.x-this.position.x,dy=next.y-this.position.y,moving=Math.abs(dx)+Math.abs(dy)>.001;
  this.position=next;if(moving)this.hero.root.setPosition(next.x,next.y).setDepth(next.y);
  const focus=shared?.combat?.mobs.find(m=>m.hp>0&&m.id===this.options.selectedTarget?.());
  const target=this.options.combatEnabled?combatCamera(next,focus):cameraFor(next),camera=this.cameraPosition;
  if(this.options.interactiveEnabled){Object.assign(camera,combatCameraStep(camera,target,delta,this.options.settings.reduced));}
  else if(this.options.settings.reduced){
   camera.x=target.x;camera.y=target.y;
  }else{
   camera.x=Math.abs(target.x-camera.x)<.025?target.x:smoothMotion(camera.x,target.x,delta,45);
   camera.y=Math.abs(target.y-camera.y)<.025?target.y:smoothMotion(camera.y,target.y,delta,45);
  }
  this.cameras.main.setScroll(camera.x,camera.y);
  profile?.mark('worldCamera',performance.now());
  if(this.options.combatEnabled)this.updateCombat(shared?.combat,delta,time);
  profile?.mark('combat',performance.now());
  if(this.options.sharedWorld)this.updatePeers(shared?.peers??[],delta,time);
  profile?.mark('peers',performance.now());
  if(this.options.interactiveEnabled){if(this.hero.root.depth!==this.position.y)this.hero.root.setDepth(this.position.y);this.arrangeLabels(time);}
  profile?.mark('labels',performance.now());
  this.lantern?.setPosition(next.x,next.y+1);
  const visible=this.options.decorationsVisible?.()!==false;
  // Avoid software/GPU rendering of the offscreen Sanctuary. Keep simulation and mobile input alive.
  const cameraVisible=cameraNeeded(this.firstRenderPending,visible,input.size>0||moving);
  if(this.cameras.main.visible!==cameraVisible)this.cameras.main.setVisible(cameraVisible);
  const visibilityChanged=visible!==this.wasVisible;
  this.wasVisible=visible;
  // Local movement remains responsive even if mobile controls are outside the canvas.
  if(visible||moving||visibilityChanged||this.reportedMoving){
   const frame=delta,rawTravel=Math.hypot(dx,dy);
   // A reconnect, portal or large authority correction is not a physical stride.
   const discontinuity=!!this.options.interactiveEnabled&&(resetChanged||rawTravel>45);
   const travel=discontinuity?0:rawTravel;
   if(discontinuity){this.hero.rig?.resetContacts();this.walkBlend=0;}
   if(moving&&travel>0){
    this.heading.x=smoothMotion(this.heading.x,dx/travel,frame,40);
    this.heading.y=smoothMotion(this.heading.y,dy/travel,frame,40);
    if(!this.paintedDirectional)this.hero.body.scaleX=stableFacing(this.hero.body.scaleX,this.heading.x,this.heading.y);
   }
   const speed=frame>0?travel*1000/frame:0;
   const strength=Math.min(1,speed/WORLD.speed);
   const rawEffort=Phaser.Math.Clamp((speed-WORLD.speed)/(WORLD.runSpeed-WORLD.speed),0,1);
   const effort=this.options.interactiveEnabled?(this.runWeight=sprintWeight(this.runWeight,rawEffort,frame,discontinuity||this.options.settings.reduced)):rawEffort;
   this.walkBlend=smoothMotion(this.walkBlend,strength,frame,55);
   const previous=this.gait;
   this.gait=(this.gait+travel)%GAIT_LENGTH;
   const intent=this.options.facing?.(discontinuity?0:dx,discontinuity?0:dy);
   if(this.paintedDirectional&&intent){
    const strikeAim=shared?.combat?this.strikes.get(shared.combat.selfId)?.target:undefined;
    if(this.options.interactiveEnabled){
     const targetHeading=strikeAim?{x:strikeAim.x-next.x,y:strikeAim.y-next.y}:intent;
     this.paintedHeading=turnHeading(this.paintedHeading,targetHeading,frame,!!strikeAim||discontinuity||this.options.settings.reduced);
    }else{
     const magnitude=Math.hypot(intent.x,intent.y)||1;
     this.paintedHeading.x=smoothMotion(this.paintedHeading.x,intent.x/magnitude,frame,85);
     this.paintedHeading.y=smoothMotion(this.paintedHeading.y,intent.y/magnitude,frame,85);
    }
    this.hero.body.scaleX=stableFacing(this.hero.body.scaleX,this.paintedHeading.x,this.paintedHeading.y);
   }
   const striking=!!shared?.combat&&this.strikes.has(shared.combat.selfId);
   const preview=this.options.directionalPreview===true;
   const allowed=!preview||atlasLocomotionAllowed(!!shared?.combat,shared?.combat?.hp??0,shared?.combat?.weapon,classWeapon[this.options.kind],striking,discontinuity);
   const atlasIntent=preview?this.paintedHeading:intent;
   const atlasShown=this.directional?.update({dx,dy,travel,running:effort>.45,scale:1,reduced:this.options.settings.reduced,reset:preview?discontinuity:resetChanged,dt:frame,intent:atlasIntent,committedIntent:!!atlasIntent,allowed})??false;
   // Solve the painted rig throughout motion, attack and a full idle-settle window,
   // but stop re-solving identical planted contacts indefinitely at rest.
   if(!this.localPoseInitialized||moving||input.size>0||striking||resetChanged||visibilityChanged){this.localPoseUntil=time+500;this.localPoseInitialized=true;}
   const refreshPose=preview||!this.options.interactiveEnabled||!this.hero.rig||time<=this.localPoseUntil||this.walkBlend>.005;
   if(!atlasShown&&refreshPose){
    const pose=walkPose(this.options.kind,this.gait,this.walkBlend,time,this.options.settings.reduced);
    this.hero.rig?.walk(this.gait,this.options.settings.reduced?0:this.walkBlend,effort,(this.paintedDirectional?this.paintedHeading.x:this.heading.x)*this.hero.body.scaleX,this.paintedDirectional?this.paintedHeading.y:this.heading.y,1,{root:next,dt:frame,enabled:!this.options.settings.reduced});
    this.hero.setStride(pose.stride*(1+effort*.16));
    this.hero.body.y=this.hero.rig ? 0 : pose.bob*(1+effort*.22);
    const lean=this.hero.rig||this.options.settings.reduced||!moving||travel===0?0:.037*dx/travel*this.walkBlend*(1+effort*.55);
    this.hero.body.rotation=smoothMotion(this.hero.body.rotation,lean,frame,40);
   }
   if(shared?.combat)this.applyStrike(shared.combat.selfId,this.hero,this.options.kind,next,time);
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
  profile?.mark('localPose',performance.now());
  const checkpoint=this.options.trialCheckpoint?.(next,moving);
  this.beacon(checkpoint,camera,time,visible);
  const previousAtmosphere=this.appliedAtmosphere;
  const budget=this.decorationBudget.sample(time,visible&&!this.options.settings.reduced&&this.options.settings.quality==='high',this.options.settings.fps);
  this.paintAtmosphere(time,delta,visible,budget);
  this.updateEnvironment(time,visible,budget);
  profile?.mark('environment',performance.now());
  const measuredFps=this.fpsSample.sample(time,visible);
  if(previousAtmosphere!==this.appliedAtmosphere||visibilityChanged||moving!==this.reportedMoving||((visible||moving)&&time-this.lastReport>=160)){
   this.reportedMoving=moving;
   this.lastReport=time;const camera=this.cameras.main;
   this.options.onFrame({...(this.options.combatEnabled?{combatTargets:[...this.foes].filter(([,v])=>v.lastHp>0).map(([id,v])=>({id,x:v.sprite.x-camera.scrollX,y:v.sprite.y-v.sprite.displayHeight*.5-camera.scrollY})),combatStrikes:this.strikes.size,combatSkillEffects:this.impacts.length,bossHazards:[...this.foes.values()].filter(v=>v.hazard?.visible&&v.lastHp>0).length}:{}),peersRendered:this.peers.size,x:Math.round(next.x*10)/10,y:Math.round(next.y*10)/10,cameraX:Math.round(camera.scrollX),cameraY:Math.round(camera.scrollY),fps:measuredFps,moving,particles:this.motes.length,renderer:this.game.renderer.type===Phaser.WEBGL?'webgl':'canvas',rain:this.rain,lighting:this.appliedAtmosphere.light,weather:this.appliedAtmosphere.weather});
  }
  profile?.mark('report',performance.now());
 }
}
export function mountGenesis(parent:HTMLDivElement,options:WorldOptions){
 return new PacedGame({type:options.settings.quality==='low'?Phaser.CANVAS:Phaser.AUTO,parent,width:VIEW.width,height:VIEW.height,backgroundColor:'#102631',audio:{noAudio:true},render:{antialias:true,roundPixels:false},scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},scene:[new GenesisScene(options)]},options.settings.fps);
}
