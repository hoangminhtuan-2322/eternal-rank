import {test,expect} from '@playwright/test';
import type {Page} from '@playwright/test';
const scene=(page:Page)=>page.locator('[data-scene]');
async function ready(page:Page){await expect(scene(page)).toHaveAttribute('data-scene','ready',{timeout:15000});await expect(scene(page).locator('canvas')).toHaveCount(1);}
async function coord(page:Page,axis:'x'|'y'|'camera-x'|'camera-y'){return Number(await scene(page).getAttribute('data-'+axis));}
test('WASD, camera follow, key release and focus loss',async({page})=>{
 await page.goto('/');await ready(page);
 const stage=page.getByRole('region',{name:'Khu vực điều khiển nhân vật',exact:true});
 await stage.focus();const x=await coord(page,'x'),camera=await coord(page,'camera-x');
 await page.keyboard.down('d');await expect.poll(()=>coord(page,'x')).toBeGreaterThan(x+35);await page.keyboard.up('d');
 await expect(scene(page)).toHaveAttribute('data-moving','false');expect(await coord(page,'camera-x')).toBeGreaterThan(camera);
 const stopped=await coord(page,'x');await page.waitForTimeout(350);expect(await coord(page,'x')).toBe(stopped);
 const y=await coord(page,'y');await page.keyboard.down('w');await expect.poll(()=>coord(page,'y')).toBeLessThan(y-20);
 await page.getByRole('button',{name:'EN',exact:true}).focus();
 await expect(scene(page)).toHaveAttribute('data-moving','false');await page.keyboard.up('w');
 const stoppedY=await coord(page,'y');await page.waitForTimeout(350);expect(await coord(page,'y')).toBe(stoppedY);
});
test('mobile pointer controls move and stop, no horizontal overflow',async({page})=>{
 await page.setViewportSize({width:360,height:780});await page.goto('/');await ready(page);
 const button=page.getByRole('button',{name:'Phải',exact:true});await button.scrollIntoViewIfNeeded();
 const box=(await button.boundingBox())!;const x=await coord(page,'x');
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();
 await expect.poll(()=>coord(page,'x')).toBeGreaterThan(x+30);await page.mouse.up();await expect(scene(page)).toHaveAttribute('data-moving','false');
 const stopped=await coord(page,'x');await page.waitForTimeout(300);expect(await coord(page,'x')).toBe(stopped);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});
