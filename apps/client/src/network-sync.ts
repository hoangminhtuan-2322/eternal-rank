// Client transport policy only. No mutation retry, credentials cache or gameplay authority.
export function retryJitter(attempt:number,random:number,base=5000,cap=30000){
 const step=Math.min(cap,base*2**Math.min(8,Math.max(0,Math.floor(attempt))));
 const r=Number.isFinite(random)?Math.max(0,Math.min(1,random)):0;
 // Preserve jitter at the cap: a prolonged outage must not synchronize all clients.
 const lower=Math.min(step,cap*.8);
 const upper=Math.min(cap,step*1.5);
 return Math.round(lower+r*(upper-lower));
}
type Handlers={open:()=>void;change:()=>void;error:()=>void};
type Options={connect:(handlers:Handlers)=>()=>void;refresh:()=>void;schedule:(fn:()=>void,ms:number)=>number;cancel:(id:number)=>void;clock:()=>number;random:()=>number};
export function createAccountChannel(opt:Options){
 let available=false,disposed=false,generation=0,attempt=0,openedAt:number|undefined;
 let close:(()=>void)|undefined,retry:number|undefined,refresh:number|undefined;
 let outageNotified=false;
 function stop(){generation++;close?.();close=undefined;openedAt=undefined;}
 function clearTimers(){if(retry!==undefined)opt.cancel(retry);if(refresh!==undefined)opt.cancel(refresh);retry=refresh=undefined;}
 function queueRefresh(){
  if(disposed||!available||refresh!==undefined)return;
  refresh=opt.schedule(()=>{refresh=undefined;if(!disposed&&available)opt.refresh();},100);
 }
 function start(){
  if(disposed||!available||close||retry!==undefined)return;
  const token=++generation;
  const current=()=>!disposed&&available&&generation===token;
  function failed(){
   if(!current())return;
   if(openedAt!==undefined&&opt.clock()-openedAt>=45000)attempt=0;
   stop();
   if(!outageNotified){outageNotified=true;queueRefresh();}
   const delay=retryJitter(attempt++,opt.random());
   retry=opt.schedule(()=>{retry=undefined;start();},delay);
  }
  try{
   const disconnect=opt.connect({open:()=>{if(current()){openedAt=opt.clock();outageNotified=false;queueRefresh();}},change:()=>{if(current())queueRefresh();},error:failed});
   if(current())close=disconnect;else disconnect();
  }catch{failed();}
 }
 return {
  setAvailable(next:boolean){if(disposed||next===available)return;available=next;if(next){outageNotified=false;start();}else{stop();clearTimers();}},
  dispose(){disposed=true;available=false;stop();clearTimers();},
 };
}
