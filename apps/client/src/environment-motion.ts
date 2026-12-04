// Decorative transforms only: never change world collision or gameplay state.
const finite=(n:number)=>Number.isFinite(n)?n:0;
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,finite(n)));
export const MOTE_COUNT=36;
export const ENVIRONMENT_INTERVAL=50;
export function inView(x:number,y:number,scrollX:number,scrollY:number,width:number,height:number,margin=80){
 return x>=scrollX-margin&&x<=scrollX+width+margin&&y>=scrollY-margin&&y<=scrollY+height+margin;
}
export function treeSway(index:number,time:number,wind:number){
 const phase=finite(time)*.0014+index*1.87;
 const amplitude=.009+clamp(wind,0,56)*.00028;
 return Math.sin(phase)*amplitude;
}
export function motePose(index:number,time:number,scrollX:number,scrollY:number,wind:number){
 const near=index>=24,t=finite(time),factor=near?-.10:.16;
 const phase=t*.001+index*1.71;
 return {x:100+(index*137)%1400+finite(scrollX)*factor+Math.sin(phase*.72)*(5+clamp(wind,0,56)*.12),
  y:80+(index*173)%940+finite(scrollY)*factor+Math.cos(phase)*9,
  alpha:(near?.48:.30)+Math.sin(phase*1.35)*(near?.19:.13),near};
}
export function reflectionPulse(base:number,index:number,time:number){
 return clamp(base,0,.68)*(.92+.08*Math.sin(finite(time)*.0018+index*2.1));
}
