import {test,expect,type Page} from '@playwright/test';
import {createBrowserActor,openBrowserFixtureDb,useBrowserActor} from '../../tests/browser/actor-fixture.ts';
import {decodeCombat} from '../../packages/game-core/src/combat-delta.ts';
import type {CombatView} from '../../packages/game-core/src/open-world-combat.ts';
import {VIEW} from '../../packages/game-core/src/exploration.ts';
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
async function enter(p:Page,username:string,name:string,weapon:'crossbow'|'bow'){
 const db=openBrowserFixtureDb();try{
  const actor=await createBrowserActor(db,username,name,'ranger');
  await db.query("INSERT INTO er.progression(character_id) VALUES($1) ON CONFLICT DO NOTHING",[actor.id]);
  await db.query("INSERT INTO er.inventory_gear(character_id,item_id,slot,equipped) VALUES($1,'armor_0','armor',true)",[actor.id]);
  await db.query("INSERT INTO er.inventory_gear(character_id,item_id,slot,equipped) VALUES($1,$2,'weapon',true)",[actor.id,weapon+'_0']);
  await useBrowserActor(p,actor);
 }finally{await db.end();}
 await p.addInitScript(()=>localStorage.setItem('er.graphics.v1',JSON.stringify({fps:30,quality:'low',reduced:false})));
 await p.goto('/');
 await expect(surface(p)).toHaveAttribute('data-world-connection','online',{timeout:20000});
 await expect(surface(p)).toHaveAttribute('data-combat-enabled','true',{timeout:10000});
 await expect(surface(p)).toHaveAttribute('data-scene','ready',{timeout:20000});
 await expect(root(p).locator('canvas')).toHaveCount(1);
 const canvas=await root(p).locator('canvas').boundingBox(),hotbar=await p.locator('.ugwCombatKeys').boundingBox(),menu=await p.locator('.ugwMenu').boundingBox();
 expect(canvas&&hotbar&&menu).toBeTruthy();expect(canvas!.y+canvas!.height).toBeLessThanOrEqual(hotbar!.y+1);expect(hotbar!.y+hotbar!.height).toBeLessThanOrEqual(menu!.y+1);
 expect(await p.locator('.ugwCombatHud').evaluate(el=>getComputedStyle(el).pointerEvents)).toBe('none');
}
async function intoWilds(p:Page){
 await stage(p).focus();await p.keyboard.down('s');
 try{await expect.poll(async()=>Number(await surface(p).getAttribute('data-authoritative-y')),{timeout:8000}).toBeGreaterThan(914);}
 finally{await p.keyboard.up('s');}
}
async function action(p:Page,probe:ReturnType<typeof observe>,kind:string,invoke:()=>Promise<void>){
 const [r]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/api/world/input')&&r.request().postDataJSON()?.action?.kind===kind,{timeout:8000}),invoke()]);expect(r.status()).toBe(200);
 const combat=await probe.read(r);if(!combat)throw Error('Missing combat response');return {target:r.request().postDataJSON().action.target,combat,input:r.request().postDataJSON() as Record<string,unknown>};
}
test('UGW03 shared wilds: actual mouse and skill actions, cooperative damage and exclusive loot',async({page,browser},info)=>{
 test.skip(process.env.ER_OPEN_WORLD_COMBAT!=='1'||process.env.ER_UNIFIED_WORLD!=='1','Requires explicitly enabled isolated combat world');
 const context=await browser.newContext({baseURL:'http://localhost:5173',viewport:{width:1280,height:800},recordVideo:{dir:info.outputPath('second-player'),size:{width:960,height:600}}});
 try{
  const b=await context.newPage(),viewA=observe(page),viewB=observe(b);
  await enter(page,'browser_ugw03_a','Hunter A','crossbow');await enter(b,'browser_ugw03_b','Hunter B','bow');
  await expect(surface(page)).toHaveAttribute('data-world-peers','1',{timeout:15000});
  await expect.poll(()=>!!viewA()&&!!viewB()).toBe(true);
  expect(viewA()!.weapon).toBe('crossbow');expect(viewB()!.weapon).toBe('bow');for(const get of [viewA,viewB])expect(get()!.maxHp).toBe(112);
  const safe=await action(page,viewA,'attack',()=>page.keyboard.press('1'));expect(safe.combat.result).toBe('SAFE_ZONE');
  await intoWilds(page);await intoWilds(b);
  let tabActions=0;const countAction=(req:import('@playwright/test').Request)=>{if(req.url().endsWith('/api/world/input')&&req.postDataJSON()?.action)tabActions++;};
  page.on('request',countAction);
  try{await stage(page).focus();const before=viewA.counts().full+viewA.counts().deltas;
   const previous=await surface(page).getAttribute('data-selected-target');
   const visible=JSON.parse(await surface(page).getAttribute('data-combat-targets')||'[]') as {id:string;x:number;y:number}[];
   const eligible=visible.filter(t=>t.x>=20&&t.x<=VIEW.width-20&&t.y>=20&&t.y<=VIEW.height-20);
   await page.keyboard.press('Tab');
   await expect.poll(async()=>await surface(page).getAttribute('data-selected-target')).not.toBe('');
   if(previous&&eligible.length>1)await expect.poll(async()=>await surface(page).getAttribute('data-selected-target')).not.toBe(previous);
   await expect.poll(()=>viewA.counts().full+viewA.counts().deltas).toBeGreaterThan(before+1);expect(tabActions).toBe(0);
  }finally{page.off('request',countAction);}
  await expect.poll(()=>viewA()?.mobs.some(m=>m.hp>0&&m.state==='windup')??false,{timeout:8000}).toBe(true);
  // Choose a live nearby monster which is holding position while attacking.
  const target=viewA()!.mobs.filter(m=>m.hp>0&&m.state==='windup').sort((a,b)=>a.id.localeCompare(b.id))[0];
  expect(target).toBeTruthy();
  async function click(p:Page,get:()=>CombatView|undefined){
   let point:{x:number;y:number}|undefined,lastHit='not-rendered';
   await expect.poll(async()=>{
    const m=get()?.mobs.find(m=>m.id===target.id&&m.hp>0);if(!m)return false;
    const rect=await root(p).locator('canvas').boundingBox();if(!rect)return false;
    const rendered=JSON.parse(await surface(p).getAttribute('data-combat-targets')||'[]') as {id:string;x:number;y:number}[];
    const sprite=rendered.find(m=>m.id===target.id);if(!sprite)return false;
    const x=rect.x+sprite.x*rect.width/VIEW.width,y=rect.y+sprite.y*rect.height/VIEW.height;
    const hit=await p.evaluate(({x,y})=>{const el=document.elementFromPoint(x,y);return {canvas:el?.tagName==='CANVAS',tag:el?.tagName??'outside',className:typeof el?.className==='string'?el.className:''};},{x,y});
    lastHit=hit.tag+' '+hit.className;if(hit.canvas)point={x,y};return hit.canvas;
   },{timeout:5000}).toBe(true).catch(e=>{throw Error('Actual sprite click blocked by '+lastHit,{cause:e});});
   if(!point)throw Error('No unobstructed rendered target');
   await p.mouse.click(point.x,point.y);
  }
  const first=await action(page,viewA,'attack',()=>click(page,viewA));expect(first.target).toBe(target.id);expect(first.combat.result).toBe('HIT');
  await expect.poll(()=>viewB()?.mobs.find(m=>m.id===target.id)?.hp,{timeout:8000}).toBeLessThan(target.hp);
  await expect.poll(()=>viewB()?.mobs.find(m=>m.id===target.id)?.hp,{timeout:5000}).toBe(first.combat.mobs.find(m=>m.id===target.id)?.hp);
  const second=await action(b,viewB,'attack',()=>click(b,viewB));expect(second.target).toBe(target.id);expect(['HIT','KILLED']).toContain(second.combat.result);
  expect(second.combat.result).toBe('HIT');
  let skillConfirmed=false;
  // Continue attacks via the selected target, using only real HUD/input controls.
  for(let i=0;i<12;i++){
   if(!viewA()?.mobs.find(m=>m.id===target.id)?.hp||!viewB()?.mobs.find(m=>m.id===target.id)?.hp)break;
   const p=i%2?b:page,get=i%2?viewB:viewA;
   await expect.poll(()=>get()?.attackMs??9999,{timeout:5000}).toBe(0);
   const skill=i<2;
   const invoke=()=>action(p,get,skill?'skill':'attack',()=>p.keyboard.press(skill?'2':'1'));
   const result=skill?(await Promise.all([invoke(),expect.poll(async()=>Number(await surface(p).getAttribute('data-combat-skill-effects')),{timeout:6000,intervals:[50,100]}).toBeGreaterThan(0)]))[0]:await invoke();
   expect(result.target).toBe(target.id);expect(['HIT','KILLED']).toContain(result.combat.result);
   if(skill){expect(result.combat.events.some(e=>e.kind==='skill'&&e.actor===result.combat.selfId&&e.target===target.id&&e.weapon===result.combat.weapon)).toBe(true);skillConfirmed=true;}
   if(result.combat.result==='KILLED')break;
  }
  expect(skillConfirmed).toBe(true);
  await expect.poll(()=>viewA()?.mobs.find(m=>m.id===target.id)?.hp,{timeout:5000}).toBe(0);
  await expect.poll(()=>((viewA()?.drops.length??0)+(viewB()?.drops.length??0)),{timeout:5000}).toBeGreaterThan(0);
  const owner=viewA()!.drops.length?page:b,get=owner===page?viewA:viewB,other=owner===page?viewB:viewA;
  expect(other()!.drops.length).toBe(0);
  const drop=get()!.drops[0];
  // Loot proximity is authoritative. Move using WASD toward the drop, not a test teleport.
  for(let i=0;i<4;i++){
   const x=Number(await surface(owner).getAttribute('data-authoritative-x')),y=Number(await surface(owner).getAttribute('data-authoritative-y'));
   if(Math.hypot(drop.x-x,drop.y-y)<=45)break;
   const key=Math.abs(drop.x-x)>Math.abs(drop.y-y)?(drop.x>x?'d':'a'):(drop.y>y?'s':'w');
   const attr=key==='a'||key==='d'?'data-authoritative-x':'data-authoritative-y',goal=attr.endsWith('x')?drop.x:drop.y;
   await stage(owner).focus();await owner.keyboard.down(key);
   try{await expect.poll(async()=>Math.abs(Number(await surface(owner).getAttribute(attr))-goal),{timeout:5000}).toBeLessThan(28);}
   finally{await owner.keyboard.up(key);}
  }
  const collected=await action(owner,get,'pickup',()=>owner.keyboard.press('f'));expect(collected.target).toBe(drop.id);expect(collected.combat.result).toBe('PICKED_UP');expect(collected.combat.ore).toBe(1);
  await expect(root(owner).locator('canvas')).toHaveCount(1);
  await expect(surface(owner)).toHaveAttribute('data-combat-ore','1');
  await owner.screenshot({path:info.outputPath('shared-wilds-loot.png')});
  await b.screenshot({path:info.outputPath('second-player-world.png')});
  // Replay accepted pickup and use the same lease from another account: neither may change rewards.
  const origin='http://localhost:5173',endpoint='http://localhost:3001/api/world/input';
  expect((await owner.request.post(endpoint,{headers:{origin},data:collected.input})).status()).toBe(409);
  const otherPage=owner===page?b:page;
  expect((await otherPage.request.post(endpoint,{headers:{origin},data:collected.input})).status()).toBe(404);
  // Retire the current lease through the real endpoint; next input must recover via join.
  const before=Number(await surface(owner).getAttribute('data-authoritative-y'));
  const renewed=owner.waitForResponse(r=>r.ok()&&r.url().endsWith('/api/world/join'),{timeout:12000});
  const [join,left]=await Promise.all([renewed,owner.request.post('http://localhost:3001/api/world/leave',{headers:{origin},data:{lease:collected.input.lease}})]);
  expect(left.status()).toBe(200);const joined=await join.json();expect(joined.lease).not.toBe(collected.input.lease);expect(joined.combat.ore).toBe(1);expect(joined.combat.weapon).toBe(collected.combat.weapon);
  expect((await owner.request.post(endpoint,{headers:{origin},data:collected.input})).status()).toBe(404);
  await expect(surface(owner)).toHaveAttribute('data-world-connection','online',{timeout:10000});
  await expect(surface(owner)).toHaveAttribute('data-combat-ore','1');
  // No trial ore must be credited to persistent inventory.
  const db=openBrowserFixtureDb();try{const row=(await db.query('SELECT COALESCE(sum(quantity),0) AS total FROM er.inventory_materials WHERE character_id=$1 AND item_id=$2',[joined.combat.selfId,'ore'])).rows[0];expect(Number(row.total)).toBe(0);}finally{await db.end();}
  console.log('UGW03_RECONNECT '+JSON.stringify({retainedOre:joined.combat.ore,weapon:joined.combat.weapon,priorY:before,resumedY:joined.snapshot.self.y}));
  expect(viewA.counts().deltas+viewB.counts().deltas).toBeGreaterThan(0);expect(viewA.counts().full+viewB.counts().full).toBeGreaterThan(0);
  console.log('UGW03_BROWSER_PACKETS '+JSON.stringify({a:viewA.counts(),b:viewB.counts()}));
 }finally{await context.close();}
});
