import {isWeapon,weaponProfiles,type WeaponId} from './combat.ts';
import type {HeroClass} from './exploration.ts';
import type {CombatBonuses} from './spatial-combat.ts';
export const modes=['power','balanced'] as const;
export type Mode=typeof modes[number];
export const tactics=['attack','skill','guard'] as const;
export type Tactic=typeof tactics[number];
export const isMode=(x:unknown):x is Mode=>typeof x==='string'&&(modes as readonly string[]).includes(x);
export const isTactic=(x:unknown):x is Tactic=>typeof x==='string'&&(tactics as readonly string[]).includes(x);
export const RATING_INITIAL=1000,RATING_MAX=1000000,ROUND_CAP=24,MATCH_MS=600000,DAILY_CAP=5,RATING_WINDOW=400;
export type Fighter={name:string;kind:HeroClass;weapon:WeaponId;hp:number;mana:number;attack:number;skill:number;armor:number;resist:number};
export type Side={hp:number;mana:number;cooldown:number};
export type DuelResult='active'|'win'|'loss'|'draw'|'abandoned'|'expired';
export type Frame={round:number;action:Tactic;defense:Tactic;aDamage:number;bDamage:number;a:Side;b:Side};
export type Duel={version:1;mode:Mode;a:Fighter;b:Fighter;left:Side;right:Side;round:number;result:DuelResult;frames:Frame[]};
export function fighter(mode:Mode,name:string,kind:HeroClass,weapon:WeaponId,b:CombatBonuses):Fighter{
 if(!isMode(mode)||!isWeapon(weapon))throw Error('Invalid fighter');
 if(mode==='balanced')return {name,kind,weapon,hp:120,mana:40,attack:19,skill:32,armor:5,resist:5};
 const w=weaponProfiles[weapon],h={berserker:[130,35,8,3],ranger:[100,45,4,5],elementalist:[90,65,3,9]}[kind];
 return {name,kind,weapon,hp:h[0]+b.hp,mana:h[1]+b.mana,attack:w.power+b.attack,skill:w.skillPower+b.attack+b.skill,armor:h[2]+b.armor,resist:h[3]+b.resist};
}
export const createDuel=(mode:Mode,a:Fighter,b:Fighter):Duel=>({version:1,mode,a,b,left:{hp:a.hp,mana:a.mana,cooldown:0},right:{hp:b.hp,mana:b.mana,cooldown:0},round:0,result:'active',frames:[]});
export function canUse(s:Side,t:Tactic){return t!=='skill'||s.mana>=10&&s.cooldown===0;}
export function chooseDefense(s:Side,preferred:Tactic,roll:number):Tactic{
 if(!Number.isInteger(roll)||roll<0||roll>=100)throw Error('Invalid roll');
 const choice=roll<50?preferred:tactics[Math.floor((roll-50)*3/50)];
 return canUse(s,choice)?choice:'attack';
}
function hit(mode:Mode,f:Fighter,target:Fighter,action:Tactic,other:Tactic){
 if(action==='guard')return 0;
 const kind=mode==='balanced'?'physical':weaponProfiles[f.weapon].damage;
 const mitigation=kind==='physical'?target.armor:kind==='magical'?target.resist:Math.ceil((target.armor+target.resist)/2);
 let n=Math.max(1,(action==='skill'?f.skill:f.attack)-mitigation);
 // Guard strongly counters skill; a basic strike remains useful versus guard.
 if(other==='guard')n=Math.max(1,Math.ceil(n*(action==='skill'?.25:.65)));
 return n;
}
function advanceSide(s:Side,f:Fighter,t:Tactic,received:number):Side{
 return {hp:Math.max(0,s.hp-received),mana:Math.min(f.mana,s.mana+(t==='guard'?8:t==='skill'?-10:2)),cooldown:t==='skill'?2:Math.max(0,s.cooldown-1)};
}
export function advanceDuel(s:Duel,action:Tactic,defense:Tactic):Duel|null{
 if(s.result!=='active'||!isTactic(action)||!isTactic(defense)||!canUse(s.left,action)||!canUse(s.right,defense))return null;
 const aDamage=Math.min(s.right.hp,hit(s.mode,s.a,s.b,action,defense)),bDamage=Math.min(s.left.hp,hit(s.mode,s.b,s.a,defense,action));
 const left=advanceSide(s.left,s.a,action,bDamage),right=advanceSide(s.right,s.b,defense,aDamage),round=s.round+1;
 let result:DuelResult='active';
 if(!left.hp||!right.hp)result=left.hp===right.hp?'draw':left.hp?'win':'loss';
 else if(round>=ROUND_CAP){const l=BigInt(left.hp)*BigInt(s.b.hp),r=BigInt(right.hp)*BigInt(s.a.hp);result=l===r?'draw':l>r?'win':'loss';}
 return {...s,left,right,round,result,frames:[...s.frames,{round,action,defense,aDamage,bDamage,a:left,b:right}]};
}
export function ratingDelta(a:number,b:number,result:DuelResult){
 if(result==='active')throw Error('Unfinished match');
 if(result==='abandoned'||result==='expired')return {a:a===0?0:-Math.min(a,12),b:0};
 const expected=1/(1+10**((b-a)/400)),score=result==='win'?1:result==='loss'?0:.5;
 const raw=Math.round(24*(score-expected)),delta=Math.max(-Math.min(a,RATING_MAX-b),Math.min(raw,b,RATING_MAX-a));
 return delta===0?{a:0,b:0}:{a:delta,b:-delta};
}

export function resultForRole(result:DuelResult,role:'challenger'|'defender'):DuelResult|'opponentAbandoned'|'opponentExpired'{
 if(role==='challenger')return result;
 return result==='win'?'loss':result==='loss'?'win':result==='abandoned'?'opponentAbandoned':result==='expired'?'opponentExpired':result;
}
