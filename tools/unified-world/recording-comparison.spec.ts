import {test,expect,type Page} from '@playwright/test';
import {createBrowserActor,openBrowserFixtureDb,useBrowserActor} from '../../tests/browser/actor-fixture.ts';
import {RECORDING_ORDER,summarizeRecording} from './recording-comparison.mjs';
const origin='http://localhost:5173',api='http://localhost:3001/api/world';
const surface=(p:Page)=>p.getByRole('region',{name:'Thế giới tương tác',exact:true}).locator('[data-scene]');
async function setup(p:Page,index:number,side:number){
 let lease='';
 p.on('response',async r=>{if(r.ok()&&r.url().endsWith('/api/world/join'))lease=(await r.json()).lease;});
 const db=openBrowserFixtureDb();
 try{await useBrowserActor(p,await createBrowserActor(db,'browser_rec_'+index+'_'+side,'Rec '+index+' '+side,'ranger'));}finally{await db.end();}
 await p.addInitScript(()=>localStorage.setItem('er.graphics.v1',JSON.stringify({fps:60,quality:'low',reduced:false})));
 await p.goto('/?ugw05-metrics=1');
 await expect(surface(p)).toHaveAttribute('data-world-connection','online',{timeout:20000});
 await expect(surface(p)).toHaveAttribute('data-scene','ready',{timeout:20000});
 await expect.poll(()=>lease).not.toBe('');
 return ()=>lease;
}
async function measure(p:Page){
 return p.evaluate(()=>new Promise<{fps:number;p95:number;count:number;renderWindows:unknown[];pacingWindows:unknown[]}>(resolve=>{
  const canvas=document.querySelector<HTMLCanvasElement>('[data-unified-world=true] canvas')!;
  const gaps:number[]=[],renderWindows:unknown[]=[],pacingWindows:unknown[]=[];
  let last=0,start=0,render='',pacing='';
  const tick=(now:number)=>{
   if(!start)start=now;
   if(last)gaps.push(now-last);last=now;
   const r=canvas.dataset.ugw05Render??'',q=canvas.dataset.ugw05Pacing??'';
   if(r&&r!==render){render=r;renderWindows.push(JSON.parse(r));}
   if(q&&q!==pacing){pacing=q;pacingWindows.push(JSON.parse(q));}
   if(now-start<6000){requestAnimationFrame(tick);return;}
   const elapsed=now-start;gaps.sort((a,b)=>a-b);
   resolve({fps:gaps.length*1000/elapsed,p95:gaps[Math.ceil(gaps.length*.95)-1],count:gaps.length,renderWindows,pacingWindows});
  };requestAnimationFrame(tick);
 }));
}
test('UGW05.10: matched stationary two-client recording comparison',async({browser},info)=>{
 test.setTimeout(150000);
 const trials=[];
 for(const [index,recording] of RECORDING_ORDER.entries()){
  const contexts=await Promise.all([0,1].map(side=>browser.newContext({baseURL:origin,viewport:{width:1280,height:800},reducedMotion:'no-preference',...(recording?{recordVideo:{dir:info.outputPath('recording-'+index+'-'+side),size:{width:960,height:600}}}:{})})));
  try{
   const pages=await Promise.all(contexts.map(c=>c.newPage()));
   const leases=await Promise.all(pages.map((p,side)=>setup(p,index,side)));
   for(const p of pages){await expect(surface(p)).toHaveAttribute('data-world-peers','1',{timeout:12000});await expect(surface(p)).toHaveAttribute('data-authoritative-speed','0');}
   // Same spawn, two stationary visible clients, same graphics and six-second sample.
   await new Promise(resolve=>setTimeout(resolve,2000));
   const clients=await Promise.all(pages.map(measure));
   for(const c of clients){expect(c.count).toBeGreaterThan(0);expect(c.renderWindows.length).toBeGreaterThan(0);expect(c.pacingWindows.length).toBeGreaterThan(0);}
   console.log('UGW05_RECORDING_TRIAL '+JSON.stringify({index,recording,clients}));
   trials.push({recording,clients});
   for(const [i,p] of pages.entries())expect((await p.request.post(api+'/leave',{headers:{origin},data:{lease:leases[i]()}})).status()).toBe(200);
  }finally{await Promise.all(contexts.map(c=>c.close()));}
 }
 console.log('UGW05_RECORDING_COMPARISON '+JSON.stringify(summarizeRecording(trials)));
});
