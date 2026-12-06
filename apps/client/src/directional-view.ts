import type Phaser from 'phaser';
import {actionLoadPlan,indexAction,type Action,type Atlas,type Hero,type Manifest,type Selection} from './directional-atlas.ts';
import {DirectionalPlayback,localDirectionalEnabled,resolveDirectional,type DirectionalInput} from './directional-playback.ts';

const BASE='/directional-v9';
const MANIFEST='er-directional-v9-manifest';
export const explorationActions:readonly Action[]=['idle','walk','run'];
export const arenaActions:readonly Action[]=['idle','walk','attack','dodge'];
type Index=Map<Action,ReadonlyMap<string,Selection>>;
const prepared=new WeakMap<Phaser.Scene,Index>();
type HeroView={root:Phaser.GameObjects.Container;body:Phaser.GameObjects.Container;shadow:Phaser.GameObjects.Ellipse;rig?:{resetContacts():void;contactSnapshot():{epoch:number;root:{x:number;y:number};feet:{anchor:number;planted:boolean;point:{x:number;y:number}}[]}|undefined}};
function enabled(){return typeof location!=='undefined'&&localDirectionalEnabled(import.meta.env.VITE_ER_DIRECTIONAL_ATLAS,location.hostname);}
export function paintedDirectionalEnabled(){return enabled()&&!!location.search&&new URLSearchParams(location.search).get('er-v9-art')==='painted';}

/** Only a local explicit build can request these prototype assets. */
export function preloadDirectionalAtlas(scene:Phaser.Scene,kind:Hero,actions:readonly Action[],reduced:boolean){
 if(!enabled()||reduced||paintedDirectionalEnabled())return;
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
 if(!enabled())return undefined;
 const index=prepared.get(scene)??new Map<Action,ReadonlyMap<string,Selection>>();
 const playback=new DirectionalPlayback();
 const painted=paintedDirectionalEnabled();
 let previousContact:ReturnType<NonNullable<HeroView['rig']>['contactSnapshot']>;
 let contactSamples=0,slipMax=0,slipSum=0;
 let image:Phaser.GameObjects.Image|undefined;
 let shown=false;
 // Local acceptance telemetry: actual game POST_RENDER events, not rAF.
 const canvas=scene.game?.canvas;
 let rendered='fallback',last=0,start=0,sequence=0,intervals:number[]=[];
 const observe=()=>{
  if(!canvas)return;
  if(canvas.dataset.erAtlasFrame!==rendered)canvas.dataset.erAtlasFrame=rendered;
  if(painted){
   const current=hero.rig?.contactSnapshot();
   if(current&&previousContact&&current.epoch===previousContact.epoch&&!document.hidden&&scene.cameras.main.visible){
    current.feet.forEach((f,i)=>{const p=previousContact!.feet[i];if(f.planted&&p?.planted&&f.anchor===p.anchor&&Math.hypot(current.root.x-previousContact!.root.x,current.root.y-previousContact!.root.y)>.01){const slip=Math.hypot(f.point.x-p.point.x,f.point.y-p.point.y);if(Number.isFinite(slip)){contactSamples++;slipSum+=slip;slipMax=Math.max(slipMax,slip);}}});
   }
   previousContact=document.hidden||!scene.cameras.main.visible?undefined:current;
   canvas.dataset.erFootMetrics=JSON.stringify({samples:contactSamples,max:slipMax,mean:contactSamples?slipSum/contactSamples:0});
  }
  const now=performance.now();
  if(document.hidden||!scene.cameras.main.visible){last=0;start=0;intervals=[];return;}
  if(last)intervals.push(now-last);
  last=now;if(!start)start=now;
  if(now-start>=1000&&intervals.length>=30){
   const sorted=[...intervals].sort((a,b)=>a-b);
   const total=intervals.reduce((sum,x)=>sum+x,0);
   canvas.dataset.erAtlasMetrics=JSON.stringify({sequence:++sequence,samples:intervals.length,fps:intervals.length*1000/total,p95:sorted[Math.ceil(sorted.length*.95)-1],max:sorted[sorted.length-1]});
   start=now;intervals=[];
  }
 };
 if(canvas){
  canvas.dataset.erAtlasFrame='fallback';
  delete canvas.dataset.erAtlasMetrics;
  scene.game.events.on('postrender',observe);
  const dispose=()=>{
   scene.game.events.off('postrender',observe);
   scene.events.off('shutdown',dispose);
   scene.events.off('destroy',dispose);
   delete canvas.dataset.erAtlasFrame;delete canvas.dataset.erAtlasMetrics;delete canvas.dataset.erFootMetrics;
  };
  scene.events.once('shutdown',dispose);scene.events.once('destroy',dispose);
 }
 const fallback=()=>{
  if(shown){image?.setVisible(false);hero.body.setVisible(true);hero.shadow.setVisible(true);shown=false;}
  rendered='fallback';return false;
 };
 return {update(input:DirectionalInput){
  const pose=playback.sample(input);
  if(painted){fallback();if(pose&&hero.rig)rendered='painted|'+pose.heading+'/'+pose.action;return false;}
  const selection=resolveDirectional(index,pose);
  if(!selection||!scene.textures.exists(selection.texture))return fallback();
  const texture=scene.textures.get(selection.texture);
  if(!texture.has(selection.frame))return fallback();
  const frame=texture.get(selection.frame);
  if(frame.realWidth!==selection.source.w||frame.realHeight!==selection.source.h||frame.cutWidth!==selection.trim.w||frame.cutHeight!==selection.trim.h||!frame.trimmed)return fallback();
  if(!image){image=scene.add.image(0,0,selection.texture,selection.frame);hero.root.add(image);image.setOrigin(selection.origin.x,selection.origin.y);}
  else if(image.texture.key!==selection.texture||image.frame.name!==selection.frame){
   image.setTexture(selection.texture,selection.frame).setOrigin(selection.origin.x,selection.origin.y);
  }
  if(image.alpha!==hero.body.alpha)image.setAlpha(hero.body.alpha);
  if(!shown){hero.rig?.resetContacts();image.setVisible(true);hero.body.setVisible(false);hero.shadow.setVisible(false);shown=true;}
  rendered=selection.texture+'|'+selection.frame;return true;
 }};
}
