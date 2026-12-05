import test from 'node:test';
import assert from 'node:assert/strict';
import {deferredSources,inspectBundle} from '../scripts/verify-bundle.mjs';

function fixture(){
 const manifest:Record<string,{file:string;isEntry?:boolean;imports?:string[];dynamicImports?:string[]}>={
  'index.html':{file:'assets/index.js',isEntry:true,imports:['_shared.js'],dynamicImports:[...deferredSources,'src/genesis.ts']},
  '_shared.js':{file:'assets/shared.js'},
  'src/genesis.ts':{file:'assets/genesis.js',imports:['_shared.js']},
 };
 for(const source of deferredSources)manifest[source]={file:'assets/'+source.split('/')[1].replace('.tsx','.js'),imports:['_shared.js']};
 return manifest;
}
const readAsset=()=>Buffer.from('fixture');
test('bundle inspection deduplicates shared JS and checks deferred reachability',()=>{
 const report=inspectBundle(fixture(),readAsset);
 assert.equal(report.initialJavaScript.files,2);
 assert.equal(report.initialJavaScript.rawBytes,14);
 assert.equal(report.reachableJavaScript.files,13);
 assert.equal(report.guestSceneJavaScript.files,3);
 assert.equal(report.deferredModules,10);
 assert.ok(report.initialJavaScript.gzipBytes>0);
});
test('bundle inspection rejects an eager player module',()=>{
 const manifest=fixture();manifest['index.html'].imports!.push(deferredSources[0]);
 assert.throws(()=>inspectBundle(manifest,readAsset),/eagerly loaded/);
});
test('bundle inspection rejects missing or unreachable modules',()=>{
 const missing=fixture();delete missing[deferredSources[0]];
 assert.throws(()=>inspectBundle(missing,readAsset),/Missing manifest entry/);
 const unreachable=fixture();unreachable['index.html'].dynamicImports=[...deferredSources.slice(1),'src/genesis.ts'];
 assert.throws(()=>inspectBundle(unreachable,readAsset),/Missing reachable deferred module/);
});
test('bundle inspection rejects a deferred module sharing an eager output file',()=>{
 const manifest=fixture();manifest[deferredSources[0]].file='assets/shared.js';
 assert.throws(()=>inspectBundle(manifest,readAsset),/eagerly loaded/);
});
test('bundle inspection rejects modules eagerly pulled by the guest scene',()=>{
 const manifest=fixture();manifest['src/genesis.ts'].imports!.push(deferredSources[0]);
 assert.throws(()=>inspectBundle(manifest,readAsset),/eagerly loaded/);
 assert.equal(inspectBundle(manifest,readAsset,{baseline:true}).deferredModules,9);
});

test('module inventory resolves a non-facade spatial chunk without guessing its name',()=>{
 const manifest=fixture(),source='src/spatial-panel.tsx',alias='_shared-arbitrary.js';
 const moduleChunks=Object.fromEntries([...deferredSources,'src/genesis.ts'].map(s=>[s,[manifest[s].file]]));
 manifest[alias]=manifest[source];delete manifest[source];
 manifest['index.html'].dynamicImports=manifest['index.html'].dynamicImports!.map(s=>s===source?alias:s);
 const report=inspectBundle(manifest,readAsset,{moduleChunks});
 assert.equal(report.deferredModules,10);assert.ok(report.deferredFiles.includes(manifest[alias].file));
});
test('module inventory rejects missing, unreachable, and eager module copies',()=>{
 const manifest=fixture(),source='src/spatial-panel.tsx';
 const moduleChunks=Object.fromEntries([...deferredSources,'src/genesis.ts'].map(s=>[s,[manifest[s].file]]));
 assert.throws(()=>inspectBundle(manifest,readAsset,{moduleChunks:{...moduleChunks,[source]:[]}}),/Missing reachable deferred module/);
 assert.throws(()=>inspectBundle(manifest,readAsset,{moduleChunks:{...moduleChunks,[source]:['assets/missing.js']}}),/Unreachable module output/);
 assert.throws(()=>inspectBundle(manifest,readAsset,{moduleChunks:{...moduleChunks,[source]:[...moduleChunks[source],'assets/index.js']}}),/eagerly loaded/);
});
