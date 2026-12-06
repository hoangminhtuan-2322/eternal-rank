import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,basename} from 'node:path';
import {EventEmitter} from 'node:events';
import {createContext,SourceTextModule} from 'node:vm';
import {stripTypeScriptTypes} from 'node:module';
const dir=process.env.ER_ATLAS_DIR;
const read=name=>JSON.parse(readFileSync(resolve(dir,name),'utf8'));
const src=new URL('../../apps/client/src/',import.meta.url);
// Actual adapter source; mock only the Phaser loader/texture/image ports, not Phaser itself.
async function loadModule(hostname,flag='1'){
 const ctx=createContext({location:{hostname}}),modules=new Map();
 const module=name=>{
  if(!modules.has(name))modules.set(name,new SourceTextModule(stripTypeScriptTypes(readFileSync(new URL(name,src),'utf8')),{context:ctx,identifier:name,initializeImportMeta:m=>{m.env={VITE_ER_DIRECTIONAL_ATLAS:flag};}}));
  return modules.get(name);
 };
 const root=module('directional-view.ts');await root.link(specifier=>module(basename(specifier)));await root.evaluate();return root.namespace;
}
function fakeScene(mutate=x=>x){
 const files=new Map(),textures=new Map(),queue=[],calls=[],load=new EventEmitter();
 load.json=(key,path)=>{calls.push(['json',key]);queue.push(()=>{const data=mutate(read(basename(path)),key);if(data===undefined)return;files.set(key,data);load.emit('filecomplete-json-'+key,key,'json',data);});return load;};
 load.atlas=(key,path,atlas)=>{calls.push(['atlas',key]);queue.push(()=>{const frames=new Map(Object.entries(atlas.frames).map(([name,f])=>[name,{name,realWidth:f.sourceSize.w,realHeight:f.sourceSize.h,cutWidth:f.frame.w,cutHeight:f.frame.h,trimmed:f.trimmed}]));textures.set(key,{key,has:n=>frames.has(n),get:n=>frames.get(n)});});return load;};
 const component=()=>({visible:true,alpha:1,setVisible(x){this.visible=x;return this;},setAlpha(x){this.alpha=x;return this;}});
 const root={children:[],add(x){this.children.push(x);}},hero={root,body:component(),shadow:component(),rig:{resets:0,resetContacts(){this.resets++;}}};
 const scene={load,cache:{json:{exists:k=>files.has(k),get:k=>files.get(k)}},textures:{exists:k=>textures.has(k),get:k=>textures.get(k)},add:{image(x,y,k,n){return Object.assign(component(),{setOrigin(x,y){this.origin={x,y};return this;},setTexture(k,n){this.texture=textures.get(k);this.frame=this.texture.get(n);return this;}}).setTexture(k,n);}}};
 return {scene,hero,textures,calls,drain(){while(queue.length)queue.shift()();load.emit('complete');}};
}
const idle={dx:0,dy:0,travel:0,running:false,scale:1,reduced:false};
test('nonlocal or disabled atlas never queues files',async()=>{
 for(const [host,flag,reduced] of [['external-rank.onrender.com','1',false],['localhost','0',false],['localhost','1',true]]){
  const api=await loadModule(host,flag),f=fakeScene();api.preloadDirectionalAtlas(f.scene,'ranger',api.explorationActions,reduced);f.drain();assert.equal(f.calls.length,0);const view=api.createDirectionalView(f.scene,f.hero);if(reduced){assert.ok(view);assert.equal(view.update({...idle,reduced:true}),false);assert.equal(f.hero.body.visible,true);}else assert.equal(view,undefined);
 }
});
test('validated local atlas activates and restores painted body on missing frame or unsupported state',async()=>{
 const api=await loadModule('localhost'),f=fakeScene();api.preloadDirectionalAtlas(f.scene,'ranger',api.arenaActions,false);f.drain();
 assert.equal(f.calls.filter(c=>c[0]==='atlas').length,4);
 const view=api.createDirectionalView(f.scene,f.hero);assert.ok(view);
 assert.equal(view.update(idle),true);assert.equal(f.hero.body.visible,false);assert.equal(f.hero.shadow.visible,false);assert.equal(f.hero.root.children.length,1);assert.equal(f.hero.rig.resets,1);
 const image=f.hero.root.children[0];assert.equal(image.origin.x,.5);assert.equal(image.origin.y,.825);
 assert.equal(view.update({...idle,dx:1,dy:0,attack:.5}),true);assert.equal(image.frame.name,'E/attack/06');assert.equal(f.hero.rig.resets,1);
 assert.equal(view.update({...idle,guard:true}),false);assert.equal(image.visible,false);assert.equal(f.hero.body.visible,true);assert.equal(f.hero.shadow.visible,true);
 assert.equal(view.update(idle),true);assert.equal(f.hero.rig.resets,2);f.textures.delete('directional-ranger-idle-0');assert.equal(view.update(idle),false);assert.equal(f.hero.body.visible,true);
});
test('corrupt metadata is rejected before atlas image is queued',async()=>{
 const api=await loadModule('127.0.0.1'),f=fakeScene((data,key)=>{if(key.includes('walk-0-meta'))delete data.frames[Object.keys(data.frames)[0]];return data;});
 api.preloadDirectionalAtlas(f.scene,'ranger',api.explorationActions,false);f.drain();assert.ok(!f.calls.some(c=>c[0]==='atlas'&&c[1].includes('walk')));
 const view=api.createDirectionalView(f.scene,f.hero);assert.equal(view.update({...idle,dx:1,travel:3}),false);assert.equal(f.hero.body.visible,true);
});
