import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {inspectBundle,deferredSources} from '../../scripts/verify-bundle.mjs';

test('guest starts the world without downloading signed-in panels',async({page})=>{
 const root=new URL('../../apps/client/dist/',import.meta.url);
 const manifest=JSON.parse(readFileSync(new URL('.vite/manifest.json',root),'utf8'));
 const moduleChunks=JSON.parse(readFileSync(new URL('.vite/module-chunks.json',root),'utf8'));
 const report=inspectBundle(manifest,(file:string)=>readFileSync(new URL(file,root)),{moduleChunks});
 expect(report.deferredModules).toBe(deferredSources.length);
 const requested=new Set<string>();
 page.on('request',request=>requested.add(new URL(request.url()).pathname));
 await page.goto('/');
 await expect(page.locator('[data-scene]')).toHaveAttribute('data-scene','ready',{timeout:15000});
 for(const file of report.deferredFiles)expect(requested.has('/'+file),file).toBe(false);
});
