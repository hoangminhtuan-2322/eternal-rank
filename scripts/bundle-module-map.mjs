import {isAbsolute,relative,sep} from 'node:path';

// Rollup records actual module membership even for chunks without a facade.
export function collectModuleChunks(root,bundle){
 const modules=new Map();
 for(const chunk of Object.values(bundle)){
  if(chunk.type!=='chunk')continue;
  for(const id of Object.keys(chunk.modules)){
   if(!isAbsolute(id))continue;
   const source=relative(root,id).split(sep).join('/');
   if(!/^src\/.+\.(ts|tsx)$/.test(source))continue;
   const files=modules.get(source)??new Set();files.add(chunk.fileName);modules.set(source,files);
  }
 }
 return Object.fromEntries([...modules].sort(([a],[b])=>a.localeCompare(b)).map(([source,files])=>[source,[...files].sort()]));
}
