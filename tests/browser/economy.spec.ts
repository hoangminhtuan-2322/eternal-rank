import {test,expect} from '@playwright/test';
import {openDb} from '../../apps/server/src/db.ts';
test('six NPC shops, inventory reload, Gold limits and bilingual mobile layout',async({page})=>{
 test.skip(process.env.ER_BROWSER_DB!=='1','Requires isolated browser database');test.setTimeout(60000);
 await page.goto('/');const a=page.getByRole('region',{name:'Cổng mạo hiểm',exact:true});
 await a.getByLabel('Tên tài khoản').fill('browser_admin');await a.getByLabel('Mật khẩu',{exact:true}).fill('browser-test-password-123');await a.getByRole('button',{name:'Đăng nhập',exact:true}).last().click();await expect(a.getByText('browser_admin · Quản trị viên')).toBeVisible();
 if(await a.getByRole('button',{name:'Tạo nhân vật',exact:true}).isVisible()){await a.getByLabel('Tên nhân vật').fill('Market Keeper');await a.getByLabel('Nghề nghiệp').selectOption('elementalist');await a.getByRole('button',{name:'Tạo nhân vật',exact:true}).click();}
 const shop=page.getByRole('region',{name:'Kho đồ & cửa hàng NPC',exact:true});await shop.getByRole('button',{name:'Mở cửa hàng'}).click();
 await expect(shop.getByTestId('shop-gold')).toHaveText('0');const select=shop.getByLabel('Cửa hàng',{exact:true});await expect(select.locator('option')).toHaveCount(6);
 for(const id of ['blade','ranged','arcane','armor','materials','relic']){await select.selectOption(id);await expect(shop.getByRole('button',{name:/^Mua /}).first()).toBeDisabled();}
 await page.reload();await shop.getByRole('button',{name:'Mở cửa hàng'}).click();await expect(shop.getByTestId('shop-gold')).toHaveText('0');
 await page.getByRole('button',{name:'EN',exact:true}).click();const english=page.getByRole('region',{name:'Inventory & NPC shops',exact:true});await expect(english.getByText('Equipment power',{exact:true})).toBeVisible();await page.setViewportSize({width:360,height:780});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});

