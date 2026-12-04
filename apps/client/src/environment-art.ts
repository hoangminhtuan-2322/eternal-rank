// Bounded, deterministic presentation details. No game-core state.
export function groundDetails(width:number,height:number,seed=2718,count=480){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return [];
 let state=seed>>>0;
 const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
 const n=Math.min(640,Math.max(0,Math.floor(Number.isFinite(count)?count:0)));
 return Array.from({length:n},()=>{
  const x=random()*width,y=random()*height,size=2+random()*5,variant=Math.floor(random()*4);
  return {x,y,size,variant};
 });
}
export function riverEdge(y:number){
 const t=Math.max(-1,Math.min(1,(y-550)/578));
 return 1640-183*Math.sqrt(1-t*t);
}
export function shadowProfile(radius:number,kind:string){
 const r=Math.max(0,Number.isFinite(radius)?radius:0);
 const spread=kind==='tree'?1.42:kind==='pillar'?1.14:1.08;
 return {rx:r*spread,ry:r*.48,dx:r*.22,dy:r*.13};
}
