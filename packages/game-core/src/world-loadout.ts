import {itemById} from '../../content/src/items.ts';
import {combatBonuses,type Progress} from './progression.ts';
import {equipmentBonuses,type Gear} from './economy.ts';
import {isWeapon,type WeaponId} from './combat.ts';
import type {HeroClass} from './exploration.ts';
export type WorldLoadout={weapon:WeaponId;hp:number;mana:number;attack:number;skill:number;armor:number;resist:number};
export const defaultWeapon:Record<HeroClass,WeaponId>={berserker:'greatsword',ranger:'bow',elementalist:'staff'};
export function deriveWorldLoadout(kind:HeroClass,progress:Progress,gear:readonly Gear[]):WorldLoadout{
 const equipped=gear.filter(g=>g.equipped&&Number.isInteger(g.upgrade)&&g.upgrade>=0&&g.upgrade<=10&&itemById(g.item_id)?.kind===g.slot);
 const weapon=itemById(equipped.find(g=>g.slot==='weapon')?.item_id)?.weapon??defaultWeapon[kind];
 if(!isWeapon(weapon))throw Error('INVALID_WORLD_WEAPON');
 const p=combatBonuses(progress,weapon),g=equipmentBonuses(equipped,weapon);
 const out={weapon,hp:p.hp+g.hp,mana:p.mana+g.mana,attack:p.attack+g.attack,skill:p.skill+g.skill,armor:p.armor+g.armor,resist:p.resist+g.resist};
 if(!Object.entries(out).every(([k,v])=>k==='weapon'||typeof v==='number'&&Number.isSafeInteger(v)&&v>=0))throw Error('INVALID_WORLD_STATS');
 return out;
}
export function baseWorldLoadout(kind:HeroClass):WorldLoadout{return {weapon:defaultWeapon[kind],hp:0,mana:0,attack:0,skill:0,armor:0,resist:0};}
