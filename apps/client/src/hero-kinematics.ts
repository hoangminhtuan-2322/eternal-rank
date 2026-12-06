type Point = {x:number;y:number};
export type Joint = readonly [number, number];

export const GAIT_LENGTH = 92;

/** Drive the stance foot backward at ground speed and swing the free foot past it. */
export function footCycle(distance:number, offset:number, blend:number, running:number) {
 const phase=((distance/GAIT_LENGTH+offset)%1+1)%1;
 const support=.60-running*.06;
 const advance=GAIT_LENGTH*(support*.5-phase);
 if(phase<support) return {advance:blend*advance,lift:0};
 const swing=(phase-support)/(1-support);
 const curve=swing**3*(10+swing*(-15+6*swing));
 // Both velocity and lift are continuous at contact and toe-off.
 const arch=16*swing*swing*(1-swing)*(1-swing);
 return {advance:blend*(advance+GAIT_LENGTH*curve),lift:blend*(6+running*3)*arch};
}

type LegGeometry = {start:Joint;joint:Joint;end:Joint};

/** Project travel onto the painted sprite plane, and share reachable weight
 * transfer between both legs. The front-facing painting has no true depth axis. */
export function groundedGait(legs:readonly LegGeometry[],distance:number,blend:number,running:number,x:number,y:number,spriteScale:number,worldScale=1) {
 const weight=Math.max(0,Math.min(1,blend));
 const run=Math.max(0,Math.min(1,running));
 const scale=Math.max(.1,worldScale);
 const magnitude=Math.max(1,Math.hypot(x,y));
 x/=magnitude;y/=magnitude;
 const phase=distance/GAIT_LENGTH*2*Math.PI;
 // Match a small painted rig's anatomical stride rather than overextend it.
 const projection=Math.min(1,scale/.9);
 const feet=legs.map((leg,i)=>{
  const step=footCycle(distance,i*.5,weight,run);
  const dx=step.advance*x*projection/scale;
  const dy=step.advance*y*.30*projection/scale-step.lift;
  const neutralX=(leg.end[0]-leg.start[0])*spriteScale;
  const neutralY=(leg.end[1]-leg.start[1])*spriteScale;
  const reach=(Math.hypot(leg.joint[0]-leg.start[0],leg.joint[1]-leg.start[1])+Math.hypot(leg.end[0]-leg.joint[0],leg.end[1]-leg.joint[1]))*spriteScale;
  return {dx,dy,lift:step.lift,neutralX,neutralY,reach};
 });
 const hipX=weight*x*(1.1+run)+feet.reduce((sum,foot)=>sum+foot.dx,0)*.12;
 let hipY=weight*(2.8+run*1.2+.65*(1-Math.cos(phase*2)));
 // Lower the pelvis only as far as required to keep the stance leg reachable.
 for(const foot of feet){
  const lateral=foot.neutralX+foot.dx-hipX;
  const available=Math.sqrt(Math.max(0,foot.reach**2-lateral**2));
  hipY=Math.max(hipY,foot.neutralY+foot.dy-available);
 }
 hipY=Math.min(hipY,weight*12);
 const targets=feet.map(foot=>{
  const dx=foot.neutralX+foot.dx-hipX,dy=foot.neutralY+foot.dy-hipY;
  const d=Math.hypot(dx,dy);
  const k=d>foot.reach?foot.reach/d:1;
  return {x:dx*k-foot.neutralX+hipX,y:dy*k-foot.neutralY+hipY,lift:foot.lift};
 });
 // Contralateral arm motion: left arm moves backward as left foot advances.
 const swing=footCycle(distance,0,weight,run).advance/(GAIT_LENGTH*.30)*(4.5+run*2);
 return {hipX,hipY,targets,armX:-swing*x,armY:-swing*(y*.38-.12)};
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
