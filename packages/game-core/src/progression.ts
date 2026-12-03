import {isWeapon,type WeaponId,type EnemyId} from './combat.ts';
export const REBIRTH_MIN_LEVEL=100,MAX_GOLD=1000000000000,MAX_MASTERY=100000000,MAX_REBIRTH=100;
export const attributes=['strength','vitality','intellect','agility'] as const;
export type Attribute=typeof attributes[number];
export type Attributes=Record<Attribute,number>;
export type Mastery=Partial<Record<WeaponId,number>>;
export type Progress={exp:number;gold:number;attrs:Attributes;classXp:number;weaponXp:Mastery;skillXp:Mastery;realm:number;rebirth:number;unlocked:number};
export const zones=[{id:'origin',enemy:'training_slime',exp:3,gold:2},{id:'wilds',enemy:'training_wolf',exp:5,gold:4},{id:'ruins',enemy:'training_sentinel',exp:8,gold:6}] as const;
export const rewards:Record<EnemyId,{exp:number;gold:number;classXp:number;weaponXp:number;skillXp:number;unlock:number}>={training_slime:{exp:40,gold:20,classXp:10,weaponXp:8,skillXp:5,unlock:1},training_wolf:{exp:75,gold:45,classXp:18,weaponXp:14,skillXp:8,unlock:2},training_sentinel:{exp:125,gold:80,classXp:30,weaponXp:24,skillXp:12,unlock:3}};
export const realmGates=[{level:10,gold:1000},{level:25,gold:5000},{level:50,gold:20000},{level:75,gold:80000}] as const;
export const emptyAttributes=():Attributes=>({strength:0,vitality:0,intellect:0,agility:0});
// No gameplay level cap. Safe-integer storage guard, not a design milestone.
export const MAX_EXP=Number.MAX_SAFE_INTEGER;
export function xpAt(level:number){if(!Number.isSafeInteger(level)||level<1)throw new RangeError('Invalid level');const n=level-1;return 100*n*n+2*Math.max(0,n-9)**3;}
export function levelFor(exp:number){
 if(!Number.isSafeInteger(exp)||exp<0||exp>MAX_EXP)throw new RangeError('Invalid EXP');
 let lo=1,hi=2;while(xpAt(hi)<=exp){lo=hi;hi*=2;}
 while(hi-lo>1){const mid=Math.floor((lo+hi)/2);if(xpAt(mid)<=exp)lo=mid;else hi=mid;}
 return lo;
}
export function xpProgress(exp:number){const level=levelFor(exp),base=xpAt(level),next=xpAt(level+1);return {level,earned:exp-base,required:next-base,remaining:next-exp,percent:Math.min(100,(exp-base)/(next-base)*100)};}
export function masteryLevel(xp:number){return Math.min(1000,1+Math.floor(Math.sqrt(Math.max(0,xp)/100)));}
export function availablePoints(p:Progress){return Math.max(0,(levelFor(p.exp)-1)*3-attributes.reduce((n,k)=>n+p.attrs[k],0));}
export function combatBonuses(p:Progress,weapon:WeaponId){
 const level=levelFor(p.exp),classRank=masteryLevel(p.classXp),rank=masteryLevel(p.weaponXp[weapon]??0),skill=masteryLevel(p.skillXp[weapon]??0);
 return {hp:(level-1)*2+p.attrs.vitality*4+p.rebirth*3,mana:p.attrs.intellect*2,attack:Math.floor((level-1)/4+p.attrs.strength/4+p.attrs.agility/8+p.realm*2+p.rebirth/2+(classRank+rank-2)/5),skill:Math.floor(p.attrs.intellect/3+(skill-1)/4),armor:Math.floor(p.attrs.vitality/8+p.realm),resist:Math.floor(p.attrs.intellect/8+p.realm)};
}
export function combatPower(p:Progress){const b=combatBonuses(p,'sword');return 100+(levelFor(p.exp)-1)*12+b.hp*2+b.mana+b.attack*8+b.armor*6+b.resist*6+p.rebirth*30+Object.values(p.weaponXp).reduce<number>((n,x)=>n+masteryLevel(x??0)-1,0)*4+Object.values(p.skillXp).reduce<number>((n,x)=>n+masteryLevel(x??0)-1,0)*3;}
export function initialProgress(exp=0,gold=0):Progress{return {exp:Math.min(MAX_EXP,Math.max(0,exp)),gold:Math.min(MAX_GOLD,Math.max(0,gold)),attrs:emptyAttributes(),classXp:0,weaponXp:{},skillXp:{},realm:0,rebirth:0,unlocked:0};}
export type Reward={exp:number;gold:number;classXp:number;weapon?:WeaponId;weaponXp:number;skillXp:number;unlock:number};
export function applyReward(p:Progress,r:Reward):Progress{
 const values=[r.exp,r.gold,r.classXp,r.weaponXp,r.skillXp,r.unlock];
 if(!values.every(n=>Number.isSafeInteger(n)&&n>=0)||r.unlock>3||(r.weapon!==undefined&&!isWeapon(r.weapon))||(!r.weapon&&(r.weaponXp||r.skillXp)))throw Error('Invalid reward');
 const weaponXp={...p.weaponXp},skillXp={...p.skillXp};
 if(r.weapon){weaponXp[r.weapon]=Math.min(MAX_MASTERY,(weaponXp[r.weapon]??0)+r.weaponXp);skillXp[r.weapon]=Math.min(MAX_MASTERY,(skillXp[r.weapon]??0)+r.skillXp);}
 return {...p,exp:p.exp+Math.min(r.exp,MAX_EXP-p.exp),gold:Math.min(MAX_GOLD,p.gold+r.gold),classXp:Math.min(MAX_MASTERY,p.classXp+r.classXp),weaponXp,skillXp,unlocked:Math.max(p.unlocked,r.unlock)};
}
export function idleReward(zone:number,started:number,now:number):{minutes:number;reward:Reward}{
 if(!Number.isSafeInteger(zone)||zone<0||zone>=zones.length||![started,now].every(Number.isSafeInteger))throw Error('Invalid idle');
 const minutes=Math.floor(Math.min(43200000,Math.max(0,now-started))/60000),z=zones[zone];
 return {minutes,reward:{exp:z.exp*minutes,gold:z.gold*minutes,classXp:minutes,weaponXp:0,skillXp:0,unlock:0}};
}
export function allocate(p:Progress,key:unknown,count:unknown):Progress|null{
 if(typeof key!=='string'||!attributes.includes(key as Attribute)||typeof count!=='number'||!Number.isSafeInteger(count)||count<1||count>availablePoints(p))return null;
 return {...p,attrs:{...p.attrs,[key]:p.attrs[key as Attribute]+count}};
}
export function ascend(p:Progress):Progress|null{const gate=realmGates[p.realm];return gate&&levelFor(p.exp)>=gate.level&&p.gold>=gate.gold?{...p,realm:p.realm+1,gold:p.gold-gate.gold}:null;}
export function rebirth(p:Progress):Progress|null{return levelFor(p.exp)>=REBIRTH_MIN_LEVEL&&p.realm===realmGates.length&&p.rebirth<MAX_REBIRTH?{...p,exp:0,attrs:emptyAttributes(),realm:0,rebirth:p.rebirth+1}:null;}
