import {defineConfig,type Plugin} from 'vite';
import {collectModuleChunks} from '../../scripts/bundle-module-map.mjs';

// Diagnostics remain private: the server serves only allowlisted assets.
function moduleInventory():Plugin{
 let root:string;
 return {name:'er-module-inventory',apply:'build',configResolved(config){root=config.root;},generateBundle(_options,bundle){
  this.emitFile({type:'asset',fileName:'.vite/module-chunks.json',source:JSON.stringify(collectModuleChunks(root,bundle),null,2)});
 }};
}
export default defineConfig({build:{manifest:true},plugins:[moduleInventory()]});
