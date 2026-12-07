import {canStand} from './exploration.ts';
import {isEnemy,isWeapon} from './combat.ts';
import {validTrialQuest} from './world-interaction.ts';
import type {CombatView} from './open-world-combat.ts';
export function validCombat(v:unknown):v is CombatView{
 if(!v||typeof v!=='object'||Array.isArray(v))return false;
 const c=v as CombatView;
 if(Object.hasOwn(c,'fieldQuest')&&!validTrialQuest(c.fieldQuest))return false;
 if(!isWeapon(c.weapon)||typeof c.epoch!=='string'||!c.epoch||c.epoch.length>64||typeof c.selfId!=='string'||!c.selfId||c.selfId.length>64)return false;
 if(![c.hp,c.maxHp,c.mana,c.maxMana,c.attackMs,c.skillMs,c.deadMs,c.ore].every(n=>Number.isSafeInteger(n)&&n>=0)||c.maxHp<1||c.maxMana<1||c.hp>c.maxHp||c.mana>c.maxMana||c.ore>10000||typeof c.result!=='string'||c.result.length>64)return false;
 const id=(v:unknown)=>typeof v==='string'&&v.length>0&&v.length<=64;
 return Array.isArray(c.mobs)&&c.mobs.length<=5&&c.mobs.every(m=>m&&id(m.id)&&isEnemy(m.kind)&&canStand(m)&&Number.isInteger(m.hp)&&Number.isInteger(m.maxHp)&&m.hp>=0&&m.maxHp>0&&m.hp<=m.maxHp&&['idle','chase','windup','dead'].includes(m.state))&&Array.isArray(c.drops)&&c.drops.length<=40&&c.drops.every(d=>d&&id(d.id)&&d.item==='ore'&&d.quantity===1&&canStand(d))&&Array.isArray(c.events)&&c.events.length<=16&&c.events.every(e=>e&&Number.isSafeInteger(e.id)&&e.id>0&&['attack','skill','hit','kill','pickup','respawn'].includes(e.kind)&&id(e.actor)&&id(e.target)&&Number.isSafeInteger(e.amount)&&e.amount>=0&&canStand(e)&&(e.kind==='attack'||e.kind==='skill'?isWeapon(e.weapon):e.weapon===undefined))&&new Set(c.mobs.map(m=>m.id)).size===c.mobs.length&&new Set(c.drops.map(d=>d.id)).size===c.drops.length&&c.events.every((e,i)=>i===0||e.id>c.events[i-1].id);
}

const keys=['hp','maxHp','mana','maxMana','attackMs','skillMs','deadMs','ore','result','mobs','drops','events','fieldQuest'] as const;
type Key=typeof keys[number];
export type CombatPacket=CombatView|{base:number;ack:number;changes:Partial<Pick<CombatView,Key>>};
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
/** Acknowledged combat state delta. Arrays only sent when changed. Full snapshot on roster epoch or weapon change. */
export function encodeCombat(next:CombatView,prior:CombatView|undefined,priorAck:number,requested:number,ack:number):CombatPacket{
 if(!prior||priorAck!==requested||ack<=priorAck||ack-priorAck>32||ack%25===0||prior.epoch!==next.epoch||prior.selfId!==next.selfId||prior.weapon!==next.weapon||!!prior.fieldQuest!==!!next.fieldQuest)return next;
 const changes:Partial<Pick<CombatView,Key>>={};
 for(const key of keys)if(!same(next[key],prior[key]))Object.assign(changes,{[key]:next[key]});
 const delta={base:priorAck,ack,changes};
 return JSON.stringify(delta).length<JSON.stringify(next).length?delta:next;
}
export function decodeCombat(raw:unknown,prior:CombatView|undefined,priorAck:number,ack:number):CombatView|undefined{
 if(validCombat(raw))return raw;
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||!prior)return;
 const p=raw as Record<string,unknown>;
 if(Object.keys(p).length!==3||p.base!==priorAck||p.ack!==ack||!Number.isSafeInteger(ack)||ack<=priorAck||ack-priorAck>32||!p.changes||typeof p.changes!=='object'||Array.isArray(p.changes))return;
 const changes=p.changes as Record<string,unknown>;
 if(Object.keys(changes).some(k=>!(keys as readonly string[]).includes(k)))return;
 const next={...prior,...changes};
 return validCombat(next)?next:undefined;
}
