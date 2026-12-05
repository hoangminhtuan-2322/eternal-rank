import {test,expect} from '@playwright/test';
test('active arena, all eight weapons, server damage and mobile controls',async({page})=>{
 test.skip(process.env.ER_BROWSER_DB!=='1','Requires isolated browser database');
 // Keep all eight weapon/asset/server assertions; reduce unrelated exploration frame rate.
 test.setTimeout(150000);
 await page.addInitScript(()=>{if(!localStorage.getItem('er.graphics.v1'))localStorage.setItem('er.graphics.v1',JSON.stringify({fps:30,quality:'high',reduced:true}));});
 await page.goto('/');
 const account=page.getByRole('region',{name:'Cổng mạo hiểm',exact:true});
 await account.getByLabel('Tên tài khoản').fill('browser_admin');
 await account.getByLabel('Mật khẩu',{exact:true}).fill('browser-test-password-123');
 await account.getByRole('button',{name:'Đăng nhập',exact:true}).last().click();
 await expect(account.getByText('browser_admin · Quản trị viên')).toBeVisible();
 if(await account.getByRole('button',{name:'Tạo nhân vật',exact:true}).isVisible()){
  await account.getByLabel('Tên nhân vật').fill('Arena Keeper');
  await account.getByLabel('Nghề nghiệp').selectOption('elementalist');
  await account.getByRole('button',{name:'Tạo nhân vật',exact:true}).click();
 }
 const arena=page.getByRole('region',{name:'Đấu trường tập luyện',exact:true});
 await expect(arena).toBeVisible();
 const selector=arena.getByLabel('Vũ khí tập luyện',{exact:true});
 const cases=[['sword','arc'],['greatsword','cleave'],['dagger','double'],['spear','thrust'],['bow','arrow'],['crossbow','bolt'],['staff','orb'],['spellblade','rune']] as const;
 for(const [weapon,effect] of cases){
  await selector.selectOption(weapon);
  const backdrop=weapon==='sword'
   ? page.waitForResponse(response=>/\/assets\/training-cloister-[^/]+\.webp$/.test(new URL(response.url()).pathname))
   : undefined;
  await arena.getByRole('button',{name:'Bắt đầu tập luyện',exact:true}).click();
  await expect(arena.getByTestId('battle-outcome')).toHaveText('Đang chiến đấu');
  if(backdrop){
   const image=await backdrop;
   expect(image.ok()).toBe(true);
   expect(image.headers()['content-type']).toContain('image/webp');
  }
  const attack=arena.getByRole('button',{name:'Đánh thường',exact:true});
  const approach=arena.getByRole('button',{name:'Tiến gần',exact:true});
  if(['sword','greatsword','dagger','spear','spellblade'].includes(weapon)){
   await approach.click();
   // The enemy closes the remaining distance while the player recovers.
  }
  await attack.click();
  await expect(arena.locator('svg.combatArt')).toHaveAttribute('data-effect',effect);
  const visuals={sword:'silver',greatsword:'gold',dagger:'silver',spear:'streak',bow:'streak',crossbow:'streak',staff:'burst',spellblade:'sigil'} as const;
  const layer=arena.locator('.techniqueArt');
  await expect(layer).toHaveAttribute('data-technique',visuals[weapon]);
  await expect(layer.locator('.techniqueSweep, .techniqueTravel')).toHaveAttribute('href',new RegExp('/assets/fx-'+visuals[weapon]+'-'));
  await expect(arena.locator(`svg.combatArt image[href*="/assets/weapon-${weapon}-"]`)).toHaveCount(1);
  await expect(arena.getByRole('progressbar',{name:'Máu đối thủ',exact:true})).not.toHaveAttribute('aria-valuenow','65');
  await arena.getByRole('button',{name:'Rời trận',exact:true}).click();
  await expect(arena.getByTestId('battle-outcome')).not.toHaveText('Đang chiến đấu');
 }
 await selector.selectOption('staff');
 await arena.getByRole('button',{name:'Bắt đầu tập luyện',exact:true}).click();
 const art=arena.locator('svg.combatArt');
 await expect(art).toHaveClass(/reduced/);
 await page.getByText('Đồ họa & hiệu năng',{exact:true}).click();
 const reduced=page.getByLabel('Giảm chuyển động');
 await reduced.uncheck();
 await expect(art).not.toHaveClass(/reduced/);
 await reduced.check();
 await expect(reduced).toBeChecked();
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('er.graphics.v1')??'null')?.reduced)).toBe(true);
 await expect(art).toHaveClass(/reduced/);
 await expect(arena.getByRole('button',{name:'Kỹ năng',exact:true})).toBeEnabled();
 await arena.getByTestId('battle-field').focus();
 const skillResponse=page.waitForResponse(r=>r.url().endsWith('/api/active-training/action')&&r.request().method()==='POST'&&r.request().postDataJSON().action==='skill');
 await page.keyboard.press('2');
 const used=await skillResponse;expect(used.status()).toBe(200);expect((await used.json()).state.mana).toBeLessThan(65);
 await expect(arena.getByRole('progressbar',{name:'Mana',exact:true})).not.toHaveAttribute('aria-valuenow','65');
 await page.reload();await expect(arena.getByTestId('battle-outcome')).toHaveText('Đang chiến đấu');
 await page.setViewportSize({width:360,height:780});
 await expect(arena.getByRole('button',{name:'Phòng thủ',exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 await page.getByRole('button',{name:'EN',exact:true}).click();
 const english=page.getByRole('region',{name:'Training arena',exact:true});
 await expect(english.getByRole('button',{name:'Leave battle',exact:true})).toBeVisible();
 await english.getByRole('button',{name:'Leave battle',exact:true}).click();
 await expect(english.getByTestId('battle-outcome')).not.toHaveText('Fighting');
 const profile=page.getByRole('region',{name:'Adventure gate',exact:true});
 await expect(profile.getByText('EXP: 0 · Gold: 0')).toBeVisible();
});
