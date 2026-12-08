// Presentation only: continuous sprint weight, and an isolated V9 art preview.
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
export function sprintWeight(previous:number,target:number,dt:number,reset=false){
 const aim=Number.isFinite(target)?clamp(target,0,1):0;
 if(reset)return aim;
 const from=Number.isFinite(previous)?clamp(previous,0,1):0;
 const elapsed=Number.isFinite(dt)?clamp(dt,0,100):0;
 const next=aim+(from-aim)*Math.exp(-elapsed/(aim>from?65:95));
 return Math.abs(next-aim)<.001?aim:next;
}
export function unifiedAtlasPreview(flag:unknown,hostname:string,search:string,interactive:boolean,reduced:boolean){
 if(flag!=='1'||!interactive||reduced||!['localhost','127.0.0.1','[::1]'].includes(hostname))return false;
 const query=new URLSearchParams(search);
 return query.get('ugw06-atlas')==='1'&&query.get('er-v9-art')!=='painted';
}
export function atlasLocomotionAllowed(online:boolean,hp:number,weapon:string|undefined,classWeapon:string,striking:boolean,reset:boolean){
 return online&&Number.isFinite(hp)&&hp>0&&weapon===classWeapon&&!striking&&!reset;
}
