// Loopback diagnostics only. Measures synchronous CPU wall time, not GPU completion.
export const WORK_PHASES=['worldCamera','combat','peers','labels','localPose','environment','report','render'] as const;
export type WorkPhase=typeof WORK_PHASES[number];
export class FrameWorkProfile{
 private readonly samples=new Map<WorkPhase,number[]>();
 private lastStart:number|undefined;
 private cursor:number|undefined;
 begin(now:number,visible:boolean){
  if(!visible||!Number.isFinite(now)){this.reset();return;}
  if(this.lastStart!==undefined&&(now<this.lastStart||now-this.lastStart>1000))this.reset();
  this.lastStart=now;this.cursor=now;
 }
 mark(phase:WorkPhase,now:number){
  if(this.cursor===undefined||!Number.isFinite(now)||now<this.cursor)return;
  this.record(phase,now-this.cursor);this.cursor=now;
 }
 record(phase:WorkPhase,ms:number){
  if(!Number.isFinite(ms)||ms<0)return;
  let values=this.samples.get(phase);if(!values){values=[];this.samples.set(phase,values);}
  if(values.length<240)values.push(ms);
 }
 flush(){
  const result=Object.fromEntries(WORK_PHASES.map(phase=>{
   const values=this.samples.get(phase)??[],count=values.length;
   const sorted=[...values].sort((a,b)=>a-b);
   return [phase,{count,mean:count?values.reduce((a,b)=>a+b,0)/count:null,p95:count?sorted[Math.ceil(count*.95)-1]:null,max:count?sorted[count-1]:null}];
  }));
  this.samples.clear();return result;
 }
 reset(){this.samples.clear();this.cursor=undefined;this.lastStart=undefined;}
}
