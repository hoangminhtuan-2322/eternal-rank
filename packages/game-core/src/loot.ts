import {items,type Item} from '../../content/src/items.ts';
import {rarityForRoll,RARITY_TOTAL} from './loot-rarity.ts';
import type {EnemyId} from './combat.ts';
import {bossById,type BossId} from '../../content/src/bosses.ts';
export type LootPlan={gear:Item|null;ore:number;crystal:number};
export type LootRoll=(exclusiveMax:number)=>number;
export function planLoot(enemy:EnemyId,boss:BossId|undefined,roll:LootRoll):LootPlan{
 const b=bossById(boss),rate=b?100:enemy==='training_slime'?20:enemy==='training_wolf'?30:40;
 const ore=b?.ore??(enemy==='training_slime'?1:enemy==='training_wolf'?2:3),crystal=b?.crystal??(roll(100)<10?1:0);
 if(roll(100)>=rate)return {gear:null,ore,crystal};
 const tier=rarityForRoll(roll(RARITY_TOTAL));
 const candidates=items.filter(i=>i.kind!=='material'&&i.rarity===tier);
 const gear=candidates[roll(candidates.length)];if(!gear)throw Error('Invalid loot roll');
 return {gear,ore,crystal};
}
