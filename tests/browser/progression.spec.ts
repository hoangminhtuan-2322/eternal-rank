import {test,expect} from '@playwright/test';
import {createBrowserActor,openBrowserFixtureDb,useBrowserActor} from './actor-fixture.ts';
test('progression panel, locked idle, authenticated hunt and reload',async({page})=>{
 test.skip(process.env.ER_BROWSER_DB!=='1','Requires isolated browser database');test.setTimeout(65000);
 const owner=openBrowserFixtureDb();
 try {
  const player=await createBrowserActor(owner,'browser_progression','Progress Keeper','elementalist');
  await useBrowserActor(page,player);
 } finally {
  await owner.end();
 }
 await page.goto('/');
 const progress=page.getByRole('region',{name:'Tiến trình nhân vật',exact:true});
 await expect(progress.getByText('Lực chiến',{exact:true})).toBeVisible();await expect(progress.getByRole('button',{name:'Bắt đầu Idle'})).toBeDisabled();await expect(progress.getByRole('button',{name:'Sức mạnh +1'})).toBeDisabled();
 const hunt=page.getByRole('region',{name:'Săn quái nhận thưởng',exact:true});await hunt.getByRole('button',{name:'Mở săn quái'}).click();await hunt.getByRole('button',{name:'Vào bản đồ chiến đấu'}).click();await expect(hunt.getByTestId('spatial-canvas')).toHaveAttribute('data-ready','ready',{timeout:15000});await page.reload();await hunt.getByRole('button',{name:'Mở săn quái'}).click();await expect(hunt.getByTestId('spatial-outcome')).toHaveText('Đang đấu');
 // Force a GET/click overlap; do not loosen the original outcome assertion.
 let releaseRead!:()=>void,markRead!:()=>void;
 const heldRead=new Promise<void>(resolve=>{releaseRead=resolve;});
 const readStarted=new Promise<void>(resolve=>{markRead=resolve;});
 let captured=false,abandonPosts=0;
 await page.route('**/api/progression/battle',async route=>{
  if(route.request().method()==='GET'&&!captured){captured=true;markRead();await heldRead;}
  await route.continue();
 });
 await page.route('**/api/progression/battle/abandon',async route=>{if(route.request().method()==='POST')abandonPosts++;await route.continue();});
 const leave=hunt.getByRole('button',{name:'Thoát trận bản đồ'});
 try{
  await readStarted;
  await expect(leave).toBeEnabled({timeout:1500});
  await leave.click({timeout:2000});
  expect(abandonPosts).toBe(0);
 }finally{releaseRead();}
 await expect(hunt.getByTestId('spatial-outcome')).not.toHaveText('Đang đấu');
 expect(abandonPosts).toBe(1);
 await page.unroute('**/api/progression/battle');
 await page.unroute('**/api/progression/battle/abandon');
 await page.getByRole('button',{name:'EN',exact:true}).click();await expect(page.getByRole('region',{name:'Character progression',exact:true}).getByText('Combat power',{exact:true})).toBeVisible();await page.setViewportSize({width:360,height:780});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});
