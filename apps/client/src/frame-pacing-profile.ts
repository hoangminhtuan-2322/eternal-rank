// Opt-in diagnostics for callback supply versus accepted Phaser steps.
export class FramePacingProfile {
 private last:number|undefined;
 private gaps:number[]=[];
 private work:number[]=[];
 private elapsed=0;
 private skipped=0;
 sample(now:number,accepted:boolean,stepMs:number,visible:boolean){
  if(!visible||!Number.isFinite(now)||this.last===undefined||now<=this.last||now-this.last>1000){
   this.reset();this.last=visible&&Number.isFinite(now)?now:undefined;return;
  }
  const gap=now-this.last;this.last=now;this.gaps.push(gap);this.elapsed+=gap;
  if(accepted&&Number.isFinite(stepMs)&&stepMs>=0)this.work.push(stepMs);
  else if(!accepted)this.skipped++;
  if(this.elapsed<1000&&this.gaps.length<240)return;
  const percentile=(values:number[])=>{const sorted=[...values].sort((a,b)=>a-b);return sorted.length?sorted[Math.ceil(sorted.length*.95)-1]:null;};
  const callbacks=this.gaps.length,steps=callbacks-this.skipped;
  const result={callbacks,steps,skipped:this.skipped,callbackFps:callbacks*1000/this.elapsed,stepFps:steps*1000/this.elapsed,callbackP95:percentile(this.gaps),stepSamples:this.work.length,stepMean:this.work.length?this.work.reduce((a,b)=>a+b,0)/this.work.length:null,stepP95:percentile(this.work)};
  this.gaps=[];this.work=[];this.elapsed=0;this.skipped=0;return result;
 }
 reset(){this.last=undefined;this.gaps=[];this.work=[];this.elapsed=0;this.skipped=0;}
}
