import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {collectModuleChunks} from '../scripts/bundle-module-map.mjs';

test('collect actual Rollup module membership, including multiple chunks and no facade',()=>{
 const root=resolve('fixture'),panel=resolve(root,'src/spatial-panel.tsx'),scene=resolve(root,'src/genesis.ts');
 const bundle={a:{type:'chunk',fileName:'assets/a.js',facadeModuleId:null,modules:{[panel]:{},[scene]:{},[resolve(root,'../outside.ts')]:{},'virtual:module':{}}},b:{type:'chunk',fileName:'assets/b.js',modules:{[panel]:{}}},c:{type:'asset',fileName:'style.css'}};
 assert.deepEqual(collectModuleChunks(root,bundle),{'src/genesis.ts':['assets/a.js'],'src/spatial-panel.tsx':['assets/a.js','assets/b.js']});
});
