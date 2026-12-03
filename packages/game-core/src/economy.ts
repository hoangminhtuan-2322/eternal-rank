import {itemById,type Item,type Slot} from '../../content/src/items.ts';
import type {WeaponId} from './combat.ts';
import type {CombatBonuses} from './spatial-combat.ts';
export const BAG_LIMIT=120,MATERIAL_LIMIT=999,UPGRADE_CAP=10;
export type Gear={id:string;item_id:string;slot:Slot;upgrade:number;equipped:boolean};
export const resale=(item:Item)=>Math.floor(item.price*0.4);
export function upgradeCost(item:Item,level:number){
 if(item.kind==='material'||!Number.isInteger(level)||level<0||level>=UPGRADE_CAP)return null;
 return {gold:Math.max(25,Math.ceil(item.price*.2))*(level+1),ore:level+1,crystal:level>=4?Math.floor(level/3):0};
}
export function equipmentBonuses(gear:readonly Gear[],weapon:WeaponId):CombatBonuses{
 const result:CombatBonuses={hp:0,mana:0,attack:0,skill:0,armor:0,resist:0};
 for(const g of gear){const item=itemById(g.item_id);if(!g.equipped||!item||item.kind!==g.slot||g.slot==='weapon'&&item.weapon!==weapon)continue;
  for(const key of ['hp','mana','attack','skill','armor','resist'] as const){result[key]+=Math.floor(item[key]*(100+g.upgrade*10)/100);}
 }
 return result;
}
export const equipmentPower=(b:CombatBonuses)=>b.hp*2+b.mana+b.attack*8+b.skill*6+b.armor*6+b.resist*6;
