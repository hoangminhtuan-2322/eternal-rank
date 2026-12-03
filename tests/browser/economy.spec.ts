import {test,expect} from '@playwright/test';
test('six NPC shops, inventory reload, Gold limits and bilingual mobile layout',async({page})=>{
 test.skip(process.env.ER_BROWSER_DB!=='1','Requires isolated browser database');test.setTimeout(60000);
 await page.goto('/');const a=page.getByRole('region',{name:'Cổng mạo hiểm',exact:true});
 await a.getByLabel('Tên tài khoản').fill('browser_admin');await a.getByLabel('Mật khẩu').fill('browser-test-password-123');await a.getByRole('button',{name:'Đăng nhập',exact:true}).last().click();await expect(a.getByText('browser_admin · Quản trị viên')).toBeVisible();
 if(await a.getByRole('button',{name:'Tạo nhân vật',exact:true}).isVisible()){await a.getByLabel('Tên nhân vật').fill('Market Keeper');await a.getByLabel('Nghề nghiệp').selectOption('elementalist');await a.getByRole('button',{name:'Tạo nhân vật',exact:true}).click();}
 const shop=page.getByRole('region',{name:'Kho đồ & cửa hàng NPC',exact:true});await shop.getByRole('button',{name:'Mở cửa hàng'}).click();
 await expect(shop.getByTestId('shop-gold')).toHaveText('0');const select=shop.getByLabel('Cửa hàng',{exact:true});await expect(select.locator('option')).toHaveCount(6);
 for(const id of ['blade','ranged','arcane','armor','materials','relic']){await select.selectOption(id);await expect(shop.getByRole('button',{name:/^Mua /}).first()).toBeDisabled();}
 await page.reload();await shop.getByRole('button',{name:'Mở cửa hàng'}).click();await expect(shop.getByTestId('shop-gold')).toHaveText('0');
 await page.getByRole('button',{name:'EN',exact:true}).click();const english=page.getByRole('region',{name:'Inventory & NPC shops',exact:true});await expect(english.getByText('Equipment power',{exact:true})).toBeVisible();await page.setViewportSize({width:360,height:780});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});
