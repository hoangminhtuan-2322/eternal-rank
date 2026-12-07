import {test,expect,type Page} from '@playwright/test';
import {createBrowserActor,openBrowserFixtureDb,useBrowserActor} from '../../tests/browser/actor-fixture.ts';
const root=(page:Page)=>page.locator('[data-unified-world=true]');
const stage=(page:Page)=>page.getByRole('region',{name:'Thế giới tương tác',exact:true});
const world=(page:Page)=>stage(page).locator('[data-scene]');
async function openWorld(page:Page,username='browser_ugw',name='UGW Keeper'){
 const db=openBrowserFixtureDb();
 try{await useBrowserActor(page,await createBrowserActor(db,username,name,'berserker'));}finally{await db.end();}
 await page.addInitScript(()=>localStorage.setItem('er.graphics.v1',JSON.stringify({fps:30,quality:'low',reduced:false})));
 await page.goto('/');
 await expect(world(page)).toHaveAttribute('data-scene','ready',{timeout:20000});
 await expect(root(page).locator('canvas')).toHaveCount(1);
 if(process.env.ER_UNIFIED_WORLD==='1')await expect(world(page)).toHaveAttribute('data-world-connection','online',{timeout:20000});
}
async function travelY(page:Page,key:'w'|'s',goal:number){
 await stage(page).focus();
 await page.keyboard.down(key);
 try{await expect.poll(async()=>Number(await world(page).getAttribute('data-y')),{timeout:7000})[key==='w'?'toBeLessThan':'toBeGreaterThan'](goal);}
 finally{await page.keyboard.up(key);}
}
test('UGW login gate has no world canvas and no legacy scrolling page',async({page})=>{
 await page.goto('/');
 await expect(page.getByRole('dialog',{name:'Tài khoản'})).toBeVisible();
 await expect(root(page).locator('canvas')).toHaveCount(0);
 await expect(root(page).locator('.gameGroup')).toHaveCount(0);
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollHeight<=window.innerHeight+1)).toBe(true);
});
test('UGW one viewport: NPC proximity, modal input isolation and server battle zone',async({page},info)=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await openWorld(page);
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollHeight<=window.innerHeight+1)).toBe(true);
 await stage(page).focus();await page.keyboard.press('e');await expect(page.getByRole('dialog')).toHaveCount(0);
 await travelY(page,'w',560);
 await expect(root(page).getByRole('button',{name:/Tương tác.*Người giữ nhiệm vụ/})).toBeVisible();
 await page.keyboard.press('e');const journal=page.getByRole('dialog',{name:'Nhiệm vụ',exact:true});await expect(journal).toBeVisible();
 await expect(root(page).locator('canvas')).toHaveCount(1);
 // Let the last release / motion reset be reflected in telemetry before testing modal isolation.
 if(process.env.ER_UNIFIED_WORLD==='1')await expect.poll(async()=>Number(await world(page).getAttribute('data-authoritative-speed')),{timeout:8000}).toBeLessThan(4);
 await page.waitForTimeout(400);
 const before=Number(await world(page).getAttribute('data-y'));await page.keyboard.down('s');
 try{await page.waitForTimeout(350);const after=Number(await world(page).getAttribute('data-y'));expect(Math.abs(after-before)).toBeLessThan(1);}
 finally{await page.keyboard.up('s');}
 await page.keyboard.press('Escape');await expect(journal).not.toBeVisible();
 await page.screenshot({path:info.outputPath('sanctuary-hud.png')});
 await travelY(page,'s',805);
 await expect(root(page).getByRole('button',{name:/Tương tác.*Cổng săn quái/})).toBeVisible();
 await page.keyboard.press('e');const gate=page.getByRole('dialog',{name:'Cổng phiêu lưu',exact:true});await expect(gate).toBeVisible();
 await gate.getByRole('button',{name:'Đi vào vùng săn quái / phó bản'}).click();
 const battle=root(page).getByRole('region',{name:'Vùng chiến đấu',exact:true});
 await expect(battle).toBeVisible();await expect(stage(page)).toHaveCount(0);
 const start=battle.getByRole('button',{name:'Vào bản đồ chiến đấu'});await expect(start).toBeEnabled({timeout:15000});
 const started=page.waitForResponse(r=>r.url().endsWith('/api/progression/battle/start')&&r.request().method()==='POST');
 await start.click();expect((await started).status()).toBeLessThan(300);
 await expect(battle.getByTestId('spatial-canvas')).toHaveAttribute('data-ready','ready',{timeout:20000});
 await expect(root(page).locator('canvas')).toHaveCount(1);
 await expect(battle.getByRole('button',{name:'Về thánh địa'})).toBeDisabled();
 await page.screenshot({path:info.outputPath('combat-hud.png')});
 const leave=battle.getByRole('button',{name:'Thoát trận bản đồ'});
 if(await leave.isEnabled())await leave.click();
 const back=battle.getByRole('button',{name:'Về thánh địa'});await expect(back).toBeEnabled({timeout:15000});await back.click();
 await expect(world(page)).toHaveAttribute('data-scene','ready',{timeout:20000});await expect(root(page).locator('canvas')).toHaveCount(1);
 if(process.env.ER_UNIFIED_WORLD==='1')await expect(world(page)).toHaveAttribute('data-world-connection','online',{timeout:20000});
 else await expect.poll(async()=>Number(await world(page).getAttribute('data-y'))).toBeGreaterThan(780);
 expect(errors).toEqual([]);
});

