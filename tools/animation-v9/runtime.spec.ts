import {test,expect,type Page,type Locator,type TestInfo} from '@playwright/test';
import {createBrowserActor,openBrowserFixtureDb,useBrowserActor} from '../../tests/browser/actor-fixture.ts';
type Metrics={sequence:number;samples:number;fps:number;p95:number;max:number};
const world=(page:Page)=>page.locator('[data-scene]');
const match=(canvas:Locator,action:string,heading='[NSEW]+')=>expect(canvas).toHaveAttribute('data-er-atlas-frame',new RegExp('^directional-.*\\|'+heading+'/'+action+'/\\d{2}$'),{timeout:10000});
async function measure(canvas:Locator,info:TestInfo,label:string){
 await canvas.scrollIntoViewIfNeeded();await expect(canvas).toBeInViewport();
 const records:Metrics[]=[];
 for(let i=0;i<2;i++){
  const old=await canvas.getAttribute('data-er-atlas-metrics');
  await expect.poll(()=>canvas.getAttribute('data-er-atlas-metrics'),{timeout:20000}).not.toBe(old);
  const value=await canvas.getAttribute('data-er-atlas-metrics');
  if(!value)throw Error('Missing post-render telemetry');
  const m=JSON.parse(value) as Metrics;
  expect(m.samples).toBeGreaterThanOrEqual(30);expect(m.fps).toBeGreaterThan(0);
  expect(Number.isFinite(m.p95)&&m.max>=m.p95).toBe(true);records.push(m);
 }
 console.log('ER_V9_METRICS '+JSON.stringify({label,records}));
 const shot=info.outputPath(label+'.png');await canvas.screenshot({path:shot});
 await info.attach(label+'.png',{path:shot,contentType:'image/png'});
 return records.reduce((sum,x)=>sum+x.fps,0)/records.length;
}
async function ready(page:Page){await expect(world(page)).toHaveAttribute('data-scene','ready',{timeout:20000});const canvas=world(page).locator('canvas');await canvas.scrollIntoViewIfNeeded();return canvas;}
async function controls(page:Page,quality:'high'|'low',fps:'60'|'30'){
 const panel=page.getByText('Đồ họa & hiệu năng',{exact:true});
 if(!await page.getByLabel('Chất lượng',{exact:true}).isVisible())await panel.click();
 await page.getByLabel('Giảm chuyển động').uncheck();
 await page.getByLabel('Chất lượng',{exact:true}).selectOption(quality);
 await page.getByLabel('Giới hạn FPS').selectOption(fps);
 return ready(page);
}
// Independent comparisons run before movement checks so a direction failure cannot
// prevent the baseline measurement. Same class, world, FPS limit and renderer.
for(const [quality,fps,renderer] of [['high','60','webgl'],['low','30','canvas']] as const){
 test('paired '+renderer+' atlas vs painted rig timing',async({page},info)=>{
  test.setTimeout(125000);
  await page.goto('/');let canvas=await controls(page,quality,fps);
  await page.getByLabel('Chọn mẫu nhân vật').selectOption('berserker');canvas=await ready(page);
  await expect(world(page)).toHaveAttribute('data-renderer',renderer);
  await match(canvas,'idle');
  const active=await measure(canvas,info,renderer+'-atlas-'+fps);
  await page.route('**/directional-v9/manifest.json',r=>r.abort());
  await page.reload();canvas=await controls(page,quality,fps);
  await page.getByLabel('Chọn mẫu nhân vật').selectOption('berserker');canvas=await ready(page);
  await expect(world(page)).toHaveAttribute('data-renderer',renderer);
  await expect(canvas).toHaveAttribute('data-er-atlas-frame','fallback');
  const baseline=await measure(canvas,info,renderer+'-painted-fallback-'+fps);
  console.log('ER_V9_COMPARE '+JSON.stringify({renderer,limit:Number(fps),active,baseline,ratio:active/baseline}));
 });
}
test.describe('V9 gameplay evidence',()=>{
 test.use({video:{mode:'on',size:{width:960,height:600}}});
test('real atlas: all eight headings, three classes, sprint and Canvas/WebGL fallback',async({page},info)=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');let canvas=await controls(page,'high','60');
 await match(canvas,'idle');
 await expect(world(page)).toHaveAttribute('data-renderer','webgl');
 const stage=page.getByRole('region',{name:'Khu vực điều khiển nhân vật',exact:true});
 const dirs=[['S','s'],['NE','w','d'],['W','a'],['SE','s','d'],['N','w'],['SW','s','a'],['E','d'],['NW','w','a']];
 for(const [heading,...keys] of dirs){
  await page.getByRole('button',{name:'Về điểm xuất phát'}).click();canvas=await ready(page);
  await stage.focus();for(const key of keys)await page.keyboard.down(key);
  try{await match(canvas,'walk',heading);}finally{
   // Dispatch both release events in a single browser task, modelling a chord release.
   // Also release Playwright's physical key state in finally; duplicate releases are ignored.
   if(keys.length===2)await page.evaluate(keys=>{for(const key of keys)window.dispatchEvent(new KeyboardEvent('keyup',{key,code:'Key'+key.toUpperCase(),bubbles:true}));},keys);
   for(const key of keys)await page.keyboard.up(key);
  }
  await match(canvas,'idle',heading);
 }
 // A real staggered release followed by continued movement must commit the cardinal direction.
 await page.getByRole('button',{name:'Về điểm xuất phát'}).click();canvas=await ready(page);
 await stage.focus();await page.keyboard.down('w');await page.keyboard.down('d');
 try{await match(canvas,'walk','NE');await page.keyboard.up('w');await match(canvas,'walk','E');}finally{await page.keyboard.up('w');await page.keyboard.up('d');}
 await match(canvas,'idle','E');
 await stage.focus();await page.keyboard.down('Shift');await page.keyboard.down('d');
 try{await match(canvas,'run','E');await canvas.screenshot({path:info.outputPath('run-east.png')});}
 finally{await page.keyboard.up('d');await page.keyboard.up('Shift');}
 await match(canvas,'idle');
 for(const kind of ['ranger','elementalist']){
  await page.getByLabel('Chọn mẫu nhân vật').selectOption(kind);canvas=await ready(page);
  await expect(canvas).toHaveAttribute('data-er-atlas-frame',new RegExp('^directional-'+kind+'-idle-'));
 }
 canvas=await controls(page,'low','30');await match(canvas,'idle');
 await expect(world(page)).toHaveAttribute('data-renderer','canvas');
 await page.getByLabel('Giảm chuyển động').check();canvas=await ready(page);
 await expect(canvas).toHaveAttribute('data-er-atlas-frame','fallback');
 await page.getByLabel('Giảm chuyển động').uncheck();await page.getByLabel('Chọn mẫu nhân vật').selectOption('berserker');
 await page.route('**/directional-v9/manifest.json',r=>r.abort());
 await page.reload();canvas=await controls(page,'high','60');
 await expect(canvas).toHaveAttribute('data-er-atlas-frame','fallback');
 expect(errors).toEqual([]);
});
test('painted eight-way intent and planted boot displacement',async({page},info)=>{
 await page.goto('/?er-v9-art=painted');
 const canvas=await controls(page,'low','30');
 await expect(canvas).toHaveAttribute('data-er-atlas-frame','painted|S/idle');
 const stage=page.getByRole('region',{name:'Khu vực điều khiển nhân vật',exact:true});
 const dirs=[['S','s'],['SE','s','d'],['E','d'],['NE','w','d'],['N','w'],['NW','w','a'],['W','a'],['SW','s','a']];
 for(const [heading,...keys] of dirs){
  await stage.focus();for(const key of keys)await page.keyboard.down(key);
  try{await expect(canvas).toHaveAttribute('data-er-atlas-frame','painted|'+heading+'/walk',{timeout:5000});}
  finally{
   if(keys.length===2)await page.evaluate(keys=>{for(const key of keys)window.dispatchEvent(new KeyboardEvent('keyup',{key,code:'Key'+key.toUpperCase(),bubbles:true}));},keys);
   for(const key of keys)await page.keyboard.up(key);
  }
  await expect(canvas).toHaveAttribute('data-er-atlas-frame','painted|'+heading+'/idle',{timeout:5000});
 }
 await stage.focus();await page.keyboard.down('a');
 try{
  await expect(canvas).toHaveAttribute('data-er-atlas-frame','painted|W/walk');
  const first=JSON.parse((await canvas.getAttribute('data-er-foot-metrics'))||'{}').samples||0;
  await expect.poll(async()=>JSON.parse((await canvas.getAttribute('data-er-foot-metrics'))||'{}').samples||0,{timeout:5000}).toBeGreaterThanOrEqual(first+15);
 }finally{await page.keyboard.up('a');}
 await expect(canvas).toHaveAttribute('data-er-atlas-frame','painted|W/idle');
 const m=JSON.parse((await canvas.getAttribute('data-er-foot-metrics'))||'{}');
 console.log('ER_V9_FOOT '+JSON.stringify(m));
 expect(m.samples).toBeGreaterThanOrEqual(15);
 expect(Number.isFinite(m.max)&&Number.isFinite(m.mean)).toBe(true);
 // Provisional world-pixel budget, not a visual realism verdict.
 expect(m.max).toBeLessThanOrEqual(3);
 await canvas.screenshot({path:info.outputPath('painted-directional.png')});
});
test('real arena atlas: server movement, dodge, attack and unsupported skill fallback',async({page},info)=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const db=openBrowserFixtureDb();
 try{await useBrowserActor(page,await createBrowserActor(db,'browser_v9','V9 Keeper','elementalist'));}finally{await db.end();}
 await page.goto('/');
 await expect(page.getByRole('region',{name:'Cổng mạo hiểm',exact:true}).getByText('browser_v9 · Người chơi')).toBeVisible({timeout:15000});
 await controls(page,'high','60');
 const arena=page.getByRole('region',{name:'Đấu trường bản đồ Phaser',exact:true});
 await arena.getByRole('button',{name:'Mở chiến đấu bản đồ'}).click();
 await arena.getByLabel('Vũ khí bản đồ').selectOption('staff');
 await arena.getByRole('button',{name:'Vào bản đồ chiến đấu'}).click();
 const host=arena.getByTestId('spatial-canvas'),canvas=host.locator('canvas');
 await expect(host).toHaveAttribute('data-ready','ready',{timeout:20000});
 await canvas.scrollIntoViewIfNeeded();await match(canvas,'idle');
 // Benchmark belongs to the independent CI #115 comparison, not a live fight.
 await expect(arena.getByTestId('spatial-outcome')).toHaveText('Đang đấu');
 const field=arena.getByRole('region',{name:'Sân chiến đấu Phaser',exact:true});
 await field.focus();
 // Start observation before dispatch: one-shot animations can be shorter than polling.
 const observed=async(action:string,trigger:()=>Promise<unknown>)=>{
  // Arm the observer synchronously before dispatch, even on slow CI.
  await canvas.evaluate((element,action)=>{
   const node=element as HTMLCanvasElement;node.dataset.erObserved='pending';
   let timer:number;
   const finish=(ok:boolean)=>{observer.disconnect();window.clearTimeout(timer);node.dataset.erObserved=ok?'yes':'no';};
   const check=()=>{const value=node.dataset.erAtlasFrame||'';if(action==='fallback'?value==='fallback':value.includes('/'+action+'/'))finish(true);};
   const observer=new MutationObserver(check);observer.observe(node,{attributes:true,attributeFilter:['data-er-atlas-frame']});timer=window.setTimeout(()=>finish(false),10000);check();
  },action);
  await trigger();await expect(canvas).toHaveAttribute('data-er-observed','yes',{timeout:12000});
 };
 const moved=page.waitForResponse(r=>r.url().endsWith('/api/spatial-training/action')&&r.request().postDataJSON()?.command?.kind==='move',{timeout:10000});
 await observed('walk',async()=>{await field.focus();await page.keyboard.press('d');});expect((await moved).status()).toBe(200);
 await expect.poll(async()=>Number(await host.getAttribute('data-x'))).toBeGreaterThan(245);
 const dodge=page.waitForResponse(r=>r.url().endsWith('/api/spatial-training/action')&&r.request().postDataJSON()?.command?.kind==='dodge',{timeout:10000});
 await observed('dodge',async()=>{await field.focus();await page.keyboard.press('Space');});expect((await dodge).status()).toBe(200);
 await match(canvas,'idle');
 const attack=page.waitForResponse(r=>r.url().endsWith('/api/spatial-training/action')&&r.request().postDataJSON()?.command?.kind==='attack',{timeout:10000});
 await observed('attack',()=>arena.getByRole('button',{name:'1 · Tấn công bản đồ',exact:true}).click());expect((await attack).status()).toBe(200);
 await match(canvas,'idle');
 // Use a fresh practice match for skill, even if the earlier fight ended.
 const leave=arena.getByRole('button',{name:'Thoát trận bản đồ'});
 if(await leave.isEnabled())await leave.click();
 await expect(arena.getByRole('button',{name:'Vào bản đồ chiến đấu'})).toBeEnabled({timeout:10000});
 await arena.getByRole('button',{name:'Vào bản đồ chiến đấu'}).click();
 await expect(arena.getByTestId('spatial-outcome')).toHaveText('Đang đấu');await expect(host).toHaveAttribute('data-ready','ready');await match(canvas,'idle');
 const button=arena.getByRole('button',{name:'2 · Kỹ năng bản đồ',exact:true});
 await expect(button).toBeEnabled({timeout:10000});
 const skill=page.waitForResponse(r=>r.url().endsWith('/api/spatial-training/action')&&r.request().postDataJSON()?.command?.kind==='skill',{timeout:10000});
 await observed('fallback',()=>button.click());expect((await skill).status()).toBe(200);
 await match(canvas,'idle');
 expect(errors).toEqual([]);
});
});
