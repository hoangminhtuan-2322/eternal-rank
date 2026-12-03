import {weapons} from '../../content/src/weapons.ts';
import type {HeroClass} from './exploration.ts';
export type WeaponId=typeof weapons[number]['id'];
export type DamageType='physical'|'magical'|'hybrid';
export type Action='attack'|'skill'|'guard'|'approach'|'retreat';
export type EnemyId='training_slime'|'training_wolf'|'training_sentinel';
type WeaponProfile={power:number;reach:number;damage:DamageType;skillPower:number;manaCost:number;cooldown:number};
export const weaponProfiles:Readonly<Record<WeaponId,WeaponProfile>>={
 sword:{power:18,reach:1,damage:'physical',skillPower:30,manaCost:8,cooldown:2},
 greatsword:{power:25,reach:1,damage:'physical',skillPower:42,manaCost:12,cooldown:3},
 dagger:{power:15,reach:1,damage:'physical',skillPower:28,manaCost:5,cooldown:1},
 spear:{power:19,reach:2,damage:'physical',skillPower:32,manaCost:9,cooldown:2},
 bow:{power:16,reach:6,damage:'physical',skillPower:29,manaCost:8,cooldown:2},
 crossbow:{power:21,reach:5,damage:'physical',skillPower:36,manaCost:10,cooldown:3},
 staff:{power:17,reach:5,damage:'magical',skillPower:35,manaCost:11,cooldown:2},
 spellblade:{power:20,reach:2,damage:'hybrid',skillPower:34,manaCost:10,cooldown:2}
};
const heroes={
 berserker:{hp:130,mana:35,armor:8,resist:3},
 ranger:{hp:100,mana:45,armor:4,resist:5},
 elementalist:{hp:90,mana:65,armor:3,resist:9}
} as const;
export const trainingEnemies={
 training_slime:{hp:65,power:12,armor:4,resist:2,damage:'physical',reach:1},
 training_wolf:{hp:90,power:17,armor:5,resist:3,damage:'physical',reach:1},
 training_sentinel:{hp:125,power:19,armor:10,resist:12,damage:'hybrid',reach:3}
} as const;
export const actions=['attack','skill','guard','approach','retreat'] as const;
export const isWeapon=(v:unknown):v is WeaponId=>typeof v==='string'&&Object.hasOwn(weaponProfiles,v);
export const isEnemy=(v:unknown):v is EnemyId=>typeof v==='string'&&Object.hasOwn(trainingEnemies,v);
export const isHero=(v:unknown):v is HeroClass=>typeof v==='string'&&Object.hasOwn(heroes,v);
export const isAction=(v:unknown):v is Action=>typeof v==='string'&&(actions as readonly string[]).includes(v);
export type Outcome='active'|'victory'|'defeat'|'draw';
export type CombatState={kind:HeroClass;weapon:WeaponId;enemy:EnemyId;turn:number;hp:number;maxHp:number;mana:number;maxMana:number;enemyHp:number;enemyMaxHp:number;distance:number;cooldown:number;outcome:Outcome};
export type CombatEvent={type:'attack'|'skill'|'guard'|'approach'|'retreat'|'enemy_attack'|'enemy_approach'|'victory'|'defeat'|'draw';amount?:number};
export type CombatResult={ok:true;state:CombatState;events:CombatEvent[]}|{ok:false;reason:'FINISHED'|'OUT_OF_RANGE'|'NO_MANA'|'COOLDOWN'|'AT_BOUNDARY'|'INVALID_ACTION'};
export const MAX_TURNS=40;
export function createCombat(kind:HeroClass,weapon:WeaponId,enemy:EnemyId):CombatState{
 if(!isHero(kind)||!isWeapon(weapon)||!isEnemy(enemy))throw new RangeError('Invalid combat catalog ID');
 const h=heroes[kind],e=trainingEnemies[enemy];
 return {kind,weapon,enemy,turn:0,hp:h.hp,maxHp:h.hp,mana:h.mana,maxMana:h.mana,enemyHp:e.hp,enemyMaxHp:e.hp,distance:4,cooldown:0,outcome:'active'};
}
export function damage(power:number,kind:DamageType,armor:number,resist:number){
 if(![power,armor,resist].every(v=>Number.isSafeInteger(v)&&v>=0)||power<1||!['physical','magical','hybrid'].includes(kind))throw new RangeError('Invalid damage input');
 const mitigation=kind==='physical'?armor:kind==='magical'?resist:Math.ceil((armor+resist)/2);
 return Math.max(1,power-mitigation);
}
export function advanceCombat(previous:CombatState,action:Action):CombatResult{
 if(!isAction(action))return {ok:false,reason:'INVALID_ACTION'};
 if(previous.outcome!=='active')return {ok:false,reason:'FINISHED'};
 const w=weaponProfiles[previous.weapon],e=trainingEnemies[previous.enemy],h=heroes[previous.kind];
 if((action==='attack'||action==='skill')&&previous.distance>w.reach)return {ok:false,reason:'OUT_OF_RANGE'};
 if(action==='skill'&&previous.cooldown>0)return {ok:false,reason:'COOLDOWN'};
 if(action==='skill'&&previous.mana<w.manaCost)return {ok:false,reason:'NO_MANA'};
 if((action==='approach'&&previous.distance===1)||(action==='retreat'&&previous.distance===8))return {ok:false,reason:'AT_BOUNDARY'};
 const s={...previous,turn:previous.turn+1,cooldown:Math.max(0,previous.cooldown-1)};
 const events:CombatEvent[]=[];
 if(action==='attack'||action==='skill'){
  const dealt=Math.min(s.enemyHp,damage(action==='skill'?w.skillPower:w.power,w.damage,e.armor,e.resist));
  s.enemyHp-=dealt;events.push({type:action,amount:dealt});
  if(action==='skill'){s.mana-=w.manaCost;s.cooldown=w.cooldown;}
 }else{
  if(action==='approach')s.distance=Math.max(1,s.distance-2);
  if(action==='retreat')s.distance=Math.min(8,s.distance+2);
  events.push({type:action});
 }
 if(s.enemyHp===0){s.outcome='victory';events.push({type:'victory'});return {ok:true,state:s,events};}
 if(s.distance<=e.reach){
  const hit=damage(e.power,e.damage,h.armor,h.resist);
  const taken=Math.min(s.hp,action==='guard'?Math.max(1,Math.ceil(hit/2)):hit);
  s.hp-=taken;events.push({type:'enemy_attack',amount:taken});
 }else{s.distance=Math.max(e.reach,s.distance-1);events.push({type:'enemy_approach'});}
 if(action==='guard')s.mana=Math.min(s.maxMana,s.mana+3);
 if(s.hp===0){s.outcome='defeat';events.push({type:'defeat'});}
 else if(s.turn>=MAX_TURNS){s.outcome='draw';events.push({type:'draw'});}
 return {ok:true,state:s,events};
}
