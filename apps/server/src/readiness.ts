export type ReadinessStatus='ready'|'not-ready'|'not-configured';
type Options={timeoutMs?:number;successTtlMs?:number;failureTtlMs?:number;clock?:()=>number};
type PoolPressure={totalCount:number;idleCount:number;waitingCount:number};

// Do not queue monitoring behind gameplay queries or open an extra connection at capacity.
export function canProbePool(pool:PoolPressure,max:number):boolean{
 return pool.waitingCount===0&&(pool.idleCount>0||pool.totalCount<max);
}

export function createReadiness(probe:(()=>Promise<boolean>)|undefined,options:Options={}){
 const {timeoutMs=2500,successTtlMs=5000,failureTtlMs=2000,clock=()=>performance.now()}=options;
 let cached:{status:ReadinessStatus;until:number}|undefined;
 let flight:Promise<ReadinessStatus>|undefined;
 return function check():Promise<ReadinessStatus>{
  if(!probe)return Promise.resolve('not-configured');
  if(flight)return flight;
  if(cached&&clock()<cached.until)return Promise.resolve(cached.status);
  let complete!:(status:ReadinessStatus)=>void;
  const result=new Promise<ReadinessStatus>(resolve=>{complete=resolve;});
  flight=result;
  let answered=false;
  function answer(status:ReadinessStatus){
   if(answered)return;
   answered=true;
   cached={status,until:clock()+(status==='ready'?successTtlMs:failureTtlMs)};
   complete(status);
  }
  const deadline=clock()+timeoutMs;
  const timer=setTimeout(()=>answer('not-ready'),timeoutMs);
  function settled(ok:boolean){
   clearTimeout(timer);
   // A late success cannot turn a timed-out response into cached readiness.
   answer(ok&&clock()<deadline?'ready':'not-ready');
   // Retain single-flight until the actual operation settles, not merely its HTTP deadline.
   flight=undefined;
  }
  void Promise.resolve().then(probe).then(settled,()=>settled(false));
  return result;
 };
}
