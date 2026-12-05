// Local transport fixture only: no Fastify, SQL, production URL, credentials or real game data.
import assert from 'node:assert/strict';
import {createServer,get} from 'node:http';
import {setTimeout as wait} from 'node:timers/promises';
import {monitorEventLoopDelay} from 'node:perf_hooks';
import {installAccountSync} from '../apps/server/src/account-sync.ts';
import {createReadiness,canProbePool} from '../apps/server/src/readiness.ts';
import {retryJitter} from '../apps/client/src/network-sync.ts';

function mockPool(){
 let active=0,peak=0,queuePeak=0,failed=false;const queue=[];
 async function work(){
  if(active>=4)await new Promise(resolve=>queue.push(resolve));else active++;
  peak=Math.max(peak,active);queuePeak=Math.max(queuePeak,queue.length);
  try{await wait(10);if(failed)throw Error('fixture unavailable');}
  finally{const next=queue.shift();if(next)next();else active--;}
 }
 return {work,get totalCount(){return active;},idleCount:0,get waitingCount(){return queue.length;},get peak(){return peak;},get queuePeak(){return queuePeak;},fail(value){failed=value;}};
}
const pct=(v,p)=>Number([...v].sort((a,b)=>a-b)[Math.ceil(v.length*p)-1].toFixed(2));
async function stage(players){
 const pool=mockPool(),actors=new WeakMap(),hooks=new Map(),connections=[];let route;
 const identity=req=>/^fixture-(\d+)-([ab])$/.exec(req.headers['x-fixture']??'');
 const auth=async req=>{await pool.work();const m=identity(req);return m?{id:m[1]}:null;};
 installAccountSync({get:(_path,handler)=>{route=handler;},addHook:(name,handler)=>hooks.set(name,handler)},auth,req=>identity(req)?.[0]??null,actors);
 const ready=createReadiness(async()=>{if(!canProbePool(pool,4))return false;await pool.work();return true;},{successTtlMs:20,failureTtlMs:20,timeoutMs:100});
 const server=createServer(async(req,res)=>{
  try{
   if(req.url==='/sync'){
    const reply={raw:res,statusCode:200,code(n){res.statusCode=this.statusCode=n;return this;},type(v){res.setHeader('Content-Type',v);return this;},header(k,v){res.setHeader(k,v);return this;},send(v){if(typeof v?.pipe==='function')v.pipe(res);else res.end(JSON.stringify(v));return this;}};
    await route(req,reply);
   }else if(req.url==='/poll'){
    if(!await auth(req)){res.statusCode=401;res.end();return;}
    await pool.work();res.end('{}');
   }else if(req.url==='/ready'){
    const result=await ready();res.statusCode=result==='ready'?200:503;res.end(result);
   }else{res.statusCode=404;res.end();}
  }catch{res.statusCode=503;res.end();}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 const base='http://127.0.0.1:'+server.address().port;
 function connect(id){return new Promise((resolve,reject)=>{
  const request=get(base+'/sync',{headers:{'x-fixture':id},agent:false},res=>{
   const conn={request,res,body:''};connections.push(conn);
   if(res.statusCode!==200){res.resume();resolve(conn);return;}
   res.on('data',chunk=>{conn.body+=chunk;if(conn.body.includes(': ready')){request.setTimeout(0);resolve(conn);}});
   res.on('error',reject);
  });request.on('error',reject);request.setTimeout(5000,()=>request.destroy(Error('fixture SSE timeout')));
 });}
 const ids=Array.from({length:players},(_,i)=>['fixture-'+i+'-a','fixture-'+i+'-b']).flat();
 const lag=monitorEventLoopDelay({resolution:10});let rss=process.memoryUsage().rss;
 try{
  const streams=await Promise.all(ids.map(connect));assert.ok(streams.every(c=>c.res.statusCode===200));
  const extra=await connect('fixture-999-a');assert.equal(extra.res.statusCode,players===50?429:200);
  if(players<50){assert.equal((await connect('fixture-0-a')).res.statusCode,200);assert.equal((await connect('fixture-0-b')).res.statusCode,429);}
  const actor={method:'POST',routeOptions:{url:'/api/economy/command'},headers:{'x-fixture':'fixture-0-a'}};actors.set(actor,'0');
  await hooks.get('onResponse')(actor,{statusCode:200});
  for(let i=0;i<50&&!streams[1].body.includes('account-change');i++)await wait(10);
  assert.ok(streams[1].body.includes('account-change'));assert.ok(!streams[0].body.includes('account-change'));
  if(players>1)assert.ok(!streams[2].body.includes('account-change'));
  const cpu=process.cpuUsage(),started=performance.now(),samples=[];let attempts=0,errors=0,skipped=0;lag.enable();
  await Promise.all(ids.map(async(id,index)=>{
   for(let cycle=0;cycle<6;cycle++){
    const due=started+index*500/ids.length+cycle*500;
    if(cycle&&performance.now()>due+500){skipped++;continue;}
    await wait(Math.max(0,due-performance.now()));attempts++;const begin=performance.now();
    try{const r=await fetch(base+'/poll',{headers:{'x-fixture':id},signal:AbortSignal.timeout(3000)});await r.text();if(!r.ok)errors++;}
    catch{errors++;}finally{samples.push(performance.now()-begin);rss=Math.max(rss,process.memoryUsage().rss);}
   }
  }));
  const elapsed=performance.now()-started,usage=process.cpuUsage(cpu);lag.disable();
  pool.fail(true);await wait(30);assert.equal((await fetch(base+'/ready')).status,503);
  pool.fail(false);await wait(30);assert.equal((await fetch(base+'/ready')).status,200);
  streams[0].request.destroy();streams[0].res.destroy();await wait(100);
  assert.equal((await connect(ids[0])).res.statusCode,200);
  assert.equal(errors,0);assert.equal(attempts+skipped,ids.length*6);
  return {players,devices:ids.length,attempts,skipped,errors,elapsedMs:Math.round(elapsed),rps:Number((attempts*1000/elapsed).toFixed(2)),p50Ms:pct(samples,.5),p95Ms:pct(samples,.95),p99Ms:pct(samples,.99),cpuOneCorePct:Number(((usage.user+usage.system)/elapsed/10).toFixed(2)),peakSampledRssMiB:Number((rss/1048576).toFixed(2)),eventLoopP95Ms:Number((lag.percentile(95)/1e6).toFixed(2)),poolPeak:pool.peak,poolQueuePeak:pool.queuePeak,sseCapacityAndIsolation:true,recovery:true};
 }finally{
  lag.disable();await hooks.get('preClose')();for(const c of connections){c.request.destroy();c.res.destroy();}server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
 }
}
const reconnect=Array.from({length:100},(_,i)=>retryJitter(0,i/99));
assert.equal(Math.min(...reconnect),5000);assert.equal(Math.max(...reconnect),7500);assert.equal(new Set(reconnect).size,100);
console.log(JSON.stringify({scope:'loopback HTTP, actual SSE handler, synthetic pool',reconnectFixture:{clients:100,minMs:5000,maxMs:7500,distinctDelays:100}}));
for(const players of [1,10,25,50])console.log(JSON.stringify(await stage(players)));
