import assert from 'node:assert/strict';
import {setTimeout as sleep} from 'node:timers/promises';
import {monitorEventLoopDelay} from 'node:perf_hooks';
import {isolatedOwnerUrl} from '../../scripts/isolated-db-url.mjs';
import {frameCounter,latencySummary,verifyIdleRewards} from './sustained-load-core.mjs';

// Run only after rehearsal.ts prepare on a newly created, disposable PG17 service.
// Never use a tunnel or a database containing any real user data.
assert.equal(process.env.ER_U11_SUSTAINED,'fresh-postgres17');
const control=new URL(isolatedOwnerUrl(process.env.ER_TEST_OWNER_URL));
assert.equal(control.username,'er_ci_owner');
assert.equal(control.password,'ephemeral-owner-only');
const ownerUrl=new URL(control);ownerUrl.pathname='/eternal_beta';
const runtimeUrl=new URL(ownerUrl);runtimeUrl.username='er_ci_login';runtimeUrl.password='ephemeral-ci-only-password';
const {openDb}=await import('../../apps/server/src/db.ts');
const {buildApp}=await import('../../apps/server/src/app.ts');
const {retryJitter}=await import('../../apps/client/src/network-sync.ts');
const owner=openDb(ownerUrl.href),db=openDb(runtimeUrl.href);
const origin='http://localhost:5173',password='disposable-beta-password-123';
let app,address;
const players=[],expected=new Map();
const names=Array.from({length:50},(_,i)=>i===0?'beta_owner':'beta_'+(i+1));
async function waitFor(check,ms,label){
 const deadline=performance.now()+ms;
 while(!check()){if(performance.now()>=deadline)throw Error(label);await sleep(50);}
}
async function request(path,cookie,body,status=200){
 const response=await fetch(address+'/api'+path,{method:body===undefined?'GET':'POST',headers:{cookie,...(body===undefined?{}:{origin,'content-type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
 const data=await response.json();
 assert.equal(response.status,status,typeof data?.error==='string'?`${path}: ${data.error}`:path);
 return data;
}
async function login(name,slot){
 const response=await app.inject({method:'POST',url:'/api/login',remoteAddress:'127.0.0.'+slot,headers:{origin},payload:{username:name,password}});
 assert.equal(response.statusCode,200,'Fixture login');return String(response.headers['set-cookie']).split(';',1)[0];
}
async function openStream(cookie){
 const controller=new AbortController(),counter=frameCounter();
 let error,done;
 const timer=setTimeout(()=>controller.abort(),15000);
 try{
  const response=await fetch(address+'/api/sync/account',{headers:{cookie},signal:controller.signal});
  assert.equal(response.status,200);assert.match(response.headers.get('content-type')??'',/^text\/event-stream/);
  const reader=response.body.getReader(),decoder=new TextDecoder();
  done=(async()=>{try{for(;;){const chunk=await reader.read();if(chunk.done){if(!controller.signal.aborted)error=Error('Unexpected SSE EOF');break;}counter.push(decoder.decode(chunk.value,{stream:true}));}}catch(e){if(!controller.signal.aborted)error=e;}finally{reader.releaseLock();}})();
  await waitFor(()=>counter.ready>0||error,15000,'SSE ready timeout');if(error)throw error;
  return {counter,get error(){return error;},async close(){controller.abort();await done;}};
 }catch(e){controller.abort();await done;throw e;}finally{clearTimeout(timer);}
}
async function claim(player){
 const body={id:player.idle};
 const [a,b]=await Promise.all(player.cookies.map(cookie=>request('/progression/idle/claim',cookie,body)));
 assert.deepEqual(a.reward,b.reward,'Concurrent duplicate claim receipt');
 assert.ok(Number.isSafeInteger(a.reward.exp)&&a.reward.exp>0);assert.ok(Number.isSafeInteger(a.reward.gold)&&a.reward.gold>0);
 expected.set(player.id,a.reward);
}
async function stage(count){
 const devices=players.slice(0,count).flatMap(p=>p.cookies.map(cookie=>({p,cookie})));
 const streams=[],samples=new Map();let errors=0,skipped=0,peakRss=0,peakWait=0,peakPool=0;
 const loop=monitorEventLoopDelay({resolution:20});let meter;
 try{
  const opening=await Promise.allSettled(devices.map(async(d,i)=>{streams[i]=await openStream(d.cookie);}));
  assert.ok(opening.every(r=>r.status==='fulfilled'),'Every SSE session must open');
  if(count===50)await request('/sync/account',devices[0].cookie,undefined,429);
  const duration=count===50?120000:90000,start=performance.now(),end=start+duration,cpu=process.cpuUsage();
  loop.enable();meter=setInterval(()=>{peakRss=Math.max(peakRss,process.memoryUsage().rss);peakWait=Math.max(peakWait,db.waitingCount);peakPool=Math.max(peakPool,db.totalCount);},100);
  const polling=devices.map(async(d,i)=>{
   let due=start+i*500/devices.length,round=0;
   while(due<end){
    await sleep(Math.max(0,due-performance.now()));if(performance.now()>=end)break;
    const path=round%10===0?'/progression':round%5===0?'/me':'/spatial-training';round++;
    const began=performance.now();try{const value=await request(path,d.cookie);if(path==='/me')assert.equal(value.user.username,d.p.name);const list=samples.get(path)??[];list.push(performance.now()-began);samples.set(path,list);}catch{errors++;}
    due+=500;while(due<end&&due<performance.now()){due+=500;skipped++;}
   }
  });
  const exercise=count===50?(async()=>{
   await sleep(50000);assert.ok(streams.every(s=>s.counter.heartbeat>0&&!s.error),'Initial heartbeat for every session');
   await Promise.all(streams.map(s=>s.close()));
   const reconnect=await Promise.allSettled(devices.map(async(d,i)=>{await sleep(retryJitter(0,Math.random()));streams[i]=await openStream(d.cookie);}));
   assert.ok(reconnect.every(r=>r.status==='fulfilled'),'Reconnect all 100 streams');
   await sleep(Math.max(0,start+80000-performance.now()));
   await claim(players[0]);await waitFor(()=>streams[0].counter.changes>0&&streams[1].counter.changes>0,10000,'Both sessions receive account change');
   assert.ok(streams.slice(2).every(s=>s.counter.changes===0),'No foreign account event');
   const claims=await Promise.allSettled(players.slice(1).map(claim));assert.ok(claims.every(r=>r.status==='fulfilled'),'Every concurrent claim must succeed');
   await waitFor(()=>streams.every(s=>s.counter.changes>0),10000,'Every session receives account change');
  })():Promise.resolve();
  const results=await Promise.allSettled([...polling,exercise]);
  const elapsed=performance.now()-start,used=process.cpuUsage(cpu);
  console.log(JSON.stringify({sample:'authenticated-loopback',players:count,devices:devices.length,elapsedMs:Math.round(elapsed),errors,skipped,latency:Object.fromEntries([...samples].map(([path,values])=>[path,latencySummary(values)])),cpuOneCorePct:(used.user+used.system)/1000/elapsed*100,rssMiB:peakRss/1048576,poolPeak:peakPool,poolWaitPeak:peakWait,eventLoopP95Ms:loop.percentile(95)/1e6,heartbeats:streams.map(s=>s.counter.heartbeat).reduce((a,b)=>a+b,0)}));
  for(const r of results)if(r.status==='rejected')throw r.reason;
  assert.equal(errors,0,'No polling errors');assert.equal(skipped,0,'No missed polling slots');
  assert.ok(streams.every(s=>s.counter.heartbeat>0&&!s.error),'Every stream healthy at stage end');
 }finally{clearInterval(meter);loop.disable();await Promise.allSettled(streams.map(s=>s.close()));await sleep(250);}
}
try{
 const {rows:[identity]}=await owner.query("SELECT current_database() AS name,current_user AS owner,current_setting('server_version_num')::int AS version");
 assert.equal(identity.name,'eternal_beta');assert.equal(identity.owner,'er_ci_owner');assert.equal(Math.floor(identity.version/10000),17);
 const {rows}=await owner.query('SELECT u.username,c.id,c.class_id,COALESCE(p.exp,0)::text AS exp,COALESCE(p.gold,0)::text AS gold FROM er.users u JOIN er.characters c ON c.owner_id=u.id LEFT JOIN er.progression p ON p.character_id=c.id');
 assert.equal(rows.length,50);assert.deepEqual(rows.map(r=>r.username).sort(),[...names].sort());assert.ok(rows.every(r=>r.exp==='0'&&r.gold==='0'));
 const {rows:[fresh]}=await owner.query('SELECT (SELECT count(*)::int FROM er.reward_ledger) AS rewards,(SELECT count(*)::int FROM er.idle_runs) AS idle,(SELECT count(*)::int FROM er.users) AS users');assert.deepEqual(fresh,{rewards:0,idle:0,users:50});
 // Unlock only the first idle zone in the disposable fixture. All rewards
 // must still come from the API so the zero-balance baseline stays intact.
 const unlocked=await owner.query('INSERT INTO er.progression(character_id,unlocked) SELECT id,1 FROM er.characters WHERE id=ANY($1::uuid[]) ON CONFLICT (character_id) DO UPDATE SET unlocked=EXCLUDED.unlocked',[rows.map(row=>row.id)]);
 assert.equal(unlocked.rowCount,rows.length);
 app=await buildApp({db,origin,secure:true});address=await app.listen({host:'127.0.0.1',port:0});
 for(let i=0;i<names.length;i++){
  const row=rows.find(r=>r.username===names[i]);const cookies=[await login(names[i],i+1),await login(names[i],i+1)];assert.notEqual(cookies[0],cookies[1]);
  const {id:idle}=await request('/progression/idle/start',cookies[0],{zone:0});
  await request('/spatial-training/start',cookies[0],{weapon:row.class_id==='elementalist'?'staff':'bow',enemy:'training_slime'},201);
  players.push({name:names[i],id:row.id,cookies,idle});
 }
 for(const count of [1,10,25,50])await stage(count);
 const {rows:balances}=await owner.query("SELECT p.character_id AS id,p.exp::text,p.gold::text,count(l.source_id)::int AS receipts,max(l.reward->>'exp') AS receipt_exp,max(l.reward->>'gold') AS receipt_gold FROM er.progression p LEFT JOIN er.reward_ledger l ON l.character_id=p.character_id AND l.source='idle' GROUP BY p.character_id,p.exp,p.gold");
 assert.equal(expected.size,50);verifyIdleRewards(expected,balances);
 console.log(JSON.stringify({sample:'idle-conservation',characters:50,receipts:50,exp:[...expected.values()].reduce((sum,r)=>sum+r.exp,0),gold:[...expected.values()].reduce((sum,r)=>sum+r.gold,0)}));
}finally{try{await app?.close();}finally{await Promise.all([db.end(),owner.end()]);}}
