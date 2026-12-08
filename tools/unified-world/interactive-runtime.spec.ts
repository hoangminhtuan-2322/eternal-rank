import {test,expect,type Page,type Browser} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {combatBenchmarkMode} from './combat-benchmark-mode.ts';
import {createBrowserActor,openBrowserFixtureDb,useBrowserActor} from '../../tests/browser/actor-fixture.ts';
import {decodeCombat} from '../../packages/game-core/src/combat-delta.ts';
import type {CombatView} from '../../packages/game-core/src/open-world-combat.ts';
import {VIEW,WORLD} from '../../packages/game-core/src/exploration.ts';
const root=(p:Page)=>p.locator('[data-unified-world=true]');
const stage=(p:Page)=>p.getByRole('region',{name:'Thế giới tương tác',exact:true});
const surface=(p:Page)=>stage(p).locator('[data-scene]');
function observe(p:Page){
 let latest:CombatView|undefined,latestSeq=-1,full=0,deltas=0;
 let chain=Promise.resolve();
 let error:unknown;
 const records=new Map<number,CombatView>();
 const byResponse=new WeakMap<object,Promise<CombatView|undefined>>();
 const read=(r:import('@playwright/test').Response)=>{
  const previous=byResponse.get(r);if(previous)return previous;
  const task=chain.then(async()=>{
   const data=await r.json();
   if(r.url().endsWith('/api/world/join')){
    if(!data.combat)return;
    records.clear();latestSeq=data.snapshot.ack;latest=data.combat;records.set(latestSeq,latest!);return latest;
   }
   const input=r.request().postDataJSON(),seq=input?.seq,base=input?.base;
   if(!Number.isSafeInteger(seq)||!Number.isSafeInteger(base)||!data.combat)throw Error('Missing combat envelope');
   const decoded=decodeCombat(data.combat,records.get(base),base,seq);if(!decoded)throw Error('Invalid combat delta');
   if('changes' in data.combat)deltas++;else full++;
   records.set(seq,decoded);
   if(seq>=latestSeq){latestSeq=seq;latest=decoded;}
   for(const key of records.keys())if(key<latestSeq-32)records.delete(key);
   return decoded;
  });
  byResponse.set(r,task);chain=task.then(()=>undefined,e=>{error=e;});return task;
 };
 p.on('response',r=>{if(r.ok()&&/\/api\/world\/(join|input)$/.test(r.url()))void read(r).catch(()=>{});});
 const get=()=>{if(error)throw error;return latest;};
 return Object.assign(get,{read,counts:()=>({full,deltas})});
}

