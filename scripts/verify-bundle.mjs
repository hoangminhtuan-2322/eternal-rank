import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gzipSync} from 'node:zlib';

export const deferredSources=['combat','spatial','progression','season','leaderboard','marketplace','pvp','quest','economy','admin'].map(name=>`src/${name}-panel.tsx`);
export function inspectBundle(manifest,readAsset,{baseline=false,moduleChunks}={}){
 const entry=Object.keys(manifest).find(key=>key==='index.html'&&manifest[key].isEntry);
 if(!entry)throw Error('Missing index.html entry');
 function closure(roots,dynamic){
  const seen=new Set(),stack=[...roots];
  while(stack.length){
   const key=stack.pop();if(seen.has(key))continue;
   const item=manifest[key];if(!item)throw Error(`Missing manifest entry: ${key}`);
   seen.add(key);stack.push(...(item.imports??[]));
   if(dynamic)stack.push(...(item.dynamicImports??[]));
  }
  return seen;
 }
 const files=keys=>new Set([...keys].map(key=>manifest[key].file).filter(file=>typeof file==='string'&&file.endsWith('.js')));
 const initial=files(closure([entry],false)),reachable=closure([entry],true),reachableFiles=files(reachable);
 // The actual build must supply module membership, not infer identity from chunk names.
 // Manifest-only mode is retained for older baselines and existing graph fixtures.
 function sourceKeys(source){
  if(moduleChunks===undefined)return reachable.has(source)?[source]:[];
  const outputs=moduleChunks?.[source];
  if(!Array.isArray(outputs)||!outputs.length)return [];
  const keys=[];
  for(const file of outputs){
   if(!reachableFiles.has(file))throw Error(`Unreachable module output: ${source}`);
   keys.push(...[...reachable].filter(key=>manifest[key].file===file));
  }
  return keys;
 }
 const genesis=sourceKeys('src/genesis.ts');
 if(!genesis.length)throw Error('Missing reachable guest scene');
 const guest=files(closure([entry,...genesis],false));
 let deferredModules=0;const deferredFiles=new Set();
 for(const source of deferredSources){
  const keys=sourceKeys(source);
  if(!keys.length){if(baseline)continue;throw Error(`Missing reachable deferred module: ${source}`);}
  const outputs=files(keys);
  if([...outputs].some(file=>guest.has(file))){if(baseline)continue;throw Error(`Deferred module is eagerly loaded: ${source}`);}
  for(const file of outputs)deferredFiles.add(file);
  deferredModules++;
 }
 function size(set){let raw=0,gzip=0;for(const file of set){const content=readAsset(file);raw+=content.length;gzip+=gzipSync(content,{level:9}).length;}return {files:set.size,rawBytes:raw,gzipBytes:gzip};}
 return {initialJavaScript:size(initial),guestSceneJavaScript:size(guest),reachableJavaScript:size(reachableFiles),deferredModules,deferredFiles:[...deferredFiles].sort()};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const args=process.argv.slice(2),baseline=args.includes('--baseline');
 const root=resolve(args.find(arg=>arg!=='--baseline')??'apps/client/dist');
 const manifest=JSON.parse(readFileSync(resolve(root,'.vite/manifest.json'),'utf8'));
 const moduleChunks=baseline?undefined:JSON.parse(readFileSync(resolve(root,'.vite/module-chunks.json'),'utf8'));
 const report=inspectBundle(manifest,file=>readFileSync(resolve(root,file)),{baseline,moduleChunks});
 console.log(JSON.stringify(report,null,2));
}
