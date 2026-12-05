import Phaser from 'phaser';
import {FramePacer} from './render-budget.ts';

export class PacedGame extends Phaser.Game {
 private readonly pacer:FramePacer;

 constructor(config:Phaser.Types.Core.GameConfig,limit:number){
  super({...config,fps:{target:limit||60,smoothStep:false}});
  this.pacer=new FramePacer(limit);
 }

 override step(time:number,delta:number){
  const elapsed=this.pacer ? this.pacer.sample(time,delta) : delta;
  if(elapsed!==undefined)super.step(time,elapsed);
 }
}