const origin='http://localhost:5173',api='http://localhost:3001/api/world';
const region=(p:Page)=>p.locator('.ugwSurface');
const attrs=async(p:Page)=>surface(p).evaluate(e=>({x:Number(e.getAttribute('data-authoritative-x')),y:Number(e.getAttribute('data-authoritative-y')),speed:Number(e.getAttribute('data-authoritative-speed'))}));
const movementAck=(p:Page,mask:number)=>p.waitForResponse(r=>r.ok()&&r.url().endsWith('/api/world/input')&&r.request().postDataJSON()?.mask===mask,{timeout:6000});
async function walk(p:Page,x:number,y:number,tolerance=34){
 // World input is sampled by the transport about every 200ms (38px at walking speed).
 // Release a sample ahead of the destination, rather than waiting until inside an 18px band.
 // All movement still comes from real keyboard input; the final distance check is unchanged.
 const stopLead=WORLD.speed*.22;
 for(let i=0;i<12;i++){
  const at=await attrs(p);if(Math.hypot(x-at.x,y-at.y)<=tolerance&&at.speed<5)return;
  const horizontal=Math.abs(x-at.x)>Math.abs(y-at.y),key=horizontal?(x>at.x?'d':'a'):(y>at.y?'s':'w'),goal=horizontal?x:y;
  const mask=key==='d'?8:key==='a'?4:key==='s'?2:1,sign=key==='d'||key==='s'?1:-1;
  await stage(p).focus();
  const started=movementAck(p,mask),pressAt=performance.now();
  await p.keyboard.down(key);
  try{
   await started;
   console.log('UGW05_INPUT_ACK '+JSON.stringify({edge:'press',key,ms:Math.round(performance.now()-pressAt)}));
   await expect.poll(async()=>sign*(goal-(horizontal?(await attrs(p)).x:(await attrs(p)).y)),{timeout:10000,intervals:[40,50,80]}).toBeLessThanOrEqual(stopLead);
  }finally{
   const stopped=movementAck(p,0),releaseAt=performance.now();
   await p.keyboard.up(key);
   await stopped;
   console.log('UGW05_INPUT_ACK '+JSON.stringify({edge:'release',key,ms:Math.round(performance.now()-releaseAt)}));
  }
  await expect.poll(async()=>(await attrs(p)).speed,{timeout:4000,intervals:[50,100]}).toBeLessThan(5);
  const settled=await attrs(p);
  console.log('UGW04_WALK '+JSON.stringify({target:{x,y},attempt:i+1,key,from:at,to:settled,distance:Math.hypot(settled.x-x,settled.y-y),tolerance}));
 }
 const at=await attrs(p);
 expect(Math.hypot(at.x-x,at.y-y),`WASD arrival (${x},${y}) from (${at.x},${at.y})`).toBeLessThanOrEqual(tolerance);
}
async function interactUi(p:Page,verb:string,invoke:()=>Promise<void>){
 for(let attempt=0;attempt<3;attempt++){
  const [r]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/api/world/interact')&&r.request().postDataJSON()?.verb===verb,{timeout:8000}),invoke()]);
  if(r.status()===429&&attempt<2){await p.waitForTimeout(1100);continue;}
  expect(r.status(),'NPC '+verb).toBe(200);return r.json();
 }
 throw Error('Interaction rate limit did not recover');
}
async function npc(p:Page,x:number,y:number){
 await walk(p,x,y);await stage(p).focus();await interactUi(p,'open',()=>p.keyboard.press('e'));
}
async function enter(p:Page,username:string,name:string,weapon:'bow'|'crossbow'){
 const db=openBrowserFixtureDb();let id='';
 try{
  const actor=await createBrowserActor(db,username,name,'ranger');id=actor.id;
  await db.query('INSERT INTO er.progression(character_id) VALUES($1) ON CONFLICT DO NOTHING',[actor.id]);
  await db.query("INSERT INTO er.inventory_gear(character_id,item_id,slot,equipped) VALUES($1,'armor_7','armor',true),($1,$2,'weapon',true),($1,$3,'weapon',false)",[actor.id,weapon+'_5',weapon==='bow'?'crossbow_5':'bow_5']);
  await useBrowserActor(p,actor);
 }finally{await db.end();}
 await p.addInitScript(()=>localStorage.setItem('er.graphics.v1',JSON.stringify({fps:60,quality:'low',reduced:false})));
 await p.goto('/?ugw05-metrics=1');await expect(surface(p)).toHaveAttribute('data-world-connection','online',{timeout:20000});await expect(surface(p)).toHaveAttribute('data-scene','ready',{timeout:20000});await expect(region(p)).toHaveAttribute('data-interactive-mode','true');await expect(root(p).locator('canvas')).toHaveCount(1);return id;
}
async function assets(ids:string[]){
 const db=openBrowserFixtureDb();try{
  const snapshot:Record<string,unknown>={};
  // Closed allowlist, local fixture only. Compare all durable reward-bearing rows, not just the trial pouch.
  for(const table of ['characters','progression','inventory_gear','inventory_materials','quest_counters','quest_claims','boss_clears','tower_clears','reward_ledger','economy_ledger'] as const){
   const key=table==='characters'?'id':'character_id';
   snapshot[table]=(await db.query('SELECT to_jsonb(t) AS row FROM er.'+table+' t WHERE '+key+'=ANY($1::uuid[]) ORDER BY to_jsonb(t)::text',[ids])).rows;
  }return snapshot;
 }finally{await db.end();}
}
// Chromium's cumulative process CPU seconds and Linux RSS; RSS sums include shared pages.
async function browserResources(browser:Browser){
 const session=await browser.newBrowserCDPSession();
 try{
  const {processInfo}=await session.send('SystemInfo.getProcessInfo');
  const processes=await Promise.all(processInfo.map(async p=>{
   let rssKiB:number|null=null;
   if(process.platform==='linux'&&Number.isSafeInteger(p.id)&&p.id>0){try{const status=await readFile('/proc/'+p.id+'/status','utf8');const match=status.match(/^VmRSS:\s+(\d+)\s+kB/m);if(match)rssKiB=Number(match[1]);}catch{/* exited or inaccessible process */}}
   return {id:p.id,type:p.type,cpuSeconds:p.cpuTime,rssKiB};
  }));
  return {at:performance.now(),processes};
 }finally{await session.detach();}
}
type Observer=ReturnType<typeof observe>;
async function attack(p:Page,get:Observer,id:string){
 await expect.poll(()=>get()?.attackMs??9999,{timeout:6000}).toBe(0);
 let point:{x:number;y:number}|undefined;
 let diagnostic:unknown;
 try{
  await expect.poll(async()=>{
   const canvas=root(p).locator('canvas'),bounds=await canvas.boundingBox();
   const drawn=JSON.parse(await surface(p).getAttribute('data-combat-targets')||'[]') as {id:string;x:number;y:number}[];
   const view=get(),m=drawn.find(m=>m.id===id),mob=view?.mobs.find(m=>m.id===id);
   diagnostic={id,room:view?.dungeon?.room,epoch:view?.epoch,selfHp:view?.hp,mob,drawn,bounds,position:await attrs(p),connection:await surface(p).getAttribute('data-world-connection')};
   if(!bounds||!m)return false;
   const x=bounds.x+m.x*bounds.width/VIEW.width,y=bounds.y+m.y*bounds.height/VIEW.height;
   const top=await p.evaluate(({x,y})=>{const e=document.elementFromPoint(x,y);return e?{tag:e.tagName,classes:e.getAttribute('class')}:null;},{x,y});
   diagnostic={...(diagnostic as Record<string,unknown>),point:{x,y},top};
   if(top?.tag==='CANVAS'){point={x,y};return true;}return false;
  },{timeout:5000}).toBe(true);
 }catch(e){console.log('UGW04_ATTACK_TARGET_FAILURE '+JSON.stringify(diagnostic));throw e;}
 if(!point)throw Error('Real sprite not clickable');
 const [r]=await Promise.all([p.waitForResponse(r=>r.ok()&&r.url().endsWith('/api/world/input')&&r.request().postDataJSON()?.action?.kind==='attack',{timeout:8000}),p.mouse.click(point.x,point.y)]);
 expect(r.request().postDataJSON().action.target).toBe(id);const v=await get.read(r);if(!v)throw Error('Missing combat result');
 console.log('UGW04_ATTACK '+JSON.stringify({id,actor:v.selfId,result:v.result,room:v.dungeon?.room,hp:v.mobs.find(m=>m.id===id)?.hp,selfHp:v.hp}));
 expect(['HIT','KILLED']).toContain(v.result);return v;
}
async function confirmSharedKill(a:Observer,b:Observer,id:string,room:number){
 // A kill is accepted only after both independent clients observe zero HP or the next room.
 // Absence alone never counts as a kill while the same room is active.
 await expect.poll(()=>[a(),b()].every(v=>!!v?.dungeon&&(v.dungeon.room>room||(v.dungeon.room===room&&v.mobs.find(m=>m.id===id)?.hp===0))),{timeout:5000}).toBe(true);
 console.log('UGW04_SHARED_KILL '+JSON.stringify({id,room,roomA:a()?.dungeon?.room,roomB:b()?.dungeon?.room}));
}
async function fightShared(a:Page,b:Page,va:Observer,vb:Observer,id:string,room:number,maxAttacks:number){
 for(let i=0;i<maxAttacks;i++){
  const active=i%2?vb:va,peer=i%2?va:vb;
  // Never choose another strike using a stale HP view from the other browser.
  await expect.poll(()=>{const av=active(),pv=peer(),hp=av?.mobs.find(m=>m.id===id)?.hp;return av?.dungeon?.room===room&&pv?.dungeon?.room===room&&typeof hp==='number'&&hp>0&&pv.mobs.find(m=>m.id===id)?.hp===hp;},{timeout:5000}).toBe(true);
  const v=await attack(i%2?b:a,active,id),hp=v.mobs.find(m=>m.id===id)?.hp;
  if(v.result==='KILLED'){
   expect(hp).toBe(0);await confirmSharedKill(va,vb,id,room);return;
  }
  expect(hp).toBeGreaterThan(0);
  await expect.poll(()=>peer()?.mobs.find(m=>m.id===id)?.hp,{timeout:5000}).toBe(hp);
 }
 throw Error(`Shared target ${id} not killed within ${maxAttacks} real attacks`);
}
async function safeHud(p:Page){
 const canvas=await root(p).locator('canvas').boundingBox(),bar=await p.locator('.ugwCombatKeys').boundingBox();
 expect(canvas&&bar).toBeTruthy();expect(canvas!.y+canvas!.height).toBeLessThanOrEqual(bar!.y+1);expect(await p.locator('.ugwCombatHud').evaluate(e=>getComputedStyle(e).pointerEvents)).toBe('none');
}
test('UGW04.2: NPC quest, merchant, shared dungeon, boss dodge, reconnect and asset conservation',async({page,browser},info)=>{
 test.skip(process.env.ER_UNIFIED_WORLD!=='1'||process.env.ER_OPEN_WORLD_COMBAT!=='1'||process.env.ER_INTERACTIVE_WORLD!=='1','Requires isolated interactive flags');
 test.setTimeout(180000);
 const mode=combatBenchmarkMode(info.config.metadata.ugwRecordingMode);
 console.log('UGW05_COMBAT_MODE '+JSON.stringify({recording:mode.recording}));
 const context=await browser.newContext({baseURL:origin,viewport:{width:1280,height:800},...(mode.recording?{recordVideo:{dir:info.outputPath('second-player'),size:{width:960,height:600}}}:{})});
 try{
  const b=await context.newPage(),va=observe(page),vb=observe(b);let leaseA='',leaseB='';
  page.on('response',async r=>{if(r.ok()&&r.url().endsWith('/api/world/join'))leaseA=(await r.json()).lease;});
  b.on('response',async r=>{if(r.ok()&&r.url().endsWith('/api/world/join'))leaseB=(await r.json()).lease;});
  const ids=[await enter(page,mode.users[0],mode.names[0],'bow'),await enter(b,mode.users[1],mode.names[1],'crossbow')];
  await expect.poll(()=>!!leaseA&&!!leaseB&&!!va()&&!!vb()).toBe(true);await safeHud(page);await safeHud(b);
  const resourcesBefore=await browserResources(browser);
  const denied=await page.request.post(api+'/interact',{headers:{origin},data:{lease:leaseA,landmark:'warden',verb:'accept'}});expect(denied.status()).toBe(409);
  expect((await b.request.post(api+'/interact',{headers:{origin},data:{lease:leaseA,landmark:'warden',verb:'open'}})).status()).toBe(404);
  await npc(page,670,650);await page.getByRole('button',{name:'Túi đồ & trang bị',exact:true}).click();
  const alternate=page.getByTestId('gear-row').filter({hasText:'Nỏ'});await alternate.getByRole('button',{name:'Trang bị',exact:true}).click();await expect(alternate.getByRole('button',{name:'Tháo',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Túi đồ & Shop · Close',exact:true}).click();
  await npc(page,670,650);await interactUi(page,'refresh-loadout',()=>page.getByRole('button',{name:'Đồng bộ trang bị',exact:true}).click());
  await expect(surface(page)).toHaveAttribute('data-combat-weapon','crossbow');await page.getByRole('button',{name:'Close merchant'}).click();
  const before=await assets(ids);
  await npc(page,800,505);await interactUi(page,'accept',()=>page.getByRole('button',{name:'Nhận nhiệm vụ',exact:true}).click());await expect(surface(page)).toHaveAttribute('data-npc-quest','active');await page.getByRole('button',{name:'Close NPC'}).click();
  await walk(page,800,930);await expect.poll(()=>va()?.mobs.some(m=>m.hp>0&&m.state==='windup')??false,{timeout:8000}).toBe(true);
  const target=va()!.mobs.find(m=>m.hp>0&&m.state==='windup')!.id;
  for(let i=0;i<8&&va()?.mobs.find(m=>m.id===target)?.hp;i++)await attack(page,va,target);
  await expect.poll(()=>va()?.drops.length??0).toBeGreaterThan(0);const drop=va()!.drops[0];await walk(page,drop.x,drop.y,40);await stage(page).focus();await page.keyboard.press('f');await expect(surface(page)).toHaveAttribute('data-npc-quest','ready');
  await walk(page,800,650);await npc(page,800,505);await interactUi(page,'turn-in',()=>page.getByRole('button',{name:'Hoàn thành',exact:true}).click());await expect(surface(page)).toHaveAttribute('data-npc-quest','completed');await page.getByRole('button',{name:'Close NPC'}).click();
  await npc(page,800,850);await interactUi(page,'enter-dungeon',()=>page.getByRole('button',{name:'Vào phó bản chung'}).click());await expect(region(page)).toHaveAttribute('data-world','dungeon');await expect(surface(page)).toHaveAttribute('data-world-peers','0');expect(vb()?.dungeon).toBeUndefined();
  await npc(b,800,850);await interactUi(b,'enter-dungeon',()=>b.getByRole('button',{name:'Vào phó bản chung'}).click());await expect(region(b)).toHaveAttribute('data-world','dungeon');await expect(surface(page)).toHaveAttribute('data-world-peers','1');await expect.poll(()=>va()?.epoch===vb()?.epoch).toBe(true);
  await walk(page,790,960);await walk(b,820,960);
  for(const room of [1,2]){
   await expect(surface(page)).toHaveAttribute('data-dungeon-room',String(room));await expect(surface(b)).toHaveAttribute('data-dungeon-room',String(room));
   const mobs=va()!.mobs.filter(m=>m.hp>0).map(m=>m.id);expect(mobs.length).toBe(2);
   for(const id of mobs)await fightShared(page,b,va,vb,id,room,10);
   await expect(surface(page)).toHaveAttribute('data-dungeon-room',String(room+1),{timeout:10000});
  }
  await walk(page,790,1000,22);await walk(b,820,1000,22);
  await expect.poll(()=>va()?.mobs.some(m=>m.boss&&m.hazard)??false,{timeout:10000}).toBe(true);
  await expect.poll(async()=>{const h=va()?.mobs.find(m=>m.boss)?.hazard,p=await attrs(page);return !!h&&h.remainingMs>1200&&Math.hypot(p.x-h.x,p.y-h.y)<h.radius-8&&Number(await surface(page).getAttribute('data-boss-hazards'))>0;},{timeout:15000,intervals:[50,100,200]}).toBe(true);
  const frameSamples=async(p:Page)=>p.evaluate(()=>new Promise<{count:number;p50:number|null;p95:number|null}>(resolve=>{
   const samples:number[]=[];let previous=0,done=false;
   const finish=()=>{if(done)return;done=true;const a=samples.sort((x,y)=>x-y);resolve({count:a.length,p50:a[Math.floor(a.length*.5)]??null,p95:a[Math.floor(a.length*.95)]??null});};
   const tick=(t:number)=>{if(done)return;if(previous)samples.push(t-previous);previous=t;if(samples.length>=90)finish();else requestAnimationFrame(tick);};requestAnimationFrame(tick);setTimeout(finish,5000);
  }));
  const combatCadence=Promise.all([frameSamples(page),frameSamples(b)]);
  const warning=va()!.mobs.find(m=>m.boss&&m.hazard)!.hazard!,at=await attrs(page);
  expect(Math.hypot(at.x-warning.x,at.y-warning.y)).toBeLessThan(warning.radius);
  const beforeDodge=va()!.hp;const otherBefore=vb()!.hp,otherAt=await attrs(b);
  expect(Math.hypot(otherAt.x-warning.x,otherAt.y-warning.y)).toBeLessThan(warning.radius);
  // Escape laterally inside the hostile area, not by crossing into the sanctuary.
  const escapeX=warning.x+(at.x>=warning.x?1:-1)*(warning.radius+55);
  await stage(page).focus();await page.keyboard.down(escapeX>at.x?'d':'a');
  try{await expect.poll(async()=>Math.abs((await attrs(page)).x-warning.x),{timeout:Math.max(500,warning.remainingMs-100),intervals:[50,100]}).toBeGreaterThan(warning.radius+4);}finally{await page.keyboard.up(escapeX>at.x?'d':'a');}
  await page.screenshot({path:info.outputPath('boss-dodge.png')});
  await expect.poll(()=>!va()?.mobs.find(m=>m.boss)?.hazard,{timeout:6000}).toBe(true);expect(va()!.hp).toBe(beforeDodge);
  expect((await attrs(page)).y).toBeGreaterThanOrEqual(900);
  await expect.poll(()=>vb()?.hp??9999,{timeout:3000}).toBeLessThan(otherBefore);
  await b.screenshot({path:info.outputPath('second-player-boss.png')});
  const cadence=await combatCadence;
  expect(cadence.every(c=>c.count>0&&c.p50!==null&&c.p95!==null)).toBe(true);
  const combatFps=[Number(await surface(page).getAttribute('data-fps')),Number(await surface(b).getAttribute('data-fps'))];
  const render=[await root(page).locator('canvas').getAttribute('data-ugw05-render'),await root(b).locator('canvas').getAttribute('data-ugw05-render')].map(s=>s?JSON.parse(s):null);
  expect(render.every(r=>r&&r.count>0&&Number.isFinite(r.fps)&&r.fps>0&&Number.isFinite(r.p95))).toBe(true);
  console.log('UGW05_POST_RENDER '+JSON.stringify(render));
  const work=[await root(page).locator('canvas').getAttribute('data-ugw05-work'),await root(b).locator('canvas').getAttribute('data-ugw05-work')].map(s=>s?JSON.parse(s):null);
  const phases=['worldCamera','combat','peers','labels','localPose','environment','report','render'];
  expect(work.every(w=>w&&w.windowFrames>0&&phases.every(k=>w.phases?.[k]?.count>0&&Number.isFinite(w.phases[k].p95)))).toBe(true);
  console.log('UGW05_FRAME_WORK '+JSON.stringify(work));
  const pacing=[await root(page).locator('canvas').getAttribute('data-ugw05-pacing'),await root(b).locator('canvas').getAttribute('data-ugw05-pacing')].map(s=>s?JSON.parse(s):null);
  expect(pacing.every(p=>p&&p.callbacks>0&&p.steps>0&&p.callbacks===p.steps+p.skipped&&p.stepSamples===p.steps&&Number.isFinite(p.stepP95)&&Number.isFinite(p.callbackP95))).toBe(true);
  console.log('UGW05_PACING '+JSON.stringify(pacing));
  expect(combatFps.every(n=>Number.isFinite(n)&&n>0)).toBe(true);
  const epoch=va()!.epoch,retired=leaseA;const renewed=page.waitForResponse(r=>r.ok()&&r.url().endsWith('/api/world/join'),{timeout:15000});
  expect((await page.request.post(api+'/leave',{headers:{origin},data:{lease:retired}})).status()).toBe(200);
  const joined=await (await renewed).json();expect(joined.lease).not.toBe(retired);expect(joined.combat.epoch).toBe(epoch);expect(joined.combat.dungeon.room).toBe(3);expect(joined.combat.fieldQuest.state).toBe('completed');
  await expect(surface(page)).toHaveAttribute('data-world-connection','online');
  expect((await page.request.post(api+'/interact',{headers:{origin},data:{lease:retired,landmark:'gate',verb:'open'}})).status()).toBe(404);
  const boss='d3-moss';await walk(page,800,970);
  await attack(page,va,boss);await attack(b,vb,boss);
  await expect.poll(()=>Math.max(va()?.attackMs??9999,va()?.skillMs??9999)).toBe(0);
  await stage(page).focus();const [skill]=await Promise.all([page.waitForResponse(r=>r.ok()&&r.url().endsWith('/api/world/input')&&r.request().postDataJSON()?.action?.kind==='skill',{timeout:8000}),page.keyboard.press('2'),expect.poll(async()=>Number(await surface(page).getAttribute('data-combat-skill-effects')),{timeout:6000,intervals:[50,100]}).toBeGreaterThan(0)]);
  const cast=await va.read(skill);expect(cast?.events.some(e=>e.kind==='skill'&&e.actor===cast.selfId&&e.target===boss)).toBe(true);
  if(cast?.result==='KILLED'){expect(cast.mobs.find(m=>m.id===boss)?.hp).toBe(0);await confirmSharedKill(va,vb,boss,3);}
  else await fightShared(page,b,va,vb,boss,3,12);
  await expect(surface(page)).toHaveAttribute('data-dungeon-status','cleared',{timeout:8000});await expect(surface(b)).toHaveAttribute('data-dungeon-status','cleared',{timeout:8000});
  for(const p of [page,b]){await safeHud(p);await expect(root(p).locator('canvas')).toHaveCount(1);await expect(surface(p)).toHaveAttribute('data-combat-ore','0');}
  await page.screenshot({path:info.outputPath('dungeon-cleared.png')});
  await b.screenshot({path:info.outputPath('second-player-cleared.png')});
  for(const p of [page,b]){await npc(p,800,850);await interactUi(p,'exit-dungeon',()=>p.getByRole('button',{name:'Rời phó bản chung'}).click());await expect(region(p)).toHaveAttribute('data-world','sanctuary');}
  await expect(surface(page)).toHaveAttribute('data-combat-ore','1');
  await expect(surface(page)).toHaveAttribute('data-npc-quest','completed');
  expect(await assets(ids)).toEqual(before);
  console.log('UGW042_BROWSER '+JSON.stringify({browserRaf:cadence,packetsA:va.counts(),packetsB:vb.counts(),combatFps,conservation:true,recording:mode.recording}));
  const resourcesAfter=await browserResources(browser),resourceBaseline=new Map(resourcesBefore.processes.map(p=>[p.id,p]));
  const elapsedSeconds=(resourcesAfter.at-resourcesBefore.at)/1000;
  const matched=resourcesAfter.processes.filter(p=>resourceBaseline.has(p.id));
  const cpuSeconds=matched.reduce((sum,p)=>sum+Math.max(0,p.cpuSeconds-resourceBaseline.get(p.id)!.cpuSeconds),0);
  const rss=resourcesAfter.processes.filter(p=>p.rssKiB!==null);
  console.log('UGW05_BROWSER_RESOURCES '+JSON.stringify({elapsedSeconds,matched:matched.length,totalProcesses:resourcesAfter.processes.length,cpuSeconds,corePercent:100*cpuSeconds/Math.max(.001,elapsedSeconds),rssMiB:rss.length?rss.reduce((sum,p)=>sum+p.rssKiB!,0)/1024:null,rssSamples:rss.length,scope:'Chromium matched processes only; RSS may double-count shared pages'}));
 }finally{await context.close();}
});
