import {test,expect} from '@playwright/test';
import {openDb} from '../../apps/server/src/db.ts';
import {createBrowserActor,useBrowserActor} from './actor-fixture.ts';
import {xpAt} from '../../packages/game-core/src/progression.ts';
import {periodFor,WEEK} from '../../packages/game-core/src/quest-tower.ts';
import {randomUUID} from 'node:crypto';
test('leaderboard six boards, profile, weekly history and bilingual Hall of Fame',async({page})=>{
 test.skip(process.env.ER_BROWSER_DB!=='1','Requires isolated browser database');test.setTimeout(60000);
 const ownerUrl=new URL(process.env.ER_TEST_OWNER_URL||'http://invalid'),runtimeUrl=new URL(process.env.DATABASE_URL||'http://invalid');
 if(ownerUrl.protocol!=='postgresql:'||ownerUrl.hostname!=='127.0.0.1'||ownerUrl.port!=='5432'||ownerUrl.pathname!=='/eternal_test'||runtimeUrl.protocol!=='postgresql:'||runtimeUrl.hostname!=='127.0.0.1'||runtimeUrl.port!=='5432'||runtimeUrl.pathname!=='/eternal_browser')throw Error('Disposable loopback browser database required');
 ownerUrl.pathname='/eternal_browser';const owner=openDb(ownerUrl.toString());
 try{
  const a=await createBrowserActor(owner,'rank_viewer','Ranking Hero','ranger'),b=await createBrowserActor(owner,'rank_rival','Ranking Rival','berserker');
  await owner.query('INSERT INTO er.progression(character_id,exp) VALUES($1,$3),($2,$4)',[a.id,b.id,xpAt(2000),xpAt(1999)]);
  const now=Number((await owner.query('SELECT floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS ms')).rows[0].ms),week=periodFor('week',now);
  await owner.query("INSERT INTO er.reward_ledger(character_id,source,source_id,reward,created_at) VALUES($1,'quest',$2,$3,$4),($1,'quest',$5,$6,$7)",[a.id,randomUUID(),JSON.stringify({exp:987654}),new Date(now),randomUUID(),JSON.stringify({exp:987654}),new Date(week-WEEK+1000)]);
  await useBrowserActor(page,a);await page.goto('/');
  const panel=page.getByRole('region',{name:'Bảng xếp hạng',exact:true}),open=()=>panel.getByRole('button',{name:'Mở bảng xếp hạng',exact:true}).click();
  await open();await expect(panel.getByTestId('viewer-rank')).toHaveText('1');const first=panel.getByTestId('ranking-row').first();await expect(first).toContainText('Ranking Hero');await expect(first.getByTestId('ranking-score')).toHaveText('2.000');
  await first.getByRole('button',{name:'Xem hồ sơ',exact:true}).click();await expect(panel.getByTestId('ranking-profile')).toContainText('Ranking Hero');await expect(panel.getByTestId('ranking-profile')).toContainText('2.000');await panel.getByRole('button',{name:'Đóng hồ sơ'}).click();
  const selector=panel.getByLabel('Loại bảng',{exact:true});await expect(selector.locator('option')).toHaveCount(6);
  for(const id of ['power','tower','boss','pvp_power','pvp_balanced','level']){await selector.selectOption(id);await expect(panel.getByTestId('viewer-rank')).toBeVisible();}
  await panel.getByRole('button',{name:'Tuần này',exact:true}).click();await expect(panel.getByTestId('ranking-row').first()).toContainText('Ranking Hero');await expect(panel.getByTestId('ranking-row').first().getByTestId('ranking-score')).toHaveText('987.654');
  await panel.getByRole('button',{name:'Hall of Fame',exact:true}).click();await expect(panel.getByTestId('ranking-hall')).toContainText('Ranking Hero');
  await page.getByRole('button',{name:'EN',exact:true}).click();await expect(page.getByRole('region',{name:'Global leaderboard',exact:true}).getByTestId('ranking-hall')).toContainText('Ranking Hero');
  await page.setViewportSize({width:360,height:780});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  await page.reload();await open();await expect(panel.getByTestId('viewer-rank')).toHaveText('1');
 }finally{await owner.end();}
});
