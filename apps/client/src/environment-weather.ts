import type {WeatherMode} from './environment-light.ts';
const finiteTime=(value:number)=>Number.isFinite(value)?Math.max(0,value):0;
const wrap=(value:number,size:number)=>((value%size)+size)%size;
export const RAIN_COUNT=42;
export function weatherClock(previous:number,delta:number,visible:boolean,reduced:boolean){
 return finiteTime(previous)+(visible&&!reduced?Math.min(100,finiteTime(delta)):0);
}
export function weatherProfile(weather:WeatherMode,time:number,visible:boolean,reduced:boolean,low:boolean){
 const animated=visible&&!reduced&&!low&&weather!=='clear';
 const phase=finiteTime(time)%60000/60000*Math.PI*2;
 const intensity=weather==='clear'?0:animated?.72+.24*Math.sin(phase):.65;
 const wind=animated?38+18*Math.sin(phase*2+.4):0;
 return {animated,intensity,wind,rainCount:animated&&weather==='rain'?RAIN_COUNT:0,
  fogBands:weather==='clear'?0:low?2:4,reflectionBoost:weather==='rain'?1+intensity*.18:1};
}
export function rainFrame(time:number){
 const seconds=finiteTime(time)/1000,rate=Math.PI/15;
 // Shared wind integral, calculated once per atmosphere redraw.
 return {seconds,displacement:38*seconds+18/rate*(Math.cos(.4)-Math.cos(rate*seconds+.4))};
}
export function rainDrop(index:number,width:number,height:number,time:number,wind:number,intensity:number,frame=rainFrame(time)){
 const near=index>=24,{seconds,displacement}=frame;
 const speed=(near?230:135)+(index%5)*17;
 const length=(near?22:12)*(.65+intensity*.45);
 const x=wrap(index*137+31-displacement*(near?1.3:.7),Math.max(1,width));
 const y=wrap(index*83+17+seconds*speed,Math.max(1,height));
 return {x,y,dx:-length*wind/speed,dy:length,alpha:(near?.40:.20)*intensity,width:near?1.5:1};
}
export function fogBand(index:number,width:number,height:number,time:number,wind:number,animated:boolean){
 const drift=animated?Math.sin(finiteTime(time)*.00025+index*1.7)*(18+wind*.35):0;
 return {x:width/2+drift,y:height*(.12+index*.24),width:width*(1.35+index*.09),height:height*(.22+index*.025)};
}
