import {WORLD,canStand,type Point} from './exploration.ts';
export type WorldWindow='account'|'character'|'journal'|'inventory'|'market'|'rank'|'pvp'|'season'|'settings'|'travel';
export type Landmark=Point&{id:string;kind:'npc'|'gate';vi:string;en:string;window:WorldWindow};
export const landmarks:readonly Landmark[]=[
 {id:'warden',x:800,y:505,kind:'npc',vi:'Người giữ nhiệm vụ',en:'Quest warden',window:'journal'},
 {id:'merchant',x:670,y:650,kind:'npc',vi:'Thương nhân',en:'Merchant',window:'inventory'},
 {id:'broker',x:930,y:650,kind:'npc',vi:'Người môi giới',en:'Broker',window:'market'},
 {id:'gate',x:800,y:855,kind:'gate',vi:'Cổng săn quái & phó bản',en:'Hunt & dungeon gate',window:'travel'},
];
export const INTERACTION_RADIUS=76;
export function nearestLandmark(p:Point,radius=INTERACTION_RADIUS):Landmark|undefined{
 if(!Number.isFinite(p.x)||!Number.isFinite(p.y)||!Number.isFinite(radius)||radius<0)return;
 let best:Landmark|undefined,dist=radius*radius;
 for(const landmark of landmarks){const d=(p.x-landmark.x)**2+(p.y-landmark.y)**2;if(d<=dist&&(!best||d<dist)){best=landmark;dist=d;}}
 return best;
}
export type InteractionVerb='open'|'accept'|'turn-in'|'enter-dungeon'|'exit-dungeon'|'refresh-loadout';
export type InteractionInput={landmark:string;verb:InteractionVerb};
export type TrialQuest={state:'available'|'active'|'ready'|'completed';amount:number;target:1};
export function validTrialQuest(value:unknown):value is TrialQuest{
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const q=value as TrialQuest;
 return Object.keys(q).length===3&&['available','active','ready','completed'].includes(q.state)&&q.target===1&&q.amount===(q.state==='ready'||q.state==='completed'?1:0);
}
export type TrialState={baseline:number;completed:boolean};
export type InteractionView={landmark:string;window:WorldWindow;quest:TrialQuest;region?:'surface'|'dungeon'};
export type InteractionError='UNKNOWN_LANDMARK'|'OUT_OF_RANGE'|'DEFEATED'|'BLOCKED_PATH'|'QUEST_NOT_READY'|'QUEST_ALREADY_STARTED'|'INVALID_INTERACTION'|'DUNGEON_CLOSED'|'WRONG_REGION'|'LOADOUT_UNAVAILABLE';
export function parseInteraction(v:unknown):InteractionInput|undefined{
 if(!v||typeof v!=='object'||Array.isArray(v))return;
 const b=v as Record<string,unknown>;
 if(Object.keys(b).length!==2||typeof b.landmark!=='string'||!landmarks.some(l=>l.id===b.landmark)||typeof b.verb!=='string'||!['open','accept','turn-in','enter-dungeon','exit-dungeon','refresh-loadout'].includes(b.verb))return;
 if(b.verb==='refresh-loadout'){if(b.landmark!=='merchant')return;}
 else if((b.verb==='enter-dungeon'||b.verb==='exit-dungeon')?b.landmark!=='gate':b.verb!=='open'&&b.landmark!=='warden')return;
 return {landmark:b.landmark,verb:b.verb as InteractionVerb};
}
export function interactionError(p:Point,alive:boolean,id:string):InteractionError|undefined{
 const l=landmarks.find(l=>l.id===id);if(!l)return 'UNKNOWN_LANDMARK';
 if(!alive)return 'DEFEATED';
 const d=Math.hypot(p.x-l.x,p.y-l.y);
 if(!canStand(p)||d>INTERACTION_RADIUS)return 'OUT_OF_RANGE';
 const n=Math.max(1,Math.ceil(d/8));for(let i=1;i<=n;i++)if(!canStand({x:p.x+(l.x-p.x)*i/n,y:p.y+(l.y-p.y)*i/n}))return 'BLOCKED_PATH';
}
export function trialQuest(state:TrialState|undefined,ore:number):TrialQuest{
 if(!state)return {state:'available',amount:0,target:1};
 const amount=state.completed?1:Math.max(0,Math.min(1,ore-state.baseline));
 return {state:state.completed?'completed':amount?'ready':'active',amount,target:1};
}
/** No account rewards. Only a server-observed new pickup counts, not ore held before accepting. */
export function transitionTrial(state:TrialState|undefined,ore:number,verb:InteractionVerb):{state:TrialState|undefined;error?:InteractionError}{
 if(verb==='open')return {state};
 if(verb==='enter-dungeon'||verb==='exit-dungeon'||verb==='refresh-loadout')return {state,error:'INVALID_INTERACTION'};
 if(verb==='accept')return state?{state,error:'QUEST_ALREADY_STARTED'}:{state:{baseline:ore,completed:false}};
 if(trialQuest(state,ore).state!=='ready')return {state,error:'QUEST_NOT_READY'};
 return {state:{...state!,completed:true}};
}
export const worldZone=(p:Point)=>p.y>=900?'wilds':'sanctuary';

// New arrivals only; retained reconnects preserve their actual coordinates.
const spawnSlots:readonly Point[]=Array.from({length:121},(_,i)=>({x:WORLD.spawn.x+(i%11-5)*32,y:WORLD.spawn.y+(Math.floor(i/11)-5)*32})).filter(p=>canStand(p)&&p.y<900&&landmarks.every(l=>Math.hypot(p.x-l.x,p.y-l.y)>=32)).sort((a,b)=>Math.hypot(a.x-WORLD.spawn.x,a.y-WORLD.spawn.y)-Math.hypot(b.x-WORLD.spawn.x,b.y-WORLD.spawn.y)||a.y-b.y||a.x-b.x);
export function arrivalSpawn(occupied:readonly Point[]):Point{
 const free=spawnSlots.find(p=>occupied.every(o=>Math.hypot(o.x-p.x,o.y-p.y)>=28));
 return {...(free??WORLD.spawn)};
}
