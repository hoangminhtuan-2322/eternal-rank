// Presentation only. No authority over positions, damage, cooldowns or rewards.
const clamp01=(v:number)=>Math.max(0,Math.min(1,Number.isFinite(v)?v:0));
export function smoothMotion(current:number,target:number,delta:number,settle:number){
 const dt=Math.min(100,Math.max(0,Number.isFinite(delta)?delta:0));
 return current+(target-current)*(1-Math.exp(-dt/Math.max(1,settle)));
}
export function strikePose(age:number,skill:boolean,reduced:boolean,heavy:boolean){
 if(reduced||!Number.isFinite(age)||age<0||age>=430)return {lean:0,swing:0,lift:0};
 const t=clamp01(age/430),windup=t<.23?-Math.sin(t/.23*Math.PI)*.24:0;
 const follow=t>=.23?Math.sin((t-.23)/.77*Math.PI):0;
 const strength=(skill?1.25:1)*(heavy?1.22:1);
 return {lean:(windup+follow)*strength,swing:(windup+follow*.72)*strength,lift:follow*(skill?3:1.5)};
}
export function bossAura(phase:number,hp:number,active:boolean,low:boolean,reduced:boolean,time:number){
 const visible=active&&hp>0&&!low&&Number.isFinite(phase)&&phase>=2;
 if(!visible)return {visible:false,alpha:0,scale:1,rotation:0};
 const tier=Math.min(3,phase)-2;
 const wave=reduced?0:Math.sin((Number.isFinite(time)?time:0)*.002);
 return {visible:true,alpha:.13+tier*.08+wave*.025,scale:1+tier*.14+wave*.04,rotation:reduced?0:((Number.isFinite(time)?time:0)%12000)/12000*Math.PI*2};
}
