// Visual-only pose profiles. Never change combat range, cooldown or damage.
import {strikePose} from './visual-motion.ts';
import {GAIT_LENGTH} from './hero-kinematics.ts';
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,Number.isFinite(n)?n:0));
export const weaponMotion={
 sword:{reach:19,height:30,swing:.85,lean:1,heavy:false},
 greatsword:{reach:23,height:29,swing:1.05,lean:1.12,heavy:true},
 dagger:{reach:15,height:32,swing:.62,lean:.86,heavy:false},
 spear:{reach:26,height:31,swing:.22,lean:1.04,heavy:false},
 bow:{reach:22,height:39,swing:.12,lean:.64,heavy:false},
 crossbow:{reach:23,height:35,swing:.10,lean:.60,heavy:false},
 staff:{reach:20,height:33,swing:.70,lean:.90,heavy:true},
 spellblade:{reach:21,height:31,swing:.92,lean:1.06,heavy:false},
} as const;
export type MotionWeapon=keyof typeof weaponMotion;
export const classMotion={
 berserker:{stride:.88,bob:1.12,crest:0xe9b66b},
 ranger:{stride:1.12,bob:.86,crest:0x9cdebd},
 elementalist:{stride:.90,bob:.94,crest:0xc7b3f6},
} as const;
export type MotionClass=keyof typeof classMotion;
export function walkPose(kind:MotionClass,distance:number,blend:number,time:number,reduced:boolean){
 if(reduced)return {stride:0,bob:0};
 const phase=distance/GAIT_LENGTH*Math.PI*2;
 const swing=Math.sin(phase),step=1-Math.cos(phase*2);
 const profile=classMotion[kind];
 const weight=clamp(blend,0,1);
 return {
  stride:.38*swing*weight*profile.stride,
  bob:(Math.sin(time*.003)*.7*(1-weight)-step*1.3*weight)*profile.bob,
 };
}
export function characterPose(kind:MotionClass,weapon:MotionWeapon,age:number,skill:boolean,guard:boolean,hitAge:number,reduced:boolean){
 const w=weaponMotion[weapon];
 const base=strikePose(age,skill,reduced,w.heavy);
 const flinch=reduced?0:hitAge>=0&&hitAge<140?Math.sin(hitAge/140*Math.PI):0;
 const brace=guard&&!reduced?.75:0;
 const lean=clamp(base.lean*w.lean-brace*.20-flinch*.30,-.65,1.8);
 const lift=base.lift*classMotion[kind].bob;
 return {lean,lift,swing:base.swing*w.swing,reach:clamp(w.reach+lean*5-brace*4,9,35),height:w.height+lift*.5,flinch,brace};
}
export function crestPose(age:number,skill:boolean,guard:boolean,active:boolean,low:boolean,reduced:boolean){
 if(!active||low||reduced)return {alpha:0,scale:1};
 const t=skill&&Number.isFinite(age)&&age>=0&&age<460?age/460:-1;
 const pulse=t>=0?Math.sin(t*Math.PI):0;
 return {alpha:Math.min(.42,(guard?.16:0)+pulse*.32),scale:1+pulse*.18};
}
