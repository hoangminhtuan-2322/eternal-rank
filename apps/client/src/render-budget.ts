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
