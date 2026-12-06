import {test,expect,type Page,type Locator,type TestInfo} from '@playwright/test';
import {createBrowserActor,openBrowserFixtureDb,useBrowserActor} from '../../tests/browser/actor-fixture.ts';
type Metrics={samples:number;fps:number;p95:number;max:number};
const world=(page:Page)=>page.locator('[data-scene]');
const frame=(canvas:Locator)=>canvas.getAttribute('data-er-atlas-frame');
const match=(canvas:Locator,action:string,heading='[NSEW]+')=>expect(canvas).toHaveAttribute('data-er-atlas-frame',new RegExp('^directional-.*\\|'+heading+'/'+action+'/\\d{2}$'),{timeout:10000});
async function measure(canvas:Locator,info:TestInfo,label:string){
 await canvas.scrollIntoViewIfNeeded();await expect(canvas).toBeInViewport();
 const records:Metrics[]=[];
 for(let i=0;i<3;i++){
  const old=await canvas.getAttribute('data-er-atlas-metrics');
  await expect.poll(()=>canvas.getAttribute('data-er-atlas-metrics'),{timeout:10000}).not.toBe(old);
  const value=await canvas.getAttribute('data-er-atlas-metrics');
  if(!value)throw Error('Missing post-render telemetry');
  const m=JSON.parse(value) as Metrics;
  expect(m.samples).toBeGreaterThan(0);expect(m.fps).toBeGreaterThan(0);
  expect(Number.isFinite(m.p95)&&m.max>=m.p95).toBe(true);records.push(m);
 }
 console.log('ER_V9_METRICS '+JSON.stringify({label,records}));
 await info.attach(label+'.png',{body:await canvas.screenshot(),contentType:'image/png'});
 return records.map(x=>x.fps).sort((a,b)=>a-b)[1];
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
test('real atlas: all eight headings, three classes, sprint and Canvas/WebGL timing',async({page},info)=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');let canvas=await controls(page,'high','60');
 await match(canvas,'idle');
 await expect(world(page)).toHaveAttribute('data-renderer','webgl');
 const active=await measure(canvas,info,'webgl-atlas-60');
 const stage=page.getByRole('region',{name:'Khu vực điều khiển nhân vật',exact:true});
 const dirs=[['S','s'],['NE','w','d'],['W','a'],['SE','s','d'],['N','w'],['SW','s','a'],['E','d'],['NW','w','a']];
 for(const [heading,...keys] of dirs){
  await page.getByRole('button',{name:'Về điểm xuất phát'}).click();canvas=await ready(page);
  await stage.focus();for(const key of keys)await page.keyboard.down(key);
  try{await match(canvas,'walk',heading);}finally{for(const key of keys)await page.keyboard.up(key);}
  await match(canvas,'idle',heading);
 }
 await stage.focus();await page.keyboard.down('Shift');await page.keyboard.down('d');
 try{await match(canvas,'run','E');await info.attach('run-east.png',{body:await canvas.screenshot(),contentType:'image/png'});}
 finally{await page.keyboard.up('d');await page.keyboard.up('Shift');}
 await match(canvas,'idle');
 for(const kind of ['ranger','elementalist']){
  await page.getByLabel('Chọn mẫu nhân vật').selectOption(kind);canvas=await ready(page);
  await expect(canvas).toHaveAttribute('data-er-atlas-frame',new RegExp('^directional-'+kind+'-idle-'));
 }
 canvas=await controls(page,'low','30');await match(canvas,'idle');
 await expect(world(page)).toHaveAttribute('data-renderer','canvas');
 await measure(canvas,info,'canvas-atlas-30');
 await page.getByLabel('Giảm chuyển động').check();canvas=await ready(page);
 await expect(canvas).toHaveAttribute('data-er-atlas-frame','fallback');
 await page.getByLabel('Giảm chuyển động').uncheck();await page.getByLabel('Chọn mẫu nhân vật').selectOption('berserker');
 await page.route('**/directional-v9/manifest.json',r=>r.abort());
 await page.reload();canvas=await controls(page,'high','60');
 await expect(canvas).toHaveAttribute('data-er-atlas-frame','fallback');
 const baseline=await measure(canvas,info,'webgl-painted-fallback-60');
 console.log('ER_V9_COMPARE '+JSON.stringify({active,baseline,ratio:active/baseline}));
 expect(errors).toEqual([]);
 // Shared software-rendered CI is diagnostic; release performance is reviewed separately.
});
test('real arena atlas: server movement, dodge, attack and unsupported skill fallback',async({page},info)=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const db=openBrowserFixtureDb();
 try{await useBrowserActor(page,await createBrowserActor(db,'browser_v9','V9 Keeper','elementalist'));}finally{await db.end();}
 await page.goto('/');await controls(page,'high','60');
 const arena=page.getByRole('region',{name:'Đấu trường bản đồ Phaser',exact:true});
 await arena.getByRole('button',{name:'Mở chiến đấu bản đồ'}).click();
 await arena.getByLabel('Vũ khí bản đồ').selectOption('staff');
 await arena.getByRole('button',{name:'Vào bản đồ chiến đấu'}).click();
 const host=arena.getByTestId('spatial-canvas'),canvas=host.locator('canvas');
 await expect(host).toHaveAttribute('data-ready','ready',{timeout:20000});
 await canvas.scrollIntoViewIfNeeded();await match(canvas,'idle');
 await measure(canvas,info,'arena-atlas-60');
 const field=arena.getByRole('region',{name:'Sân chiến đấu Phaser',exact:true});
 await field.focus();
 // Start observation before dispatch: one-shot animations can be shorter than polling.
 const observed=async(action:string,trigger:()=>Promise<unknown>)=>{
  const seen=canvas.evaluate((element,action)=>new Promise<boolean>(resolve=>{
   let timer:number;const finish=(ok:boolean)=>{observer.disconnect();window.clearTimeout(timer);resolve(ok);};
   const check=()=>{const value=element.getAttribute('data-er-atlas-frame')||'';if(action==='fallback'?value==='fallback':value.includes('/'+action+'/'))finish(true);};
   const observer=new MutationObserver(check);observer.observe(element,{attributes:true,attributeFilter:['data-er-atlas-frame']});timer=window.setTimeout(()=>finish(false),8000);check();
  }),action);
  await trigger();expect(await seen).toBe(true);
 };
 const moved=page.waitForResponse(r=>r.url().endsWith('/api/spatial-training/action')&&r.request().postDataJSON()?.command?.kind==='move');
 await field.focus();await page.keyboard.press('d');expect((await moved).status()).toBe(200);
 await expect.poll(async()=>Number(await host.getAttribute('data-x'))).toBeGreaterThan(245);
 await observed('dodge',async()=>{await field.focus();await page.keyboard.press('Space');});
 await match(canvas,'idle');
 await observed('attack',()=>arena.getByRole('button',{name:'1 · Tấn công bản đồ',exact:true}).click());
 await match(canvas,'idle');
 await observed('fallback',()=>arena.getByRole('button',{name:'2 · Kỹ năng bản đồ',exact:true}).click());
 await match(canvas,'idle');
 expect(errors).toEqual([]);
});
