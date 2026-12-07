import type {Point} from '../../../packages/game-core/src/exploration.ts';
export type WorldWindow='account'|'character'|'journal'|'inventory'|'market'|'rank'|'pvp'|'season'|'settings'|'travel';
export type Landmark=Point&{id:string;kind:'npc'|'gate';vi:string;en:string;window:WorldWindow};
export const landmarks:readonly Landmark[]=[
 {id:'warden',x:800,y:505,kind:'npc',vi:'Người giữ nhiệm vụ',en:'Quest warden',window:'journal'},
 {id:'merchant',x:670,y:650,kind:'npc',vi:'Thương nhân',en:'Merchant',window:'inventory'},
 {id:'broker',x:930,y:650,kind:'npc',vi:'Người môi giới',en:'Broker',window:'market'},
 {id:'gate',x:800,y:855,kind:'gate',vi:'Cổng săn quái & phó bản',en:'Hunt & dungeon gate',window:'travel'},
];
export const INTERACTION_RADIUS=76;
/** Presentation-only proximity. Server permissions, prices, rewards and combat are never decided here. */
export function nearestLandmark(p:Point,radius=INTERACTION_RADIUS):Landmark|undefined{
 if(!Number.isFinite(p.x)||!Number.isFinite(p.y)||!Number.isFinite(radius)||radius<0)return;
 let best:Landmark|undefined,dist=radius*radius;
 for(const landmark of landmarks){
  const d=(p.x-landmark.x)**2+(p.y-landmark.y)**2;
  if(d<=dist&&(!best||d<dist)){best=landmark;dist=d;}
 }
 return best;
}
