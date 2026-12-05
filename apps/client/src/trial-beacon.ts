import Phaser from 'phaser';
import {VIEW,type GraphicsSettings,type Point} from '../../../packages/game-core/src/exploration.ts';
import {CHECKPOINT_RADIUS} from '../../../packages/game-core/src/exploration-trials.ts';
import {sceneLight} from './cinematic-light.ts';

const gold=0xffdf95, ivory=0xfff1c4, ink=0x15242c;

function paintRune(rune:Phaser.GameObjects.Graphics){
 rune.lineStyle(3,ink,.9).strokeEllipse(0,0,56,31);
 rune.fillStyle(ink,.63).fillEllipse(0,0,54,29);
 rune.lineStyle(2,gold,.95).strokeEllipse(0,0,50,27);
 rune.fillStyle(gold,.11).fillEllipse(0,0,38,19);
 rune.lineStyle(1,gold,.65).strokeEllipse(0,0,36,18);
 for(const [x,y] of [[-24,0],[24,0],[0,-12],[0,12]]){
  rune.fillStyle(ivory,1).fillPoints([{x,y:y-2},{x:x+3,y},{x,y:y+2},{x:x-3,y}],true);
 }
 rune.fillStyle(ivory,1).fillPoints([{x:0,y:-40},{x:7,y:-31},{x:0,y:-21},{x:-7,y:-31}],true);
 rune.lineStyle(2,ink,1).strokePoints([{x:0,y:-40},{x:7,y:-31},{x:0,y:-21},{x:-7,y:-31}],true);
 rune.lineStyle(1,gold,.85).lineBetween(0,-19,0,-4);
}

export function createTrialBeacon(scene:Phaser.Scene,settings:GraphicsSettings){
 const rune=scene.add.graphics().setDepth(-76).setVisible(false);
 paintRune(rune);
 const high=settings.quality==='high';
 const animated=high&&!settings.reduced;
 const glow=high?sceneLight(scene,'warm')?.setDisplaySize(146,88).setDepth(-77).setVisible(false):undefined;
 const ripple=animated?scene.add.ellipse(0,0,52,28).setStrokeStyle(2,gold,1).setDepth(-75).setVisible(false):undefined;
 const cue=scene.add.graphics().setDepth(4001).setScrollFactor(0).setVisible(false);
 cue.fillStyle(ink,.94).fillCircle(0,0,15);
 cue.lineStyle(2,gold,1).strokeCircle(0,0,15);
 cue.fillStyle(ivory,1).fillPoints([{x:8,y:0},{x:-5,y:-6},{x:-3,y:0},{x:-5,y:6}],true);
 let previous:Point|undefined,arrivedAt=-Infinity;
 return (target:Point|undefined,camera:Point,time:number,visible:boolean)=>{
  if(target!==previous){
   if(previous&&ripple){
    ripple.setPosition(previous.x,previous.y).setScale(1).setVisible(true);
    arrivedAt=time;
   }
   if(target){
    rune.setPosition(target.x,target.y);
    glow?.setPosition(target.x,target.y);
   }
   previous=target;
  }
  const show=visible&&target!==undefined;
  rune.setVisible(show);
  glow?.setVisible(show).setAlpha(animated ? .72+.15*Math.sin(time*.004) : .76);
  if(ripple){
   const progress=(time-arrivedAt)/500;
   ripple.setVisible(visible&&progress<1);
   if(ripple.visible)ripple.setAlpha((1-progress)*.85).setScale(1+progress*1.2);
  }
  cue.setVisible(false);
  if(!target||!visible)return;
  const x=target.x-camera.x,y=target.y-camera.y;
  const safe=CHECKPOINT_RADIUS+8;
  if(x>=safe&&y>=safe+13&&x<=VIEW.width-safe&&y<=VIEW.height-safe)return;
  const dx=x-VIEW.width/2,dy=y-VIEW.height/2;
  const ratio=Math.min((VIEW.width/2-safe)/Math.abs(dx),(VIEW.height/2-safe)/Math.abs(dy),1);
  cue.setVisible(true).setPosition(VIEW.width/2+dx*ratio,VIEW.height/2+dy*ratio).setRotation(Math.atan2(dy,dx));
 };
}
