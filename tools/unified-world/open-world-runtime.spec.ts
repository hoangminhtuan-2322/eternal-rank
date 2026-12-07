import {test,expect,type Page} from '@playwright/test';
import {createBrowserActor,openBrowserFixtureDb,useBrowserActor} from '../../tests/browser/actor-fixture.ts';
import type {CombatView} from '../../packages/game-core/src/open-world-combat.ts';
import {VIEW} from '../../packages/game-core/src/exploration.ts';
const root=(p:Page)=>p.locator('[data-unified-world=true]');
const stage=(p:Page)=>p.getByRole('region',{name:'Thế giới tương tác',exact:true});
const surface=(p:Page)=>stage(p).locator('[data-scene]');
function observe(p:Page){
 let latest:CombatView|undefined;
 p.on('response',async r=>{
  if(!r.ok()||!r.url().endsWith('/api/world/input'))return;
  try{const data=await r.json();if(data?.combat)latest=data.combat;}catch{/* Interrupted response is not evidence. */}
 });
 return ()=>latest;
}
async function enter(p:Page,username:string,name:string){
 const db=openBrowserFixtureDb();try{await useBrowserActor(p,await createBrowserActor(db,username,name,'ranger'));}finally{await db.end();}
 await p.addInitScript(()=>localStorage.setItem('er.graphics.v1',JSON.stringify({fps:30,quality:'low',reduced:false})));
 await p.goto('/');
 await expect(surface(p)).toHaveAttribute('data-world-connection','online',{timeout:20000});
 await expect(surface(p)).toHaveAttribute('data-combat-enabled','true',{timeout:10000});
 await expect(surface(p)).toHaveAttribute('data-scene','ready',{timeout:20000});
 await expect(root(p).locator('canvas')).toHaveCount(1);
}
async function intoWilds(p:Page){
 await stage(p).focus();await p.keyboard.down('s');
 try{await expect.poll(async()=>Number(await surface(p).getAttribute('data-authoritative-y')),{timeout:8000}).toBeGreaterThan(914);}
 finally{await p.keyboard.up('s');}
}
async function action(p:Page,kind:string,invoke:()=>Promise<void>){
 const response=p.waitForResponse(r=>r.url().endsWith('/api/world/input')&&r.request().postDataJSON()?.action?.kind===kind,{timeout:8000});
 await invoke();const r=await response;expect(r.status()).toBe(200);
 const data=await r.json();return {target:r.request().postDataJSON().action.target,combat:data.combat as CombatView};
}
test('UGW03 shared wilds: actual mouse and skill actions, cooperative damage and exclusive loot',async({page,browser},info)=>{
 test.skip(process.env.ER_OPEN_WORLD_COMBAT!=='1'||process.env.ER_UNIFIED_WORLD!=='1','Requires explicitly enabled isolated combat world');
 const context=await browser.newContext({baseURL:'http://localhost:5173',viewport:{width:1280,height:800},recordVideo:{dir:info.outputPath('second-player'),size:{width:960,height:600}}});
 try{
  const b=await context.newPage(),viewA=observe(page),viewB=observe(b);
  await enter(page,'browser_ugw03_a','Hunter A');await enter(b,'browser_ugw03_b','Hunter B');
  await expect(surface(page)).toHaveAttribute('data-world-peers','1',{timeout:15000});
  await expect.poll(()=>!!viewA()&&!!viewB()).toBe(true);
  const safe=await action(page,'attack',()=>page.keyboard.press('1'));expect(safe.combat.result).toBe('SAFE_ZONE');
  await intoWilds(page);await intoWilds(b);
  await expect.poll(()=>viewA()?.mobs.some(m=>m.hp>0&&m.state==='windup')??false,{timeout:8000}).toBe(true);
  // Choose a live nearby monster which is holding position while attacking.
  const target=viewA()!.mobs.filter(m=>m.hp>0&&m.state==='windup').sort((a,b)=>a.id.localeCompare(b.id))[0];
  expect(target).toBeTruthy();
  async function click(p:Page,get:()=>CombatView|undefined){
   const m=get()?.mobs.find(m=>m.id===target.id&&m.hp>0);if(!m)throw Error('Target missing');
   const rect=await root(p).locator('canvas').boundingBox();if(!rect)throw Error('Missing canvas');
   const x=Number(await surface(p).getAttribute('data-camera-x')),y=Number(await surface(p).getAttribute('data-camera-y'));
   await p.mouse.click(rect.x+(m.x-x)*rect.width/VIEW.width,rect.y+(m.y-y-28)*rect.height/VIEW.height);
  }
  const first=await action(page,'attack',()=>click(page,viewA));expect(first.target).toBe(target.id);expect(first.combat.result).toBe('HIT');
  await expect.poll(()=>viewB()?.mobs.find(m=>m.id===target.id)?.hp,{timeout:8000}).toBeLessThan(target.hp);
  const second=await action(b,'attack',()=>click(b,viewB));expect(second.target).toBe(target.id);expect(['HIT','KILLED']).toContain(second.combat.result);
  // Continue attacks via the selected target, using only real HUD/input controls.
  for(let i=0;i<12&&viewA()?.mobs.find(m=>m.id===target.id)?.hp;i++){
   const p=i%2?b:page,get=i%2?viewB:viewA;
   await expect.poll(()=>get()?.attackMs??9999,{timeout:5000}).toBe(0);
   const skill=i<2;
   const result=await action(p,skill?'skill':'attack',()=>p.keyboard.press(skill?'2':'1'));
   expect(result.target).toBe(target.id);expect(['HIT','KILLED']).toContain(result.combat.result);
  }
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
  const collected=await action(owner,'pickup',()=>owner.keyboard.press('f'));expect(collected.target).toBe(drop.id);expect(collected.combat.result).toBe('PICKED_UP');expect(collected.combat.ore).toBe(1);
  await expect(root(owner).locator('canvas')).toHaveCount(1);
  await expect(surface(owner)).toHaveAttribute('data-combat-ore','1');
  await owner.screenshot({path:info.outputPath('shared-wilds-loot.png')});
  await b.screenshot({path:info.outputPath('second-player-world.png')});
 }finally{await context.close();}
});
