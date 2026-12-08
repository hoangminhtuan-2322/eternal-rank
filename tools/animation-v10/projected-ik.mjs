// Offline orthographic 2.5D experiment. Coordinates: x right, y up, z toward camera.
const vec=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(Number.isFinite);
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const mul=(a,s)=>a.map(v=>v*s);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const norm=a=>Math.hypot(...a);
const unit=a=>mul(a,1/norm(a));
function camera(pitch){if(!Number.isFinite(pitch)||pitch<0||pitch>=Math.PI/3)throw Error('Invalid camera pitch');return [Math.cos(pitch),Math.sin(pitch)];}
export function project(p,pitch){if(!vec(p,3))throw Error('Invalid 3D point');const [c,s]=camera(pitch);return [p[0],-p[1]*c+p[2]*s];}
export function unproject(p,depth,pitch){if(!vec(p,2)||!Number.isFinite(depth))throw Error('Invalid projected point');const [c,s]=camera(pitch);return [p[0],(depth*s-p[1])/c,depth];}
// Pole is a direction vector (not a point). Refuse singular/invalid configurations.
export function solveProjectedLeg({hip,foot,upper,lower,pole,pitch}){
 if(![hip,foot,pole].every(p=>vec(p,3))||![upper,lower].every(x=>Number.isFinite(x)&&x>0))throw Error('Invalid leg');camera(pitch);
 const axis=sub(foot,hip),d=norm(axis);
 if(d<1e-8||d>upper+lower+1e-8||d<Math.abs(upper-lower)-1e-8)return {accepted:false,reason:'unreachable'};
 const n=unit(axis),perp=sub(pole,mul(n,dot(pole,n))),plen=norm(perp);
 if(plen<1e-8)return {accepted:false,reason:'singular-pole'};
 const along=(upper*upper-lower*lower+d*d)/(2*d),radius=Math.sqrt(Math.max(0,upper*upper-along*along));
 const knee=add(add(hip,mul(n,along)),mul(perp,radius/plen));
 return {accepted:true,hip,knee,foot,screen:{hip:project(hip,pitch),knee:project(knee,pitch),foot:project(foot,pitch)}};
}
// Estimates from the visible 2D contour, not verified anatomy. Depth zero is a
// declared experimental assumption. Retain the neutral bend, blend toward facing.
export function solveContourPose({neutral,pelvis,foot,lift=0,depth=0,yaw=0,bend=0,pitch=0}){
 if(!neutral||!['hip','knee','foot'].every(k=>vec(neutral[k],2))||!vec(pelvis,2)||!vec(foot,2)||![lift,depth,yaw,bend].every(Number.isFinite)||lift<0||bend<0||bend>1)throw Error('Invalid contour pose');
 const [h,k,f]=['hip','knee','foot'].map(key=>unproject(neutral[key],0,pitch));
 const base=unit(sub(f,h)),r=sub(k,h),perp=sub(r,mul(base,dot(r,base)));
 const facing=[Math.sin(yaw),0,Math.cos(yaw)];
 const neutralPole=norm(perp)>1e-8?unit(perp):facing;
 // Smooth blend, not a forced horizontal hinge. The caller owns foot anchors.
 const t=bend*bend*(3-2*bend),pole=add(mul(neutralPole,1-t),mul(facing,t));
 const p=unproject(pelvis,0,pitch),target=unproject(foot,depth,pitch);target[1]+=lift/Math.cos(pitch);
 return solveProjectedLeg({hip:add(h,p),foot:target,upper:norm(sub(k,h)),lower:norm(sub(f,k)),pole,pitch});
}
