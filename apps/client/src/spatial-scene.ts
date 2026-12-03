import Phaser from 'phaser';
import {bossById} from '../../../packages/content/src/bosses.ts';
import {ARENA,pillars,spatialWeapons,type SpatialState,type SpatialEvent} from '../../../packages/game-core/src/spatial-combat.ts';
import type {WeaponId} from '../../../packages/game-core/src/combat.ts';
import type {Point} from '../../../packages/game-core/src/exploration.ts';
import {createHero} from './world-art.ts';
const palette:Record<WeaponId,number>={sword:0xe9f2ff,greatsword:0xffb86c,dagger:0xf9efbb,spear:0x99efe0,bow:0xc1ef9e,crossbow:0xf1c692,staff:0x9edbff,spellblade:0xe2b3ff};
type Options={read:()=>SpatialState;move:(p:Point)=>void;ready:()=>void;reduced:boolean};
function terrain(scene:Phaser.Scene){
 const g=scene.make.graphics({x:0,y:0},false);g.fillStyle(0x244b49).fillRect(0,0,800,480);
 g.fillStyle(0x526f62).fillRoundedRect(28,28,744,424,35);g.fillStyle(0x849582).fillRoundedRect(48,46,704,388,28);
 g.fillStyle(0x687f70).fillRoundedRect(59,57,682,366,24);g.lineStyle(2,0xc1c6a0,.65).strokeRoundedRect(66,64,668,352,20);
 for(let i=0;i<12;i++){g.lineStyle(1,0x344c4a,.45).lineBetween(65+i*60,66,65+i*60,414);}
 for(let y=82;y<420;y+=40)g.lineBetween(65,y,735,y);
 g.lineStyle(2,0xe0d1a0,.55).strokeCircle(400,240,86).strokeCircle(400,240,70);
 g.lineStyle(1,0xc2d4ad,.65).lineBetween(330,240,470,240).lineBetween(400,170,400,310);
 for(const p of pillars){g.fillStyle(0x1d383c,.45).fillEllipse(p.x,p.y+8,66,25);g.fillStyle(0x3a504b).fillCircle(p.x,p.y,p.r);g.fillStyle(0x9daea0).fillRoundedRect(p.x-19,p.y-48,38,56,5);g.fillStyle(0xc6d2bd).fillRoundedRect(p.x-24,p.y-52,48,12,4);g.lineStyle(2,0x526d64).lineBetween(p.x+6,p.y-38,p.x+6,p.y+2);}
 g.generateTexture('spatial-floor',800,480);g.destroy();scene.add.image(0,0,'spatial-floor').setOrigin(0).setDepth(-10);
}
function foeArt(scene:Phaser.Scene,enemy:SpatialState['enemy']){
 const g=scene.add.graphics();g.fillStyle(0x132d32,.5).fillEllipse(0,3,52,15);
 if(enemy==='training_slime'){g.fillStyle(0x2d4e49).fillEllipse(0,-16,62,42);g.fillStyle(0x7dccad).fillEllipse(0,-19,55,37);g.fillStyle(0xd1f3d6,.6).fillEllipse(-10,-28,22,9);g.fillStyle(0x233c4b).fillEllipse(-10,-18,8,12).fillEllipse(10,-18,8,12);}
 else if(enemy==='training_wolf'){g.fillStyle(0x293b4a).fillEllipse(0,-23,64,34);g.fillStyle(0x9aaabd).fillEllipse(0,-24,57,28);g.fillTriangle(-31,-27,-25,-48,-11,-31).fillTriangle(12,-31,24,-49,30,-25);g.fillStyle(0xd6e0dd).fillEllipse(0,-20,34,16);g.fillStyle(0x30414a).fillCircle(-9,-27,4).fillCircle(9,-27,4);g.lineStyle(7,0x7c8e9c).lineBetween(-19,-17,-20,1).lineBetween(18,-17,19,1);}
 else{g.fillStyle(0x293e49).fillRoundedRect(-24,-66,48,59,6);g.fillStyle(0x8fa69b).fillRoundedRect(-20,-63,40,54,6);g.fillStyle(0xb6c6b4).fillRoundedRect(-15,-83,30,22,4);g.fillStyle(0x7df4df).fillRect(-9,-74,18,5);g.fillTriangle(-11,-42,0,-57,11,-42).fillTriangle(-11,-42,0,-27,11,-42);g.lineStyle(10,0x849d93).lineBetween(-25,-55,-34,-18).lineBetween(25,-55,34,-18);}
 return g;
}
function weaponArt(g:Phaser.GameObjects.Graphics,w:WeaponId){const c=palette[w];g.clear();g.lineStyle(w==='greatsword'?11:5,c,1);
 if(w==='bow'){g.beginPath().arc(7,0,22,-1.15,1.15,false).strokePath();g.lineStyle(1,0xf4ead3).lineBetween(16,-20,16,20);}
 else if(w==='crossbow'){g.lineBetween(-10,0,34,0).lineBetween(19,-14,28,0).lineBetween(28,0,19,14);}
 else if(w==='staff'){g.lineBetween(-12,0,35,0);g.fillStyle(c,.3).fillCircle(35,0,14);g.fillStyle(c).fillCircle(35,0,8);}
 else{const l=w==='spear'?53:w==='dagger'?20:w==='greatsword'?43:32;g.lineBetween(-6,0,l,0);g.lineStyle(4,0xe3c78a).lineBetween(4,-9,4,9);if(w==='spellblade'){g.lineStyle(2,c,.6).strokeCircle(l-7,0,11);}}
}
function bossArt(scene:Phaser.Scene,state:SpatialState){
 const b=bossById(state.dungeon?.id);if(!b)return foeArt(scene,state.enemy);
 const g=foeArt(scene,state.enemy);g.lineStyle(4,b.color,.9).strokeCircle(0,-34,35);g.fillStyle(b.color,.85).fillTriangle(-27,-60,-12,-78,0,-59).fillTriangle(0,-59,12,-78,27,-60);g.lineStyle(3,0xf5da92).strokeCircle(0,-34,40);return g;
}
class SpatialScene extends Phaser.Scene{
 private foeKey='';
 private hero!:ReturnType<typeof createHero>;private enemy!:Phaser.GameObjects.Graphics;private weapon!:Phaser.GameObjects.Graphics;private fx!:Phaser.GameObjects.Graphics;
 private shown=0;private effect:SpatialEvent|undefined;private effectAt=0;private numbers:Phaser.GameObjects.Text[]=[];private aim=0;private lastWeapon:WeaponId|undefined;
 constructor(private readonly opt:Options){super('SpatialTraining');}
 create(){const s=this.opt.read();terrain(this);this.hero=createHero(this,s.kind,false);this.hero.root.setPosition(s.player.x,s.player.y).setScale(.82).setDepth(10);this.foeKey=s.dungeon?.room===3?s.dungeon.id:s.enemy;this.enemy=(s.dungeon?.room===3?bossArt(this,s):foeArt(this,s.enemy)).setPosition(s.foe.x,s.foe.y).setDepth(11);this.weapon=this.add.graphics().setDepth(12);this.fx=this.add.graphics().setDepth(20);this.shown=Math.max(0,s.eventId-1);
 this.input.on('pointerdown',(p:Phaser.Input.Pointer)=>this.opt.move({x:Math.round(p.worldX),y:Math.round(p.worldY)}));this.game.events.once(Phaser.Core.Events.POST_RENDER,this.opt.ready);}
 update(time:number,dt:number){const s=this.opt.read(),p=this.hero.root;const key=s.dungeon?.room===3?s.dungeon.id:s.enemy;if(key!==this.foeKey){this.enemy.destroy();this.enemy=(s.dungeon?.room===3?bossArt(this,s):foeArt(this,s.enemy)).setPosition(s.foe.x,s.foe.y).setDepth(11);this.foeKey=key;}const e=this.enemy;const k=this.opt.reduced?1:Math.min(1,dt/100);
 const moving=Math.hypot(p.x-s.player.x,p.y-s.player.y)>1;
 p.setPosition(Phaser.Math.Linear(p.x,s.player.x,k),Phaser.Math.Linear(p.y,s.player.y,k));e.setPosition(Phaser.Math.Linear(e.x,s.foe.x,k),Phaser.Math.Linear(e.y,s.foe.y,k));
 this.hero.body.scaleX=s.foe.x>=s.player.x?1:-1;this.hero.left.rotation=moving&&!this.opt.reduced?Math.sin(time*.015)*.33:0;this.hero.right.rotation=-this.hero.left.rotation;this.hero.body.y=this.opt.reduced?0:moving?-Math.abs(Math.sin(time*.012))*3:Math.sin(time*.004);
 e.setAlpha(s.enemyHp?1:.3);const size=s.dungeon?.room===3?1.35+(s.dungeon.phase-1)*.12:1;e.setScale(size*(this.opt.reduced?1:1+Math.sin(time*.006)*.025),size);
 for(const event of s.events)if(event.id>this.shown){
  if(event.kind==='attack'||event.kind==='skill'){this.effect=event;this.effectAt=time;if(event.tx!==undefined&&event.ty!==undefined)this.aim=Math.atan2(event.ty-event.y,event.tx-event.x);}
  if(event.amount!==undefined){const n=this.add.text(event.x,event.y-56,'-'+event.amount,{fontFamily:'sans-serif',fontSize:'20px',color:event.kind==='enemy_hit'?'#ff9e9e':'#ffe7a3',stroke:'#182737',strokeThickness:3}).setOrigin(.5).setDepth(40);this.numbers.push(n);if(this.numbers.length>12)this.numbers.shift()?.destroy();this.tweens.add({targets:n,y:n.y-(this.opt.reduced?0:24),alpha:0,duration:700,onComplete:()=>{this.numbers=this.numbers.filter(x=>x!==n);n.destroy();}});}
  this.shown=event.id;
 }
 if(this.lastWeapon!==s.weapon){weaponArt(this.weapon,s.weapon);this.lastWeapon=s.weapon;}
 const age=time-this.effectAt,active=this.effect&&age<430,angle=active?this.aim:Math.atan2(e.y-p.y,e.x-p.x),swing=active&&!this.opt.reduced?Math.sin(age/430*Math.PI)*.65:0;
 this.weapon.setPosition(p.x+Math.cos(angle)*19,p.y-30+Math.sin(angle)*8).setRotation(angle+swing);
 this.fx.clear();
 const z=s.dungeon?.hazard;if(z&&s.outcome==='active'){const c=0xff5555;this.fx.fillStyle(c,.23);this.fx.lineStyle(3,c,.95);if(z.pattern==='circle'){this.fx.fillCircle(z.x,z.y,z.r).strokeCircle(z.x,z.y,z.r);}else if(z.pattern==='ring'){this.fx.lineStyle(z.r*.52,c,.32).strokeCircle(z.x,z.y,z.r*.74);this.fx.lineStyle(3,c,.95).strokeCircle(z.x,z.y,z.r).strokeCircle(z.x,z.y,z.r*.48);}else{this.fx.fillRect(z.x-z.r*1.7,z.y-z.r*.23,z.r*3.4,z.r*.46).fillRect(z.x-z.r*.23,z.y-z.r*1.7,z.r*.46,z.r*3.4);this.fx.strokeRect(z.x-z.r*1.7,z.y-z.r*.23,z.r*3.4,z.r*.46).strokeRect(z.x-z.r*.23,z.y-z.r*1.7,z.r*.46,z.r*3.4);}}
 if(s.guardUntil>s.now&&s.outcome==='active')this.fx.lineStyle(3,0xb5f1eb,.8).strokeCircle(p.x,p.y-27,36);
 this.fx.lineStyle(1,0xd7eac2,.6).strokeCircle(s.target.x,s.target.y,6);
 for(const shot of s.shots){const c=shot.owner==='enemy'?0xf6a879:palette[s.weapon];this.fx.lineStyle(shot.radius>9?5:3,c,.7).lineBetween(shot.x-shot.vx*.055,shot.y-shot.vy*.055-16,shot.x,shot.y-16);this.fx.fillStyle(c).fillCircle(shot.x,shot.y-16,Math.max(4,shot.radius*.6));}
 if(active&&this.effect){const v=this.effect,c=palette[s.weapon],a=this.opt.reduced ? .8 : 1-age/430;const x=v.x,y=v.y-25,range=spatialWeapons[s.weapon].range;this.fx.lineStyle(v.kind==='skill'?9:5,c,a);
 if(s.weapon==='sword'||s.weapon==='greatsword'||s.weapon==='dagger'){this.fx.beginPath().arc(x,y,s.weapon==='greatsword'?64:38,this.aim-1.1,this.aim+1.1,false).strokePath();if(s.weapon==='dagger')this.fx.beginPath().arc(x,y,28,this.aim-.9,this.aim+.9,false).strokePath();}
 else if(s.weapon==='spellblade'){this.fx.strokeCircle(x,y,43);this.fx.lineBetween(x,y,x+Math.cos(this.aim)*range*.65,y+Math.sin(this.aim)*range*.65);}
 else if(s.weapon==='staff'){this.fx.fillStyle(c,a*.45).fillCircle(x+Math.cos(this.aim)*30,y+Math.sin(this.aim)*30,20);}
 else{const len=s.weapon==='spear'?range:60;this.fx.lineBetween(x,y,x+Math.cos(this.aim)*len,y+Math.sin(this.aim)*len);}
 }
 }
}
export function mountSpatial(parent:HTMLDivElement,options:Options){return new Phaser.Game({type:Phaser.CANVAS,parent,width:ARENA.width,height:ARENA.height,backgroundColor:'#244b49',fps:{target:60,limit:30},scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},scene:[new SpatialScene(options)]});}
