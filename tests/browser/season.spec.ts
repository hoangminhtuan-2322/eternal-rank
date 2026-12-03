import {test,expect} from '@playwright/test';
import {openDb} from '../../apps/server/src/db.ts';
import {createBrowserActor,useBrowserActor} from './actor-fixture.ts';
import {DAY_MS} from '../../packages/game-core/src/season.ts';
test('season raid, reload, retained cosmetic claim, public style and history',async({page})=>{
 test.skip(process.env.ER_BROWSER_DB!=='1','Requires isolated browser database');test.setTimeout(65000);
 const ownerUrl=new URL(process.env.ER_TEST_OWNER_URL||'http://invalid'),runtimeUrl=new URL(process.env.DATABASE_URL||'http://invalid');
 if(ownerUrl.protocol!=='postgresql:'||ownerUrl.hostname!=='127.0.0.1'||ownerUrl.port!=='5432'||ownerUrl.pathname!=='/eternal_test'||runtimeUrl.protocol!=='postgresql:'||runtimeUrl.hostname!=='127.0.0.1'||runtimeUrl.port!=='5432'||runtimeUrl.pathname!=='/eternal_browser')throw Error('Disposable loopback browser database required');
 ownerUrl.pathname='/eternal_browser';const owner=openDb(ownerUrl.toString());
 try{
  const actor=await createBrowserActor(owner,'season_viewer','Season Hero','ranger');
  const now=Number((await owner.query('SELECT floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS ms')).rows[0].ms);
  await owner.query('UPDATE er.season_clock SET anchor_ms=$1 WHERE id=1',[now-31*DAY_MS]);
  // Prior-season standings fixture; archive and entitlement are created by actual server routes.
  await owner.query('INSERT INTO er.season_scores(season,character_id,points,event_wins,damage) VALUES(1,$1,100,5,100)',[actor.id]);
  await owner.query('INSERT INTO er.season_boss(season,hp) VALUES(1,0)');
  await useBrowserActor(page,actor);await page.goto('/');
  const panel=page.getByRole('region',{name:'Mùa giải & Sự kiện',exact:true}),open=()=>panel.getByRole('button',{name:'Mở mùa giải',exact:true}).click();
  await open();await expect(panel.getByTestId('season-current')).toHaveText('Mùa 2');await expect(panel.getByTestId('season-boss-hp')).toHaveText('3600/3600 HP');
  await panel.getByRole('button',{name:'Tham chiến',exact:true}).click();await expect(panel.getByTestId('season-round')).toHaveText('Lượt 0/8');
  await panel.getByRole('button',{name:'Kỹ năng',exact:true}).click();await expect(panel.getByTestId('season-round')).toHaveText('Lượt 1/8');
  await page.reload();await open();await expect(panel.getByTestId('season-round')).toHaveText('Lượt 1/8');
  const actions=['Tấn công','Phòng thủ','Kỹ năng','Tấn công','Phòng thủ','Kỹ năng','Tấn công'];
  for(let i=0;i<actions.length;i++){await panel.getByRole('button',{name:actions[i],exact:true}).click();await expect(panel.getByTestId('season-round')).toHaveText('Lượt '+(i+2)+'/8');}
  await expect(panel.getByTestId('season-boss-hp')).toHaveText('3492/3600 HP');await expect(panel.getByTestId('season-points')).toHaveText('10');
  await panel.getByTestId('season-reward-participant').getByRole('button',{name:'Nhận',exact:true}).click();await expect(panel.getByTestId('season-reward-participant')).toHaveCount(0);
  await panel.getByTestId('season-reward-event_aura').getByRole('button',{name:'Nhận',exact:true}).click();
  await panel.getByTestId('season-owned-participant').getByRole('button',{name:'Sử dụng',exact:true}).click();await expect(panel.getByTestId('season-vanity')).toContainText('Lữ khách Mùa Giải');
  await panel.getByTestId('season-owned-event_aura').getByRole('button',{name:'Sử dụng',exact:true}).click();await expect(panel.getByTestId('season-vanity')).toHaveClass(/event_aura/);
  await panel.getByRole('button',{name:'Xem mùa',exact:true}).click();await expect(panel.getByTestId('season-history')).toContainText('Season Hero');
  await page.getByRole('button',{name:'EN',exact:true}).click();await expect(page.getByRole('region',{name:'Season & Events',exact:true}).getByTestId('season-vanity')).toContainText('Season Wanderer');
  await page.setViewportSize({width:360,height:780});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  await page.reload();await open();await expect(panel.getByTestId('season-vanity')).toHaveClass(/event_aura/);
  expect((await owner.query('SELECT count(*)::int n FROM er.season_cosmetics WHERE character_id=$1',[actor.id])).rows[0].n).toBe(2);
 }finally{await owner.end();}
});
