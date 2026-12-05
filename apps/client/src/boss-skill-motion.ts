import {bossAura} from './visual-motion.ts';
// All values are visual only; the server owns movement, damage, phases and hazards.
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,Number.isFinite(n)?n:0));
export const bossVisual={
 moss_king:{marks:5,shape:'leaf',rate:.004,amplitude:.035,spin:.55,radius:.94},
 moonfang:{marks:4,shape:'fang',rate:.008,amplitude:.022,spin:-.8,radius:.96},
 obsidian_guardian:{marks:6,shape:'shard',rate:.003,amplitude:.012,spin:.35,radius:1.08},
 storm_wyrm:{marks:8,shape:'bolt',rate:.007,amplitude:.032,spin:1.1,radius:1.12},
 void_emperor:{marks:7,shape:'eye',rate:.005,amplitude:.020,spin:-.65,radius:1.14},
} as const;
export type VisualBoss=keyof typeof bossVisual;
export const skillVisual={
 sword:{ramp:7,spread:.37,roll:.28,travel:.32,echo:false},
 greatsword:{ramp:5,spread:.46,roll:.48,travel:.24,echo:false},
 dagger:{ramp:11,spread:.24,roll:.42,travel:.34,echo:true},
 spear:{ramp:9,spread:.18,roll:.06,travel:.53,echo:false},
 bow:{ramp:9,spread:.14,roll:.04,travel:.50,echo:false},
 crossbow:{ramp:13,spread:.12,roll:.02,travel:.54,echo:true},
 staff:{ramp:5,spread:.52,roll:.20,travel:.20,echo:false},
 spellblade:{ramp:6,spread:.42,roll:.72,travel:.12,echo:false},
} as const;
export type VisualWeapon=keyof typeof skillVisual;
export function skillFrame(weapon:VisualWeapon,age:number,charged:boolean,low:boolean,reduced:boolean){
 const p=skillVisual[weapon],visible=Number.isFinite(age)&&age>=0&&age<460;
 if(!visible)return {visible:false,alpha:0,expansion:1,roll:0,drift:1,echo:false,halo:false};
 const t=age/460,detail=!low&&!reduced;
 return {visible,alpha:reduced?.64:Math.min(1,t*p.ramp+.23)*(1-t)**.72,
  expansion:(reduced?1:.78+t*p.spread)*(charged?1.2:1),roll:reduced?0:(t-.5)*p.roll,
  drift:reduced?1:.88+t*p.travel,echo:detail&&p.echo&&t>.12,halo:detail&&charged};
}
export function bossFrame(id:VisualBoss,phase:number,hp:number,active:boolean,low:boolean,reduced:boolean,time:number,phaseAge:number,hitAge:number){
 const p=bossVisual[id],t=clamp(time,0,1e12),tier=clamp(phase,1,3),alive=active&&hp>0;
 const base=1.35+(tier-1)*.12;
 const transition=alive&&Number.isFinite(phaseAge)&&phaseAge>=0&&phaseAge<600?(1-phaseAge/600):0;
 const recoil=alive&&Number.isFinite(hitAge)&&hitAge>=0&&hitAge<140?Math.sin(hitAge/140*Math.PI):0;
 const animate=alive&&!reduced&&!low;
 const aura=bossAura(tier,hp,active,low,reduced,t);
 return {scaleX:base*(animate?1+Math.sin(t*p.rate)*p.amplitude+transition*.035:1),
  scaleY:base*(animate?1-recoil*.035:1),auraVisible:aura.visible,
  auraAlpha:aura.visible?clamp(aura.alpha+(animate?transition*.14:0),0,.38):0,
  auraScale:aura.scale*p.radius*(animate?1+transition*.16:1),
  auraRotation:!aura.visible||reduced?0:(t/12000*Math.PI*2*p.spin)%(Math.PI*2)};
}
