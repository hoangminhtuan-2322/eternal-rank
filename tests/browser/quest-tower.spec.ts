import {test,expect} from '@playwright/test';
import {openDb} from '../../apps/server/src/db.ts';
test('real hunt progress, quest claim, tower clear and durable bilingual record',async({page})=>{
 test.skip(process.env.ER_BROWSER_DB!=='1','Requires isolated browser database');test.setTimeout(75000);
 const ownerUrl=new URL(process.env.ER_TEST_OWNER_URL||'http://invalid'),runtimeUrl=new URL(process.env.DATABASE_URL||'http://invalid');
 if(ownerUrl.protocol!=='postgresql:'||ownerUrl.hostname!=='127.0.0.1'||ownerUrl.port!=='5432'||ownerUrl.pathname!=='/eternal_test'||runtimeUrl.protocol!=='postgresql:'||runtimeUrl.hostname!=='127.0.0.1'||runtimeUrl.port!=='5432'||runtimeUrl.pathname!=='/eternal_browser')throw Error('Disposable loopback browser database required');
 ownerUrl.pathname='/eternal_browser';const owner=openDb(ownerUrl.toString());
 try{
  const api='http://localhost:3001/api',headers={origin:'http://localhost:5173'};
  const post=async(path:string,data:object)=>{const r=await page.request.post(api+path,{headers,data});expect(r.ok(),await r.text()).toBe(true);return r.json();};
  await post('/login',{username:'browser_admin',password:'browser-test-password-123'});
  const invite=(await post('/admin/invites',{})).invite;await post('/logout',{});
  await post('/register',{username:'browser_quest',password:'browser-quest-password-123',invite});await post('/login',{username:'browser_quest',password:'browser-quest-password-123'});
  await post('/characters',{name:'Tower Hero',classId:'berserker'});
  const char=(await (await page.request.get(api+'/me')).json()).character;
  await owner.query('INSERT INTO er.progression(character_id,exp) VALUES($1,400) ON CONFLICT(character_id) DO UPDATE SET exp=400',[char.id]);
  await page.goto('/');const hunt=page.getByRole('region',{name:'Săn quái nhận thưởng',exact:true}),journal=page.getByRole('region',{name:'Nhật ký nhiệm vụ',exact:true});
  await journal.getByRole('button',{name:'Mở nhiệm vụ'}).click();const first=journal.getByTestId('quest-m01');await expect(first.getByRole('button')).toBeDisabled();await expect(first.getByRole('progressbar')).toHaveAttribute('aria-valuenow','0');
  await hunt.getByRole('button',{name:'Mở săn quái'}).click();await hunt.getByLabel('Vũ khí bản đồ').selectOption('sword');
  async function win(){
   const response=page.waitForResponse(r=>r.url().endsWith('/api/progression/battle/start')&&r.request().method()==='POST');
   await hunt.getByRole('button',{name:'Vào bản đồ chiến đấu'}).click();const r=await response;expect(r.status()).toBe(200);const b=await r.json();
   await expect(hunt.getByTestId('spatial-outcome')).toHaveText('Đang đấu');await expect(hunt.getByTestId('spatial-canvas')).toHaveAttribute('data-ready','ready',{timeout:15000});
   const now=Number((await owner.query('SELECT floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS ms')).rows[0].ms);
   const state={...b.state,now,simAt:now,player:{x:200,y:240},target:{x:200,y:240},foe:{x:245,y:240},enemyHp:1,enemyReadyAt:now+100000};
   await owner.query('UPDATE er.progress_battles SET state=$2 WHERE id=$1',[b.id,JSON.stringify(state)]);
   await expect.poll(async()=>{const canvas=hunt.getByTestId('spatial-canvas');const x=Number(await canvas.getAttribute('data-enemy-x')),y=Number(await canvas.getAttribute('data-enemy-y')),px=Number(await canvas.getAttribute('data-x'));return px===200&&y===240&&x>200&&x<=245;}).toBe(true);await expect(hunt.getByRole('progressbar',{name:'HP quái',exact:true})).toHaveAttribute('aria-valuenow','1');
   await hunt.getByRole('button',{name:'1 · Tấn công bản đồ',exact:true}).click();await expect(hunt.getByTestId('spatial-outcome')).toHaveText('Chiến thắng');return b;
  }
  await win();await expect(first.getByRole('progressbar')).toHaveAttribute('aria-valuenow','1');await expect(first.getByRole('button')).toBeEnabled();await first.getByRole('button',{name:'Nhận thưởng'}).click();await expect(journal.getByTestId('quest-receipt')).toContainText('+60 EXP · +40 Gold');await expect(first.getByRole('button')).toHaveText('Đã nhận');
  await hunt.getByLabel('Chế độ săn').selectOption('tower');await expect(hunt.getByTestId('tower-record')).toContainText('Kỷ lục 0/100');await expect(hunt.getByTestId('tower-record')).toContainText('Tầng kế 1');const tower=await win();expect(tower.state.tower.floor).toBe(1);
  await expect(hunt.getByTestId('hunt-reward')).toContainText('+48 EXP · +24 Gold');await expect(hunt.getByTestId('tower-record')).toContainText('Kỷ lục 1/100');await expect(hunt.getByTestId('tower-record')).toContainText('Tầng kế 2');
  await page.reload();await journal.getByRole('button',{name:'Mở nhiệm vụ'}).click();await expect(journal.getByTestId('quest-m01').getByRole('button')).toHaveText('Đã nhận');
  await hunt.getByRole('button',{name:'Mở săn quái'}).click();await expect(hunt.getByTestId('tower-floor')).toContainText('Tầng 1/100');await expect(hunt.getByTestId('tower-record')).toContainText('Kỷ lục 1/100');
  await page.getByRole('button',{name:'EN',exact:true}).click();await expect(page.getByRole('region',{name:'Quest journal'}).getByTestId('quest-m01').getByRole('button')).toHaveText('Claimed');await expect(page.getByTestId('tower-record')).toContainText('Record 1/100');
  await page.setViewportSize({width:360,height:780});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  assertReceipts: {const counts=(await owner.query("SELECT (SELECT count(*)::int FROM er.quest_claims WHERE character_id=$1) AS quests,(SELECT count(*)::int FROM er.tower_clears WHERE character_id=$1) AS floors",[char.id])).rows[0];expect(counts).toEqual({quests:1,floors:1});}
 }finally{await owner.end();}
});
