import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gzipSync} from 'node:zlib';

export const deferredSources=['combat','spatial','progression','season','leaderboard','marketplace','pvp','quest','economy','admin'].map(name=>`src/${name}-panel.tsx`);
export function inspectBundle(manifest,readAsset,{baseline=false}={}){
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
 const initial=files(closure([entry],false)),reachable=closure([entry],true);
 const genesis='src/genesis.ts';
 if(!reachable.has(genesis))throw Error('Missing reachable guest scene');
 const guest=files(closure([entry,genesis],false));
 let deferredModules=0;
 for(const source of deferredSources){
  const item=manifest[source];
  if(!item||!reachable.has(source)){if(baseline)continue;throw Error(`Missing reachable deferred module: ${source}`);}
  if(guest.has(item.file)){if(baseline)continue;throw Error(`Deferred module is eagerly loaded: ${source}`);}
  deferredModules++;
 }
 function size(set){let raw=0,gzip=0;for(const file of set){const content=readAsset(file);raw+=content.length;gzip+=gzipSync(content,{level:9}).length;}return {files:set.size,rawBytes:raw,gzipBytes:gzip};}
 return {initialJavaScript:size(initial),guestSceneJavaScript:size(guest),reachableJavaScript:size(files(reachable)),deferredModules};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const args=process.argv.slice(2);
 const root=resolve(args.find(arg=>arg!=='--baseline')??'apps/client/dist');
 const manifest=JSON.parse(readFileSync(resolve(root,'.vite/manifest.json'),'utf8'));
 const report=inspectBundle(manifest,file=>readFileSync(resolve(root,file)),{baseline:args.includes('--baseline')});
 console.log(JSON.stringify(report,null,2));
}
