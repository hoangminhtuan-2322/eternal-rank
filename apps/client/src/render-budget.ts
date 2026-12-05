import type {LightMode,WeatherMode} from './environment-light.ts';
// Cadence of decorative redraws only, independent of simulation and display FPS.
export function atmosphereInterval(light:LightMode,weather:WeatherMode,visible:boolean,reduced:boolean,low:boolean){
 if(!visible||reduced)return Infinity;
 if(!low&&weather==='rain')return 50;
 if(!low&&weather==='mist')return 100;
 return light==='cycle'?500:Infinity;
}
// Do not include hidden time or a long suspension in the displayed FPS sample.
export class VisibleFps{
 private start:number|undefined;
 private last:number|undefined;
 private frames=0;
 private value=0;
 sample(time:number,visible:boolean){
  if(!visible||!Number.isFinite(time)){this.start=undefined;this.last=undefined;this.frames=0;this.value=0;return 0;}
  if(this.start===undefined||this.last===undefined||time<this.last||time-this.last>2000){
   this.start=time;this.last=time;this.frames=0;this.value=0;return 0;
  }
  this.last=time;this.frames++;
  const elapsed=time-this.start;
  if(elapsed>=1000){this.value=Math.round(this.frames*1000/elapsed);this.start=time;this.frames=0;}
  return this.value;
 }
}

// Phaser's built-in limit discards the unused fraction of a refresh interval.
// Reuse that time so near-60 Hz displays don't alternate between 16 and 33 ms steps.
export class FramePacer{
 private last:number|undefined;
 private due=0;
 private readonly interval:number;
 constructor(limit:number){this.interval=limit>0?1000/limit:0;}
 sample(time:number,delta:number){
  if(!this.interval)return delta;
  if(this.last===undefined||time<this.last||time-this.last>100){
   this.last=time;
   this.due=time+this.interval;
   return delta;
  }
  const ahead=time+.75-this.due;
  if(ahead<0)return undefined;
  this.due+=(Math.floor(ahead/this.interval)+1)*this.interval;
  const elapsed=time-this.last;
  this.last=time;
  return elapsed;
 }
}
