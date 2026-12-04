import {test,expect} from '@playwright/test';
import {createBrowserActor,openBrowserFixtureDb,useBrowserActor} from './actor-fixture.ts';
test('opt-in balanced arena, real turn, reload, abandonment, rating and replay',async({page})=>{
 test.skip(process.env.ER_BROWSER_DB!=='1','Requires isolated browser database');test.setTimeout(65000);
 const api='http://localhost:3001/api',headers={origin:'http://localhost:5173'};
 const post=async(path:string,data:object)=>{const r=await page.request.post(api+path,{headers,data});expect(r.ok(),await r.text()).toBe(true);return r.json();};
 const owner=openBrowserFixtureDb();
 try {
  const defender=await createBrowserActor(owner,'browser_arena_defender','Arena Defender','elementalist');
  const challenger=await createBrowserActor(owner,'browser_arena','Arena Challenger','berserker');
  await useBrowserActor(page,defender);
  await post('/pvp/profile',{mode:'balanced',enabled:true,weapon:'staff',tactic:'guard'});
  await useBrowserActor(page,challenger);
 } finally {
  await owner.end();
 }
 await page.goto('/');const panel=page.getByRole('region',{name:'Đấu trường PvP',exact:true});
 const open=()=>panel.getByRole('button',{name:'Mở đấu trường',exact:true}).click();
 await open();await expect(panel.getByTestId('pvp-rating-balanced')).toHaveText('1000');
 await panel.getByRole('checkbox').check();await panel.getByRole('button',{name:'Lưu thiết lập PvP'}).click();await panel.getByRole('button',{name:'Ghép đối thủ'}).click();
 await expect(panel.getByTestId('pvp-round')).toHaveText('Lượt 0/24');await expect(panel.getByTestId('pvp-result')).toHaveText('Đang đấu');
 await panel.getByRole('button',{name:'Kỹ năng',exact:true}).click();await expect(panel.getByTestId('pvp-round')).toHaveText('Lượt 1/24');await expect(panel.getByRole('button',{name:'Kỹ năng',exact:true})).toBeDisabled();
 await page.reload();await open();await expect(panel.getByTestId('pvp-round')).toHaveText('Lượt 1/24');await panel.getByRole('button',{name:'Bỏ trận (−12 điểm tối đa)',exact:true}).click();
 await expect(panel.getByTestId('pvp-rating-balanced')).toHaveText('988');await expect(panel.getByTestId('pvp-rating-power')).toHaveText('1000');
 await expect(panel.getByTestId('pvp-history')).toHaveCount(1);await panel.getByRole('button',{name:'Xem replay',exact:true}).click();await expect(panel.getByTestId('pvp-replay')).toBeVisible();
 await panel.getByTestId('pvp-replay').getByRole('slider').fill('1');await expect(panel.getByTestId('pvp-replay')).toContainText('Lượt 1/1');
 await page.getByRole('button',{name:'EN',exact:true}).click();await expect(page.getByRole('region',{name:'PvP Arena',exact:true}).getByTestId('pvp-replay')).toContainText('Round 1/1');await page.setViewportSize({width:360,height:780});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});
