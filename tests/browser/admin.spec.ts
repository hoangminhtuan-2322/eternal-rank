import {test,expect} from '@playwright/test';
import {openDb} from '../../apps/server/src/db.ts';
import {createBrowserActor,useBrowserActor} from './actor-fixture.ts';
import {randomToken,tokenHash} from '../../apps/server/src/crypto.ts';
test('admin dashboard, audited suspension and restoration, delegated read-only view',async({page})=>{
 test.skip(process.env.ER_BROWSER_DB!=='1','Requires isolated browser database');test.setTimeout(60000);
 const ownerUrl=new URL(process.env.ER_TEST_OWNER_URL||'http://invalid'),runtimeUrl=new URL(process.env.DATABASE_URL||'http://invalid');
 if(ownerUrl.protocol!=='postgresql:'||ownerUrl.hostname!=='127.0.0.1'||ownerUrl.port!=='5432'||ownerUrl.pathname!=='/eternal_test'||runtimeUrl.protocol!=='postgresql:'||runtimeUrl.hostname!=='127.0.0.1'||runtimeUrl.port!=='5432'||runtimeUrl.pathname!=='/eternal_browser')throw Error('Disposable loopback browser database required');
 ownerUrl.pathname='/eternal_browser';const owner=openDb(ownerUrl.toString());
 try{
  const p=await createBrowserActor(owner,'admin_subject','Admin Subject','ranger'),token=randomToken(),admin=(await owner.query("SELECT id FROM er.users WHERE username='browser_admin' AND role='admin'")).rows[0].id;
  await owner.query("INSERT INTO er.sessions(token_hash,user_id,expires_at) VALUES($1,$2,clock_timestamp()+interval '1 hour')",[tokenHash(token),admin]);
  await useBrowserActor(page,{token});await page.goto('/');
  const panel=page.getByRole('region',{name:'Trung tâm quản trị',exact:true});await panel.getByRole('button',{name:'Mở quản trị',exact:true}).click();await expect(panel.getByTestId('admin-schema')).toHaveText('11');await expect(panel.getByTestId('admin-duplicate_asset_ids')).toHaveText('0');
  await panel.getByRole('button',{name:'Người chơi',exact:true}).click();const row=panel.getByTestId('admin-player-admin_subject');await expect(row).toBeVisible();
  await row.getByRole('button',{name:'Đình chỉ tài khoản',exact:true}).click();await panel.getByTestId('admin-confirm').getByRole('button',{name:'Xác nhận',exact:true}).click();await expect(row.getByRole('button',{name:'Khôi phục tài khoản',exact:true})).toBeVisible();
  await row.getByRole('button',{name:'Khôi phục tài khoản',exact:true}).click();await panel.getByTestId('admin-confirm').getByRole('button',{name:'Xác nhận',exact:true}).click();await expect(row.getByRole('button',{name:'Đình chỉ tài khoản',exact:true})).toBeVisible();
  await panel.getByRole('button',{name:'Nhật ký kiểm toán',exact:true}).click();await expect(panel.getByTestId('admin-audit').first()).toContainText('account_restored');
  await panel.getByRole('button',{name:'Người chơi',exact:true}).click();await row.getByRole('button',{name:'Đổi quyền',exact:true}).click();await panel.getByTestId('admin-confirm').getByLabel('Đổi quyền',{exact:true}).selectOption('auditor');await panel.getByTestId('admin-confirm').getByRole('button',{name:'Xác nhận',exact:true}).click();await expect(row).toContainText('Kiểm toán viên');
  // Existing actor sessions were revoked. Issue a fresh disposable session to simulate re-login.
  const fresh=randomToken(),uid=(await owner.query('SELECT owner_id FROM er.characters WHERE id=$1',[p.id])).rows[0].owner_id;
  await owner.query("INSERT INTO er.sessions(token_hash,user_id,expires_at) VALUES($1,$2,clock_timestamp()+interval '1 hour')",[tokenHash(fresh),uid]);
  await useBrowserActor(page,{token:fresh});await page.reload();await panel.getByRole('button',{name:'Mở quản trị',exact:true}).click();await expect(panel.getByTestId('admin-schema')).toHaveText('11');await expect(panel.getByRole('button',{name:'Người chơi',exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'EN',exact:true}).click();await expect(page.getByRole('region',{name:'Admin dashboard',exact:true})).toContainText('Auditor');
  await page.setViewportSize({width:360,height:780});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  expect((await owner.query('SELECT count(*)::int n FROM er.audit_events WHERE target_id=$1',[uid])).rows[0].n).toBe(3);
 }finally{await owner.end();}
});
