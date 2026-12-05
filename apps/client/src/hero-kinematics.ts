type Point = {x:number;y:number};
export type Joint = readonly [number, number];

export const GAIT_LENGTH = 138;

/** Part of the cycle is spent supporting weight. Only the advancing foot lifts. */
export function footCycle(distance:number, offset:number, blend:number, running:number) {
 const phase=((distance/GAIT_LENGTH+offset)%1+1)%1;
 const support=.58-running*.08;
 const stride=18+running*7;
 if(phase<support) return {advance:blend*stride*(1-2*phase/support),lift:0};
 const swing=(phase-support)/(1-support);
 const eased=swing*swing*(3-2*swing);
 return {advance:blend*stride*(2*eased-1),lift:blend*(4+running*3)*Math.sin(Math.PI*swing)};
}

/** Solve a bent joint in the sprite plane. Its neutral bend selects the anatomical side. */
export function solveLimb(start:Joint, joint:Joint, end:Joint, target:Point) {
 const upper=Math.hypot(joint[0]-start[0],joint[1]-start[1]);
 const lower=Math.hypot(end[0]-joint[0],end[1]-joint[1]);
 const dx=target.x-start[0],dy=target.y-start[1];
 const angle=Math.hypot(dx,dy)>.001?Math.atan2(dy,dx):Math.atan2(end[1]-start[1],end[0]-start[0]);
 const distance=Math.max(Math.abs(upper-lower)+.001,Math.min(upper+lower,Math.hypot(dx,dy)));
 const cross=(end[0]-start[0])*(joint[1]-start[1])-(end[1]-start[1])*(joint[0]-start[0]);
 const side=cross<0?-1:1;
 const cosine=(distance*distance+upper*upper-lower*lower)/(2*distance*upper);
 const bend=angle+side*Math.acos(Math.max(-1,Math.min(1,cosine)));
 const x=start[0]+Math.cos(bend)*upper,y=start[1]+Math.sin(bend)*upper;
 const tipX=start[0]+Math.cos(angle)*distance,tipY=start[1]+Math.sin(angle)*distance;
 return {
  x,y,tipX,tipY,
  upperAngle:bend-Math.atan2(joint[1]-start[1],joint[0]-start[0]),
  lowerAngle:Math.atan2(tipY-y,tipX-x)-Math.atan2(end[1]-joint[1],end[0]-joint[0]),
 };
}

export function strikeMotion(age:number,skill:boolean,ranged:boolean,heavy:boolean) {
 if(!Number.isFinite(age)||age<0||age>=430) return {draw:0,drive:0};
 const prep=ranged?88:heavy?70:48;
 const release=ranged?120:heavy?172:137;
 const smooth=(t:number)=>t*t*(3-2*t);
 const power=skill?1.18:1;
 if(age<prep) return {draw:power*smooth(age/prep),drive:0};
 if(age<release) {
  const t=smooth((age-prep)/(release-prep));
  return {draw:power*(1-t),drive:power*t};
 }
 return {draw:0,drive:power*(1-smooth((age-release)/(430-release)))};
}

export function attackHands(weapon:string,age:number,skill:boolean,guard:boolean,vertical=0) {
 const ranged=weapon==='bow'||weapon==='crossbow';
 const heavy=weapon==='staff'||weapon==='greatsword';
 const {draw,drive}=strikeMotion(age,skill,ranged,heavy);
 const brace=guard?1:0;
 const lift=(ranged?12:7)*drive+draw*12+brace*8;
 return [
  {x:(ranged?-9:heavy?10:-5)*drive-4*draw+brace*7,y:-lift*.69},
  {x:(ranged?9:15)*drive-9*draw+brace*4,y:-lift+vertical*drive*4},
 ] as const;
}
