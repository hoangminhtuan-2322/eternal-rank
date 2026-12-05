import assert from 'node:assert/strict';
import {mkdtemp,mkdir,rm,symlink,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {buildApp} from '../apps/server/src/app.ts';

test('beta client serves its own page and generated assets alongside the API',async()=>{
 const root=await mkdtemp(join(tmpdir(),'er-beta-client-'));
 const folder=join(root,'assets');
 await mkdir(folder);
 await writeFile(join(root,'index.html'),'<script type="module" src="/assets/game-xyz.js"></script>');
 await writeFile(join(folder,'game-xyz.js'),'export const game = true;');
 const image=Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA','base64');
 await writeFile(join(folder,'training-cloister-xyz.webp'),image);
 await writeFile(join(folder,'notes.txt'),'fixture not for delivery');
 await symlink(join(root,'index.html'),join(folder,'linked.js'));
 const app=await buildApp({clientRoot:root});
 try {
  const page=await app.inject('/');
  assert.equal(page.statusCode,200);
  assert.match(String(page.headers['content-type']),/^text\/html/);
  assert.match(String(page.headers['content-security-policy']),/default-src 'self'/);
  assert.equal(page.headers['cache-control'],'no-store');
  const javascript=await app.inject('/assets/game-xyz.js');
  assert.equal(javascript.body,'export const game = true;');
  assert.match(String(javascript.headers['cache-control']),/immutable/);
  const artwork=await app.inject('/assets/training-cloister-xyz.webp');
  assert.equal(artwork.statusCode,200);
  assert.equal(artwork.headers['content-type'],'image/webp');
  assert.match(String(artwork.headers['cache-control']),/immutable/);
  assert.deepEqual(artwork.rawPayload,image);
  for(const path of ['/assets/notes.txt','/assets/linked.js','/assets/missing.js','/assets/missing.webp']){
   assert.equal((await app.inject(path)).statusCode,404,path);
  }
  const health=await app.inject('/health');
  assert.equal(health.statusCode,200);
  assert.equal(health.headers['cache-control'],'no-store');
  assert.match(String(health.headers['content-security-policy']),/default-src 'none'/);
 } finally {
  await app.close();
  await rm(root,{recursive:true,force:true});
 }
});