test('successful browser purchases, equipment, enhancement, sale and lost-response recovery',async({page})=>{
 test.skip(process.env.ER_BROWSER_DB!=='1','Requires isolated browser database');test.setTimeout(80000);
 const ownerUrl=new URL(process.env.ER_TEST_OWNER_URL||'http://invalid');
 const runtimeUrl=new URL(process.env.DATABASE_URL||'http://invalid');
 if(ownerUrl.protocol!=='postgresql:'||ownerUrl.hostname!=='127.0.0.1'||ownerUrl.port!=='5432'||ownerUrl.pathname!=='/eternal_test'||runtimeUrl.protocol!=='postgresql:'||runtimeUrl.hostname!=='127.0.0.1'||runtimeUrl.port!=='5432'||runtimeUrl.pathname!=='/eternal_browser')throw Error('Disposable loopback browser database required');
 ownerUrl.pathname='/eternal_browser';
 const owner=openDb(ownerUrl.toString());
 try{
  const api='http://localhost:3001/api',headers={origin:'http://localhost:5173'};
  const post=async(path:string,data:object)=>{const r=await page.request.post(api+path,{headers,data});expect(r.ok(),await r.text()).toBe(true);return r.json();};
  await post('/login',{username:'browser_admin',password:'browser-test-password-123'});
  const invite=(await post('/admin/invites',{})).invite;
  await post('/logout',{});
  await post('/register',{username:'browser_market',password:'browser-market-password-123',invite});
  await post('/login',{username:'browser_market',password:'browser-market-password-123'});
  await post('/characters',{name:'Market Hero',classId:'ranger'});
  const character=(await (await page.request.get(api+'/me')).json()).character;
  // A test-only starting balance, not a public grant endpoint or a live account.
  await owner.query('INSERT INTO er.progression(character_id,gold) VALUES($1,1000) ON CONFLICT(character_id) DO UPDATE SET gold=1000',[character.id]);
  await page.goto('/');
  const shop=page.getByRole('region',{name:'Kho đồ & cửa hàng NPC',exact:true});
  const open=()=>shop.getByRole('button',{name:'Mở cửa hàng',exact:true}).click();
  const gold=shop.getByTestId('shop-gold'),gear=shop.getByTestId('gear-row');
  const buy=(id:string)=>shop.getByTestId('shop-item-'+id).getByRole('button');
  const select=shop.getByLabel('Cửa hàng',{exact:true});
  await open();await expect(gold).toHaveText('1000');
  // Commit one real command, then discard its HTTP response. Reload must preserve its ID.
  let lostId='',committedStatus=0;
  await page.route('**/api/economy/command',async route=>{
   if(route.request().method()!=='POST'){await route.continue();return;}
   lostId=route.request().postDataJSON().requestId;
   const actual=await route.fetch();committedStatus=actual.status();await route.abort('failed');
  });
  await buy('sword_0').click();
  const retry=shop.getByRole('button',{name:'Thử lại giao dịch cũ',exact:true});
  await expect(retry).toBeEnabled();expect(committedStatus).toBe(200);expect(lostId).toMatch(/^[0-9a-f-]{36}$/);
  await page.unroute('**/api/economy/command');await page.reload();await open();
  await expect(gold).toHaveText('900');await expect(gear).toHaveCount(1);
  const replay=page.waitForResponse(r=>r.url().endsWith('/api/economy/command')&&r.request().method()==='POST');
  await retry.click();const replayed=await replay;expect(replayed.status()).toBe(200);expect(replayed.request().postDataJSON().requestId).toBe(lostId);await expect(retry).toHaveCount(0);
  await expect(gold).toHaveText('900');await expect(gear).toHaveCount(1);
  await select.selectOption('materials');
  await shop.getByRole('spinbutton').fill('6');await buy('ore').click();await expect(gold).toHaveText('780');await expect(shop.getByTestId('material-ore')).toContainText('× 6');
  await shop.getByRole('spinbutton').fill('1');await buy('crystal').click();await expect(gold).toHaveText('680');await expect(shop.getByTestId('material-crystal')).toContainText('× 1');
  await gear.getByRole('button',{name:'Trang bị',exact:true}).click();await expect(gear).toContainText('Đang mặc');await expect(gear.getByRole('button',{name:'Bán · 40',exact:true})).toBeDisabled();
  await gear.getByRole('button',{name:'Cường hóa',exact:true}).click();await expect(gold).toHaveText('655');await expect(gear.locator('strong')).toContainText('+1');await expect(shop.getByTestId('material-ore')).toContainText('× 5');
  await shop.getByTestId('material-ore').getByRole('button',{name:'Bán nguyên liệu',exact:true}).click();await expect(gold).toHaveText('663');await expect(shop.getByTestId('material-ore')).toContainText('× 4');
  await gear.getByRole('button',{name:'Tháo',exact:true}).click();await expect(gear.getByRole('button',{name:'Bán · 40',exact:true})).toBeEnabled();
  await gear.getByRole('button',{name:'Bán · 40',exact:true}).click();await expect(gold).toHaveText('703');await expect(gear).toHaveCount(0);
  await shop.getByText('Nhật ký giao dịch',{exact:true}).click();await expect(shop.locator('.masteryRows > div')).toHaveCount(8);
  await page.reload();await open();await expect(gold).toHaveText('703');await expect(gear).toHaveCount(0);await expect(shop.getByTestId('material-ore')).toContainText('× 4');await expect(shop.getByTestId('material-crystal')).toContainText('× 1');
  await expect(page.getByRole('region',{name:'Cổng mạo hiểm',exact:true}).getByText('EXP: 0 · Vàng: 703')).toBeVisible();
  const receipts=(await owner.query('SELECT count(*)::int AS n FROM er.economy_ledger WHERE character_id=$1',[character.id])).rows[0].n;expect(receipts).toBe(8);
 }finally{await owner.end();}
});
