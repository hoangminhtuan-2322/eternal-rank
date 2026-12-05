// Local visual lighting: no changes to collision, time on server, or game state.
export type LightMode='day'|'night'|'cycle';
export type WeatherMode='clear'|'mist'|'rain';
export function lightingProfile(mode:LightMode,weather:WeatherMode,elapsed:number,reduced:boolean,low:boolean){
 const t=Number.isFinite(elapsed)?Math.max(0,elapsed):0;
 const night=mode==='night'?1:mode==='day'?0:reduced?.5:(1-Math.cos((t%240000)/240000*Math.PI*2))*.5;
 const haze=weather==='clear'?0:weather==='mist'?.04:.025;
 const clarity=weather==='clear'?1:weather==='mist'?.65:.8;
 return {
  night,
  coolAlpha:.035+night*.13+haze,
  warmAlpha:(1-night)*.075*clarity,
  glowAlpha:low?0:(.22+night*.38)*clarity,
  shadowX:low?0:5+night*7,
  shadowY:low?1:2+night*2,
  shadowScale:low?1:1+night*.22,
  shadowAlpha:low?.52:(.38+night*.12)*clarity,
 };
}