test('UGW02 two authenticated browsers see each other move and reconnect',async({page,browser},info)=>{
 test.skip(process.env.ER_UNIFIED_WORLD!=='1','Requires explicit isolated world opt-in');
 const second=await browser.newContext({baseURL:'http://localhost:5173',viewport:{width:1280,height:800}});
 try{
  const b=await second.newPage();
  const packets={full:0,delta:0};let acceptedA:Record<string,unknown>|undefined,acceptedB:Record<string,unknown>|undefined;
  const observe=(p:Page,isA:boolean)=>p.on('response',async r=>{
   if(!r.ok()||!r.url().endsWith('/api/world/input'))return;
   try{const body=await r.json();const input=r.request().postDataJSON();if(!Array.isArray(body)||!input)return;if(body.length===5)packets.full++;else if(body.length===7&&body[0]===2)packets.delta++;else return;
    if(isA)acceptedA=input;else acceptedB=input;
   }catch{/* A closed or interrupted request is not evidence. */}
  });
  observe(page,true);observe(b,false);
  await openWorld(page,'browser_ugw_a','World A');
  await openWorld(b,'browser_ugw_b','World B');
  for(const p of [page,b]){
   await expect(world(p)).toHaveAttribute('data-world-connection','online',{timeout:20000});
   await expect(world(p)).toHaveAttribute('data-world-peers','1',{timeout:15000});
   await expect(world(p)).toHaveAttribute('data-rendered-peers','1',{timeout:15000});
   await expect(root(p).locator('canvas')).toHaveCount(1);
  }
  await expect.poll(()=>packets.full,{timeout:10000}).toBeGreaterThan(0);
  await expect.poll(()=>packets.delta,{timeout:10000}).toBeGreaterThan(0);
  await expect.poll(()=>!!acceptedA&&!!acceptedB,{timeout:10000}).toBe(true);
  const origin='http://localhost:5173',endpoint='http://localhost:3001/api/world/input';
  const capturedA={...acceptedA!};
  // No token or lease is printed. Exercise actual cookie/Origin authorization through the API.
  expect((await b.request.post(endpoint,{headers:{origin},data:capturedA})).status()).toBe(404);
  expect((await page.request.post(endpoint,{headers:{origin:'https://invalid.example'},data:capturedA})).status()).toBe(403);
  expect((await page.request.post(endpoint,{headers:{origin},data:{...capturedA,x:99999}})).status()).toBe(400);
  expect((await page.request.post(endpoint,{headers:{origin},data:capturedA})).status()).toBe(409);
  const mark=(p:Page)=>root(p).locator('.ugwMinimap svg circle[fill="#a8ddff"]');
  await expect(mark(b)).toHaveCount(1);
  const initial=Number(await mark(b).getAttribute('cx'));
  await stage(page).focus();await page.keyboard.down('d');
  try{await expect.poll(async()=>Number(await mark(b).getAttribute('cx')),{timeout:8000}).toBeGreaterThan(initial+45);}
  finally{await page.keyboard.up('d');}
  await b.screenshot({path:info.outputPath('two-real-players.png')});
  await second.setOffline(true);
  await expect(world(page)).toHaveAttribute('data-world-peers','0',{timeout:12000});
  await expect(world(page)).toHaveAttribute('data-rendered-peers','0',{timeout:12000});
  await second.setOffline(false);
  await expect(world(b)).toHaveAttribute('data-world-connection','online',{timeout:20000});
  await expect(world(page)).toHaveAttribute('data-world-peers','1',{timeout:15000});
  await expect(world(b)).toHaveAttribute('data-rendered-peers','1',{timeout:15000});
  // Verify authenticated logout removes real presence, not merely client graphics.
  expect((await b.request.post('http://localhost:3001/api/logout',{headers:{origin},data:{}})).status()).toBe(200);
  await expect(world(page)).toHaveAttribute('data-world-peers','0',{timeout:10000});
  await expect(world(page)).toHaveAttribute('data-rendered-peers','0',{timeout:10000});
  console.log('UGW_BROWSER_PACKET_COUNTS '+JSON.stringify(packets));
 }finally{await second.close();}
});
