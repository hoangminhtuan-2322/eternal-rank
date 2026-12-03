import {test,expect} from '@playwright/test';
test('progression panel, locked idle, authenticated hunt and reload',async({page})=>{
 test.skip(process.env.ER_BROWSER_DB!=='1','Requires isolated browser database');test.setTimeout(65000);
 await page.goto('/');const account=page.getByRole('region',{name:'Cổng mạo hiểm',exact:true});await account.getByLabel('Tên tài khoản').fill('browser_admin');await account.getByLabel('Mật khẩu').fill('browser-test-password-123');await account.getByRole('button',{name:'Đăng nhập',exact:true}).last().click();await expect(account.getByText('browser_admin · Quản trị viên')).toBeVisible();
 if(await account.getByRole('button',{name:'Tạo nhân vật',exact:true}).isVisible()){await account.getByLabel('Tên nhân vật').fill('Progress Keeper');await account.getByLabel('Nghề nghiệp').selectOption('elementalist');await account.getByRole('button',{name:'Tạo nhân vật',exact:true}).click();}
 const progress=page.getByRole('region',{name:'Tiến trình nhân vật',exact:true});
 await expect(progress.getByText('Lực chiến',{exact:true})).toBeVisible();await expect(progress.getByRole('button',{name:'Bắt đầu Idle'})).toBeDisabled();await expect(progress.getByRole('button',{name:'Sức mạnh +1'})).toBeDisabled();
 const hunt=page.getByRole('region',{name:'Săn quái nhận thưởng',exact:true});await hunt.getByRole('button',{name:'Mở săn quái'}).click();await hunt.getByRole('button',{name:'Vào bản đồ chiến đấu'}).click();await expect(hunt.getByTestId('spatial-canvas')).toHaveAttribute('data-ready','ready',{timeout:15000});await page.reload();await hunt.getByRole('button',{name:'Mở săn quái'}).click();await expect(hunt.getByTestId('spatial-outcome')).toHaveText('Đang đấu');
 await hunt.getByRole('button',{name:'Thoát trận bản đồ'}).click();await expect(hunt.getByTestId('spatial-outcome')).not.toHaveText('Đang đấu');
 await page.getByRole('button',{name:'EN',exact:true}).click();await expect(page.getByRole('region',{name:'Character progression',exact:true}).getByText('Combat power',{exact:true})).toBeVisible();await page.setViewportSize({width:360,height:780});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});
