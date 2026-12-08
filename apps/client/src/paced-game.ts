import Phaser from 'phaser';
import {FramePacer} from './render-budget.ts';
import {FramePacingProfile} from './frame-pacing-profile.ts';

export class PacedGame extends Phaser.Game {
 private readonly pacer:FramePacer;
 private readonly pacingProfile?:FramePacingProfile;

 constructor(config:Phaser.Types.Core.GameConfig,limit:number){
  super({...config,fps:{target:limit||60,smoothStep:false}});
  this.pacer=new FramePacer(limit);
  if(['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&new URLSearchParams(location.search).get('ugw05-metrics')==='1')this.pacingProfile=new FramePacingProfile();
 }

 override step(time:number,delta:number){
  const probe=this.pacingProfile;
  const start=probe?performance.now():0;
  const elapsed=this.pacer ? this.pacer.sample(time,delta) : delta;
  if(elapsed!==undefined)super.step(time,elapsed);
  if(probe){const report=probe.sample(start,elapsed!==undefined,performance.now()-start,!document.hidden);if(report&&this.canvas)this.canvas.dataset.ugw05Pacing=JSON.stringify(report);}
 }
}
