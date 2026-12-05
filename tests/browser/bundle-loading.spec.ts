import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {deferredSources} from '../../scripts/verify-bundle.mjs';

test('guest starts the world without downloading signed-in panels',async({page})=>{
 const manifest=JSON.parse(readFileSync(new URL('../../apps/client/dist/.vite/manifest.json',import.meta.url),'utf8'));
 const deferred=new Set<string>();
 for(const source of deferredSources){
  expect(manifest[source],source).toBeDefined();
  deferred.add('/'+manifest[source].file);
 }
 const requested=new Set<string>();
 page.on('request',request=>requested.add(new URL(request.url()).pathname));
 await page.goto('/');
 await expect(page.locator('[data-scene]')).toHaveAttribute('data-scene','ready',{timeout:15000});
 for(const file of deferred)expect(requested.has(file),file).toBe(false);
});