test('graphics options change renderer, effects and FPS limit; persist on reload',async({page})=>{
 await page.goto('/');await ready(page);await page.getByText('Đồ họa & hiệu năng',{exact:true}).click();
 await page.getByLabel('Giảm chuyển động').uncheck();await ready(page);
 await expect(scene(page)).toHaveAttribute('data-particles','36');
 await page.getByLabel('Chất lượng',{exact:true}).selectOption('low');await ready(page);
 await expect(scene(page)).toHaveAttribute('data-renderer','canvas');await expect(scene(page)).toHaveAttribute('data-particles','0');
 await page.getByLabel('Giới hạn FPS').selectOption('30');await ready(page);
 await expect(scene(page)).toHaveAttribute('data-fps-limit','30');await expect(page.getByTestId('world-fps')).toContainText(/\d+ · CANVAS/,{timeout:10000});
 await page.getByLabel('Giảm chuyển động').check();await ready(page);
 await page.reload();await ready(page);await page.getByText('Đồ họa & hiệu năng',{exact:true}).click();
 await expect(page.getByLabel('Giới hạn FPS')).toHaveValue('30');await expect(page.getByLabel('Chất lượng',{exact:true})).toHaveValue('low');await expect(page.getByLabel('Giảm chuyển động')).toBeChecked();
});
test('preview classes, reset spawn and localized HUD; no gameplay writes',async({page})=>{
 const writes:string[]=[];page.on('request',r=>{if(r.method()!=='GET'&&r.method()!=='OPTIONS')writes.push(r.url());});
 await page.goto('/');await ready(page);
 const portrait=page.locator('img.heroPortrait');
 await expect(portrait).toHaveAttribute('src',/berserker-[^/]+\.webp$/);
 await page.getByLabel('Chọn mẫu nhân vật').selectOption('ranger');await ready(page);await expect(page.getByText('Cung',{exact:true})).toBeVisible();
 await expect(portrait).toHaveAttribute('src',/ranger-[^/]+\.webp$/);
 await expect.poll(()=>portrait.evaluate(image=>(image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
 await page.getByLabel('Chọn mẫu nhân vật').selectOption('elementalist');await ready(page);await expect(page.getByText('Trượng phép',{exact:true})).toBeVisible();
 await expect(portrait).toHaveAttribute('src',/elementalist-[^/]+\.webp$/);
 const stage=page.getByRole('region',{name:'Khu vực điều khiển nhân vật',exact:true});await stage.focus();await page.keyboard.down('ArrowDown');await expect.poll(()=>coord(page,'y')).toBeGreaterThan(680);await page.keyboard.up('ArrowDown');
 await page.getByRole('button',{name:'Về điểm xuất phát'}).click();await ready(page);await expect.poll(()=>coord(page,'y')).toBe(650);
 await page.getByRole('button',{name:'EN',exact:true}).click();await expect(page.getByRole('heading',{name:'Origin Sanctuary'})).toBeVisible();await expect(page.getByText('Staff',{exact:true})).toBeVisible();
 expect(writes).toEqual([]);
});

test('rendered world is visibly non-blank in both quality modes',async({page})=>{
 await page.goto('/');await ready(page);
 const colors=async()=>{
  const png=await scene(page).locator('canvas').screenshot();
  return page.evaluate(async src=>{
   const image=new Image();image.src=src;await image.decode();
   const c=document.createElement('canvas');c.width=160;c.height=96;
   const ctx=c.getContext('2d')!;ctx.drawImage(image,0,0,160,96);
   const data=ctx.getImageData(0,0,160,96).data;const bins=new Set<number>();
   for(let i=0;i<data.length;i+=4)if(data[i+3]>127)bins.add((data[i]>>4)*256+(data[i+1]>>4)*16+(data[i+2]>>4));
   return bins.size;
  },'data:image/png;base64,'+png.toString('base64'));
 };
 expect(await colors()).toBeGreaterThan(12);
 await page.getByText('Đồ họa & hiệu năng',{exact:true}).click();
 await page.getByLabel('Chất lượng',{exact:true}).selectOption('low');await ready(page);
 await expect(scene(page)).toHaveAttribute('data-renderer','canvas');
 expect(await colors()).toBeGreaterThan(12);
});

test('phase 17 atmosphere changes rendered pixels, suppresses rain in economy mode, and closes opt-in audio',async({page})=>{
 const writes:string[]=[];
 page.on('request',r=>{if(r.method()!=='GET'&&r.method()!=='OPTIONS')writes.push(r.url());});
 await page.addInitScript(()=>{
  const Original=window.AudioContext;
  const contexts:AudioContext[]=[];
  Object.defineProperty(window,'erTestAudioContexts',{value:contexts});
  if(Original){
   window.AudioContext=class extends Original{
    constructor(){super();contexts.push(this);}
   };
  }
 });
 await page.goto('/');await ready(page);
 await page.getByText('Không khí thế giới',{exact:true}).click();
 const lighting=page.getByLabel('Ánh sáng',{exact:true}),weather=page.getByLabel('Thời tiết',{exact:true});
 await lighting.selectOption('day');
 await expect(scene(page)).toHaveAttribute('data-lighting','day');
 const canvas=scene(page).locator('canvas');
 const daytime=await canvas.screenshot();
 await lighting.selectOption('night');
 await expect(scene(page)).toHaveAttribute('data-lighting','night');
 const nighttime=await canvas.screenshot();
 expect(daytime.equals(nighttime)).toBe(false);
 await weather.selectOption('mist');
 await expect(scene(page)).toHaveAttribute('data-weather','mist');
 await weather.selectOption('rain');
 await expect(scene(page)).toHaveAttribute('data-weather','rain');
 await expect(scene(page)).toHaveAttribute('data-rain','0');
 await page.getByText('Đồ họa & hiệu năng',{exact:true}).click();
 await page.getByLabel('Giảm chuyển động').uncheck();await ready(page);
 await canvas.scrollIntoViewIfNeeded();
 await expect(scene(page)).toHaveAttribute('data-rain','42');
 await page.getByLabel('Chất lượng',{exact:true}).selectOption('low');await ready(page);
 await canvas.scrollIntoViewIfNeeded();
 await expect(scene(page)).toHaveAttribute('data-renderer','canvas');
 await expect(scene(page)).toHaveAttribute('data-rain','0');
 const audio=()=>page.evaluate(()=>((window as unknown as {erTestAudioContexts:AudioContext[]}).erTestAudioContexts).map(ctx=>ctx.state));
 const enable=page.getByRole('button',{name:'Bật âm nền',exact:true});
 await expect(enable).toHaveAttribute('aria-pressed','false');expect(await audio()).toEqual([]);
 await enable.click();
 const mute=page.getByRole('button',{name:'Tắt âm nền',exact:true});
 await expect(mute).toHaveAttribute('aria-pressed','true');
 await expect.poll(audio).toEqual(['running']);
 await mute.click();await expect.poll(audio).toEqual(['closed']);
 await enable.click();await expect(mute).toHaveAttribute('aria-pressed','true');
 await page.evaluate(()=>{
  Object.defineProperty(document,'hidden',{configurable:true,value:true});
  document.dispatchEvent(new Event('visibilitychange'));
 });
 await expect(enable).toHaveAttribute('aria-pressed','false');
 await expect.poll(audio).toEqual(['closed','closed']);
 await page.evaluate(()=>{Reflect.deleteProperty(document,'hidden');document.dispatchEvent(new Event('visibilitychange'));});
 await page.getByRole('button',{name:'EN',exact:true}).click();
 await expect(page.getByLabel('Weather',{exact:true})).toHaveValue('rain');
 expect(writes).toEqual([]);
});

test('normal movement brakes after release and focus loss cancels drift',async({page})=>{
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.goto('/');await ready(page);
 const stage=page.getByRole('region',{name:'Khu vực điều khiển nhân vật',exact:true});
 await stage.focus();
 const start=await coord(page,'x');
 await page.keyboard.down('d');
 await expect.poll(()=>coord(page,'x'),{intervals:[20,30,50]}).toBeGreaterThan(start+44);
 await page.keyboard.up('d');
 await expect(scene(page)).toHaveAttribute('data-moving','false');
 const stop=await coord(page,'x');
 await page.waitForTimeout(200);
 expect(await coord(page,'x')).toBe(stop);
 await page.keyboard.down('w');
 await expect.poll(()=>coord(page,'y')).toBeLessThan(630);
 await page.getByRole('button',{name:'EN',exact:true}).focus();
 await expect(scene(page)).toHaveAttribute('data-moving','false');
 const y=await coord(page,'y');
 await page.waitForTimeout(200);
 expect(await coord(page,'y')).toBe(y);
 await page.keyboard.up('w');
});
test('Shift sprint and the touch toggle switch pace without sticking',async({page})=>{
 await page.goto('/');await ready(page);
 const stage=page.getByRole('region',{name:'Khu vực điều khiển nhân vật',exact:true});
 await stage.focus();
 const origin=await coord(page,'x');
 await page.keyboard.down('Shift');
 await page.keyboard.down('d');
 await expect.poll(()=>coord(page,'x')).toBeGreaterThan(origin+45);
 await page.keyboard.up('Shift');
 await page.keyboard.up('d');
 await expect(scene(page)).toHaveAttribute('data-moving','false');
 await page.setViewportSize({width:360,height:780});
 const toggle=page.getByRole('button',{name:'Chạy nhanh',exact:true});
 await toggle.click();await expect(toggle).toHaveAttribute('aria-pressed','true');
 const direction=page.getByRole('button',{name:'Xuống',exact:true});
 await direction.scrollIntoViewIfNeeded();
 const box=(await direction.boundingBox())!;
 const y=await coord(page,'y');
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();
 await expect.poll(()=>coord(page,'y')).toBeGreaterThan(y+38);
 await page.mouse.up();
 await expect(scene(page)).toHaveAttribute('data-moving','false');
 await toggle.click();await expect(toggle).toHaveAttribute('aria-pressed','false');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});
