import {test,expect} from '@playwright/test';
import {createBrowserActor,openBrowserFixtureDb,useBrowserActor} from './actor-fixture.ts';
test('Phaser map: server movement, actual projectile damage, skill and mobile layout',async({page})=>{
 test.skip(process.env.ER_BROWSER_DB!=='1','Requires isolated browser database');
 test.setTimeout(65000);
 const owner=openBrowserFixtureDb();
 try {
  const player=await createBrowserActor(owner,'browser_spatial','Spatial Keeper','elementalist');
  await useBrowserActor(page,player);
 } finally {
  await owner.end();
 }
 await page.goto('/');
 const account=page.getByRole('region',{name:'Cổng mạo hiểm',exact:true});
 await expect(account.getByText('browser_spatial · Người chơi')).toBeVisible();
 const arena=page.getByRole('region',{name:'Đấu trường bản đồ Phaser',exact:true});
 await arena.getByRole('button',{name:'Mở chiến đấu bản đồ'}).click();
 await arena.getByLabel('Vũ khí bản đồ').selectOption('staff');
 await arena.getByRole('button',{name:'Vào bản đồ chiến đấu'}).click();
 const canvas=arena.getByTestId('spatial-canvas');
 await expect(canvas).toHaveAttribute('data-ready','ready',{timeout:15000});
 const drawing=canvas.locator('canvas');
 await expect(drawing).toBeVisible();
 // Phaser.AUTO may choose WebGL; never request a second context on its canvas.
 // Read the composited screenshot and normalize CSS scaling to arena coordinates.
 await drawing.scrollIntoViewIfNeeded();
 await expect(drawing).toBeInViewport();
 await expect.poll(async()=>{
  const size=await drawing.evaluate(element=>({width:element.width,height:element.height}));
  const png=await drawing.screenshot({scale:'css'});
  return page.evaluate(async({src,width,height})=>{
   const image=new Image();image.src=src;await image.decode();
   const copy=document.createElement('canvas');copy.width=width;copy.height=height;
   const ctx=copy.getContext('2d');if(!ctx)throw Error('Screenshot analysis context unavailable');
   ctx.drawImage(image,0,0,width,height);
   // Sample the opaque border and the actual center of the corner light (67,62).
   // Small regions resist resampling noise while retaining the original contrast gate.
   const border=ctx.getImageData(5,5,3,3).data;
   const marker=ctx.getImageData(66,61,3,3).data;
   const opaque=(pixels:Uint8ClampedArray)=>{for(let i=3;i<pixels.length;i+=4)if(pixels[i]!==255)return false;return true;};
   const green=(pixels:Uint8ClampedArray)=>{let sum=0;for(let i=1;i<pixels.length;i+=4)sum+=pixels[i];return sum/(pixels.length/4);};
   return opaque(border)&&opaque(marker)&&green(marker)>green(border)+50;
  },{src:'data:image/png;base64,'+png.toString('base64'),...size});
 },{timeout:10000,message:'Arena must render its opaque border and bright corner marker'}).toBe(true);
 const field=arena.getByRole('region',{name:'Sân chiến đấu Phaser',exact:true});
 await field.focus();const moved=page.waitForResponse(r=>r.url().endsWith('/api/spatial-training/action')&&r.request().postDataJSON()?.command?.kind==='move');
 await page.keyboard.press('d');expect((await moved).status()).toBe(200);
 await expect.poll(async()=>Number(await canvas.getAttribute('data-x'))).toBeGreaterThan(245);
 const dodge=arena.getByRole('button',{name:'4 · Lướt né',exact:true});
 await expect(dodge).toBeEnabled();
 const dash=page.waitForResponse(r=>r.url().endsWith('/api/spatial-training/action')&&r.request().postDataJSON()?.command?.kind==='dodge');
 await field.focus();
 await page.keyboard.press('Space');
 const dodgeResponse=await dash;
 expect(dodgeResponse.status()).toBe(200);
 const ev=(await dodgeResponse.json()).state.events.findLast(e=>e.kind==='dodge');
 expect(Math.hypot(ev.tx-ev.x,ev.ty-ev.y)).toBeGreaterThan(1);
 await expect(dodge).toBeDisabled();
 await expect(arena.getByTestId('dodge-status')).toContainText('Hồi lướt né');
 const attack=arena.getByRole('button',{name:'1 · Tấn công bản đồ',exact:true});
 const fired=page.waitForResponse(r=>r.url().endsWith('/api/spatial-training/action')&&r.request().postDataJSON()?.command?.kind==='attack');
 await attack.click();const response=await fired;expect(response.status()).toBe(200);const shot=await response.json();expect(shot.state.shots.length).toBeGreaterThan(0);
 await expect.poll(async()=>Number(await arena.getByRole('progressbar',{name:'HP quái',exact:true}).getAttribute('aria-valuenow')),{timeout:10000}).toBeLessThan(65);
 const skill=arena.getByRole('button',{name:'2 · Kỹ năng bản đồ',exact:true});
 await expect(skill).toBeEnabled();const used=page.waitForResponse(r=>r.url().endsWith('/api/spatial-training/action')&&r.request().postDataJSON()?.command?.kind==='skill');
 await skill.click();const sr=await used;expect(sr.status()).toBe(200);expect((await sr.json()).state.mana).toBeLessThan(65);
 await page.setViewportSize({width:360,height:780});
 await expect(arena.getByRole('button',{name:'Đi trái',exact:true})).toBeVisible();
 await expect(dodge).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 await arena.getByRole('button',{name:'Thoát trận bản đồ'}).click();
 await expect(arena.getByTestId('spatial-outcome')).not.toHaveText('Đang đấu');
 await expect(account.getByText('EXP: 0 · Vàng: 0')).toBeVisible();
 await page.getByRole('button',{name:'EN',exact:true}).click();
 await expect(page.getByRole('region',{name:'Phaser map arena',exact:true})).toBeVisible();
});
