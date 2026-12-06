import type Phaser from 'phaser';
import {actionLoadPlan,indexAction,type Action,type Atlas,type Hero,type Manifest,type Selection} from './directional-atlas.ts';
import {DirectionalPlayback,localDirectionalEnabled,resolveDirectional,type DirectionalInput} from './directional-playback.ts';

const BASE='/directional-v9';
const MANIFEST='er-directional-v9-manifest';
export const explorationActions:readonly Action[]=['idle','walk','run'];
export const arenaActions:readonly Action[]=['idle','walk','attack','dodge'];
type Index=Map<Action,ReadonlyMap<string,Selection>>;
const prepared=new WeakMap<Phaser.Scene,Index>();
type HeroView={root:Phaser.GameObjects.Container;body:Phaser.GameObjects.Container;shadow:Phaser.GameObjects.Ellipse};
function enabled(){return typeof location!=='undefined'&&localDirectionalEnabled(import.meta.env.VITE_ER_DIRECTIONAL_ATLAS,location.hostname);}

/** Only a local explicit build can request these prototype assets. */
export function preloadDirectionalAtlas(scene:Phaser.Scene,kind:Hero,actions:readonly Action[],reduced:boolean){
 if(!enabled()||reduced)return;
 const index:Index=new Map();
 prepared.set(scene,index);
 const queue=(manifest:Manifest)=>{
  for(const action of actions){
   try{
    const plan=actionLoadPlan(manifest,kind,action,BASE);
    if(plan.reduce((sum,p)=>sum+p.bytes,0)>4*1024*1024)continue;
    const atlases:Record<string,Atlas>={};
    let pending=plan.length;
    const receive=(key:string,data:Atlas)=>{
     if(Object.hasOwn(atlases,key))return;
     atlases[key]=data;
     if(--pending!==0)return;
     try{
      const validated=indexAction(plan,action,atlases);
      for(const p of plan){
       if(!scene.textures.exists(p.key))scene.load.atlas(p.key,p.image,atlases[p.key]);
      }
      index.set(action,validated);
     }catch{/* The painted rig remains usable. */}
    };
    for(const p of plan){
     const key=p.key+'-meta';
     if(scene.cache.json.exists(key))receive(p.key,scene.cache.json.get(key));
     else{
      const event='filecomplete-json-'+key;
      const listener=(_key:string,_type:string,data:Atlas)=>receive(p.key,data);
      scene.load.once(event,listener);
      scene.load.once('complete',()=>scene.load.off(event,listener));
      scene.load.json(key,p.data);
     }
    }
   }catch{/* An invalid manifest entry must not block ordinary art. */}
  }
 };
 if(scene.cache.json.exists(MANIFEST))queue(scene.cache.json.get(MANIFEST));
 else{
  const event='filecomplete-json-'+MANIFEST;
  const listener=(_key:string,_type:string,data:Manifest)=>queue(data);
  scene.load.once(event,listener);
  scene.load.once('complete',()=>scene.load.off(event,listener));
  scene.load.json(MANIFEST,BASE+'/manifest.json');
 }
}
export function createDirectionalView(scene:Phaser.Scene,hero:HeroView){
 const index=prepared.get(scene);
 if(!enabled()||!index?.size)return undefined;
 const playback=new DirectionalPlayback();
 let image:Phaser.GameObjects.Image|undefined;
 let shown=false;
 const fallback=()=>{
  if(shown){image?.setVisible(false);hero.body.setVisible(true);hero.shadow.setVisible(true);shown=false;}
  return false;
 };
 return {update(input:DirectionalInput){
  const selection=resolveDirectional(index,playback.sample(input));
  if(!selection||!scene.textures.exists(selection.texture))return fallback();
  const texture=scene.textures.get(selection.texture);
  if(!texture.has(selection.frame))return fallback();
  const frame=texture.get(selection.frame);
  if(frame.realWidth!==selection.source.w||frame.realHeight!==selection.source.h||frame.cutWidth!==selection.trim.w||frame.cutHeight!==selection.trim.h||!frame.trimmed)return fallback();
  if(!image){image=scene.add.image(0,0,selection.texture,selection.frame);hero.root.add(image);}
  else if(image.texture.key!==selection.texture||image.frame.name!==selection.frame)image.setTexture(selection.texture,selection.frame);
  image.setOrigin(selection.origin.x,selection.origin.y).setAlpha(hero.body.alpha).setVisible(true);
  hero.body.setVisible(false);hero.shadow.setVisible(false);shown=true;return true;
 }};
}
