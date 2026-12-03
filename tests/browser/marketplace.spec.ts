import {test,expect} from '@playwright/test';
import {openDb} from '../../apps/server/src/db.ts';
test('real marketplace listing, purchase, delivery, seller payout and reload',async({page})=>{
 test.skip(process.env.ER_BROWSER_DB!=='1','Requires isolated browser database');test.setTimeout(80000);
 const ownerUrl=new URL(process.env.ER_TEST_OWNER_URL||'http://invalid'),runtimeUrl=new URL(process.env.DATABASE_URL||'http://invalid');
 if(ownerUrl.protocol!=='postgresql:'||ownerUrl.hostname!=='127.0.0.1'||ownerUrl.port!=='5432'||ownerUrl.pathname!=='/eternal_test'||runtimeUrl.protocol!=='postgresql:'||runtimeUrl.hostname!=='127.0.0.1'||runtimeUrl.port!=='5432'||runtimeUrl.pathname!=='/eternal_browser')throw Error('Disposable loopback browser database required');
 ownerUrl.pathname='/eternal_browser';const owner=openDb(ownerUrl.toString());
 try{
  const api='http://localhost:3001/api',headers={origin:'http://localhost:5173'};
  const post=async(path:string,data:object)=>{const r=await page.request.post(api+path,{headers,data});expect(r.ok(),await r.text()).toBe(true);return r.json();};
  await post('/login',{username:'browser_admin',password:'browser-test-password-123'});
  const first=(await post('/admin/invites',{})).invite,second=(await post('/admin/invites',{})).invite;await post('/logout',{});
  const login=async(name:string)=>post('/login',{username:name,password:'browser-marketplace-password-123'});
  await post('/register',{username:'market_seller',password:'browser-marketplace-password-123',invite:first});await login('market_seller');
  const seller=(await post('/characters',{name:'Market Seller',classId:'ranger'})).character;
  const gear=(await owner.query("INSERT INTO er.inventory_gear(character_id,item_id,slot,upgrade) VALUES($1,'sword_0','weapon',2) RETURNING id",[seller.id])).rows[0].id;
  const panel=page.getByRole('region',{name:'Chợ người chơi',exact:true}),open=()=>panel.getByRole('button',{name:'Mở Marketplace',exact:true}).click();
  await page.goto('/');await open();await panel.getByLabel('Trang bị ký quỹ',{exact:true}).selectOption(gear);await panel.getByLabel('Giá Gold',{exact:true}).fill('200');
  const listed=page.waitForResponse(r=>r.url().endsWith('/api/marketplace/command')&&r.request().method()==='POST');await panel.getByRole('button',{name:'Tạo lệnh',exact:true}).click();const response=await listed;expect(response.status()).toBe(200);const order=(await response.json()).receipt.orderId;await expect(panel.getByTestId('market-order-'+order)).toBeVisible();
  await post('/logout',{});await post('/register',{username:'market_buyer',password:'browser-marketplace-password-123',invite:second});await login('market_buyer');
  const buyer=(await post('/characters',{name:'Market Buyer',classId:'berserker'})).character;
  await owner.query('INSERT INTO er.progression(character_id,gold) VALUES($1,1000) ON CONFLICT(character_id) DO UPDATE SET gold=1000',[buyer.id]);
  await page.reload();await open();await expect(panel.getByTestId('market-gold')).toHaveText('1000');
  await panel.getByTestId('market-order-'+order).getByRole('button',{name:'Mua ngay',exact:true}).click();await expect(panel.getByTestId('market-gold')).toHaveText('800');await expect(panel.getByTestId('market-delivery')).toHaveCount(1);
  await page.reload();await open();await expect(panel.getByTestId('market-delivery')).toHaveCount(1);await panel.getByTestId('market-delivery').getByRole('button',{name:'Nhận trang bị',exact:true}).click();await expect(panel.getByTestId('market-delivery')).toHaveCount(0);
  const shop=page.getByRole('region',{name:'Kho đồ & cửa hàng NPC',exact:true});await shop.getByRole('button',{name:'Mở cửa hàng',exact:true}).click();await expect(shop.getByTestId('gear-row')).toHaveCount(1);await expect(shop.getByTestId('gear-row')).toContainText('+2');
  await post('/logout',{});await login('market_seller');await page.reload();await open();
  await expect(panel.getByTestId('market-credit')).toContainText('190 Gold');await panel.getByTestId('market-credit').getByRole('button',{name:'Nhận Gold',exact:true}).click();await expect(panel.getByTestId('market-gold')).toHaveText('190');await expect(panel.getByTestId('market-credit')).toHaveCount(0);
  await expect(panel.getByTestId('market-history')).toHaveCount(1);await page.getByRole('button',{name:'EN',exact:true}).click();await expect(page.getByRole('region',{name:'Player marketplace',exact:true})).toBeVisible();
  await page.setViewportSize({width:360,height:780});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  const g=(await owner.query('SELECT character_id,upgrade FROM er.inventory_gear WHERE id=$1',[gear])).rows;expect(g).toEqual([{character_id:buyer.id,upgrade:2}]);expect((await owner.query('SELECT count(*)::int n FROM er.market_trades WHERE order_id=$1',[order])).rows[0].n).toBe(1);
 }finally{await owner.end();}
});
