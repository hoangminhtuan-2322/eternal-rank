import {test,expect} from '@playwright/test';
test('production page, Phaser frame, API, bilingual controls',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const gameplayRequests:string[]=[];page.on('request',r=>{if(/\/assets\/authenticated-panels-[\w-]+\.js(?:\?|$)/.test(r.url()))gameplayRequests.push(r.url());});
 await page.goto('/');
 await expect(page).toHaveTitle('EXTERNAL RANK');
 await expect(page.locator('header .brand')).toContainText('EXTERNAL RANK');
 await expect(page.locator('main')).not.toContainText(/\bbeta\b/i);
 await expect(page.getByText('Bản phát hành chính thức · v1.0.0')).toBeVisible();
 await expect(page.getByRole('heading',{name:'Vươn tới đỉnh cao'})).toBeVisible();
 await expect(page.locator('[data-scene]')).toHaveAttribute('data-scene','ready',{timeout:15000});
 await expect(page.locator('.scene canvas')).toHaveCount(1);
 await expect(page.locator('.scene canvas')).toBeVisible();
 await expect(page.getByRole('status')).toContainText('API đã phản hồi');
 await page.getByRole('button',{name:'EN',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Rise to the summit'})).toBeVisible();
 await expect(page.getByText('Official release · v1.0.0')).toBeVisible();
 await expect(page.locator('html')).toHaveAttribute('lang','en');
 await expect(page.getByRole('button',{name:'EN',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect(page.getByRole('status')).toContainText('API responded');
 await page.getByRole('button',{name:'VI',exact:true}).click();
 await expect(page.locator('html')).toHaveAttribute('lang','vi');
 await expect(page.locator('.scene canvas')).toHaveCount(1);
 expect(errors).toEqual([]);
 // Production preview must not fetch authenticated gameplay for a guest.
 expect(gameplayRequests).toEqual([]);
});
test('small viewport: no horizontal overflow; engine starts',async({page})=>{
 await page.setViewportSize({width:360,height:780});
 await page.goto('/');
 await expect(page.locator('[data-scene]')).toHaveAttribute('data-scene','ready',{timeout:15000});
 await expect(page.getByRole('button',{name:'EN',exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});
test('failed API is shown accurately; retry recovers',async({page})=>{
 await page.route('**/health',route=>route.abort());
 await page.goto('/');
 await expect(page.getByRole('status')).toContainText('API chưa kết nối');
 await page.unroute('**/health');
 await page.getByRole('button',{name:'Kiểm tra lại'}).click();
 await expect(page.getByRole('status')).toContainText('API đã phản hồi');
});
test('HTTP health contract and allowed/foreign origins',async({request})=>{
 const base='http://localhost:3001';
 const response=await request.get(base+'/health',{headers:{Origin:'http://localhost:5173'}});
 expect(response.status()).toBe(200);
 expect(await response.json()).toEqual({status:'ok',service:'eternal-rank',version:'1.0.0',phase:'official-release',database:process.env.DATABASE_URL?'configured':'not-configured'});
 expect(response.headers()['access-control-allow-origin']).toBe('http://localhost:5173');
 expect(response.headers()['cache-control']).toBe('no-store');
 const foreign=await request.get(base+'/health',{headers:{Origin:'https://example.invalid'}});
 expect(foreign.headers()['access-control-allow-origin']).not.toBe('https://example.invalid');
 expect((await request.get(base+'/not-found')).status()).toBe(404);
});
