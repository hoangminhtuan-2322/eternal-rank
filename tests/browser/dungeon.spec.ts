import {test,expect} from '@playwright/test';
import {openDb} from '../../apps/server/src/db.ts';
test('dungeon selection, boss warning, final hit, inventory loot and reload',async({page})=>{
 test.skip(process.env.ER_BROWSER_DB!=='1','Requires isolated browser database');test.setTimeout(65000);
 const ownerUrl=new URL(process.env.ER_TEST_OWNER_URL||'http://invalid'),runtimeUrl=new URL(process.env.DATABASE_URL||'http://invalid');
 if(ownerUrl.protocol!=='postgresql:'||ownerUrl.hostname!=='127.0.0.1'||ownerUrl.port!=='5432'||ownerUrl.pathname!=='/eternal_test'||runtimeUrl.protocol!=='postgresql:'||runtimeUrl.hostname!=='127.0.0.1'||runtimeUrl.port!=='5432'||runtimeUrl.pathname!=='/eternal_browser')throw Error('Disposable loopback browser database required');
 ownerUrl.pathname='/eternal_browser';const owner=openDb(ownerUrl.toString());
 try{
  const api='http://localhost:3001/api',headers={origin:'http://localhost:5173'};
  const post=async(path:string,data:object)=>{const r=await page.request.post(api+path,{headers,data});expect(r.ok(),await r.text()).toBe(true);return r.json();};
  await post('/login',{username:'browser_admin',password:'browser-test-password-123'});
  const invite=(await post('/admin/invites',{})).invite;await post('/logout',{});
  await post('/register',{username:'browser_dungeon',password:'browser-dungeon-password-123',invite});await post('/login',{username:'browser_dungeon',password:'browser-dungeon-password-123'});
  await post('/characters',{name:'Dungeon Hero',classId:'berserker'});
  const char=(await (await page.request.get(api+'/me')).json()).character;
  await owner.query('INSERT INTO er.progression(character_id,exp) VALUES($1,400) ON CONFLICT(character_id) DO UPDATE SET exp=400',[char.id]);
  await page.goto('/');const hunt=page.getByRole('region',{name:'Săn quái nhận thưởng',exact:true});
  await hunt.getByRole('button',{name:'Mở săn quái'}).click();await hunt.getByLabel('Chế độ săn').selectOption('dungeon');await expect(hunt.getByLabel('Phó bản').locator('option')).toHaveCount(5);
  await hunt.getByLabel('Vũ khí bản đồ').selectOption('sword');
  const response=page.waitForResponse(r=>r.url().endsWith('/api/progression/battle/start')&&r.request().method()==='POST');
  await hunt.getByRole('button',{name:'Vào bản đồ chiến đấu'}).click();const started=await response;expect(started.status()).toBe(200);const b=await started.json();
  await expect(hunt.getByTestId('dungeon-room')).toContainText('Phòng 1/3');await expect(hunt.getByTestId('spatial-canvas')).toHaveAttribute('data-ready','ready',{timeout:15000});
  // Isolated fixture shortens the three-room run. Actual final hit and loot are server-generated.
  const now=Number((await owner.query('SELECT floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS ms')).rows[0].ms);
  const state={...b.state,now,simAt:now,player:{x:200,y:240},target:{x:200,y:240},foe:{x:245,y:240},enemyHp:1,enemyMaxHp:180,enemyReadyAt:now+100000,dungeon:{id:'moss_king',room:3,phase:3,nextHazardAt:now+20000,hazard:{x:200,y:240,r:68,pattern:'circle',at:now+12000,power:20}}};
  await owner.query('UPDATE er.progress_battles SET state=$2 WHERE id=$1',[b.id,JSON.stringify(state)]);
  await expect(hunt.getByTestId('dungeon-room')).toContainText('Phòng 3/3');
  const warning=hunt.getByTestId('boss-warning');
  await expect(warning).toContainText('Ra ngoài vòng');
  for(const [pattern,guide] of [
   ['ring','Vào tâm hoặc ra ngoài vành'],
   ['cross','Né chéo vào khoảng trống'],
  ]){
   await owner.query("UPDATE er.progress_battles SET state=jsonb_set(state,'{dungeon,hazard,pattern}',to_jsonb($2::text)) WHERE id=$1",[b.id,pattern]);
   await expect(warning).toContainText(guide);
  }
  await hunt.getByRole('button',{name:'1 · Tấn công bản đồ',exact:true}).click();await expect(hunt.getByTestId('spatial-outcome')).toHaveText('Chiến thắng');
  await expect(hunt.getByTestId('hunt-reward')).toContainText('+180 EXP · +100 Gold');await expect(hunt.getByTestId('hunt-reward')).toContainText('Quặng +3');
  const shop=page.getByRole('region',{name:'Kho đồ & cửa hàng NPC',exact:true});await shop.getByRole('button',{name:'Mở cửa hàng'}).click();await expect(shop.getByTestId('gear-row')).toHaveCount(1);await expect(shop.getByTestId('material-ore')).toContainText('× 3');await expect(shop.getByTestId('material-crystal')).toContainText('× 1');
  await page.reload();await hunt.getByRole('button',{name:'Mở săn quái'}).click();await expect(hunt.getByTestId('hunt-reward')).toContainText('+180 EXP · +100 Gold');
  await shop.getByRole('button',{name:'Mở cửa hàng'}).click();await expect(shop.getByTestId('gear-row')).toHaveCount(1);await expect(shop.getByTestId('shop-gold')).toHaveText('100');
  await page.getByRole('button',{name:'EN',exact:true}).click();await expect(page.getByTestId('dungeon-room')).toContainText('Room 3/3');
 }finally{await owner.end();}
});
