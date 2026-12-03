import {rarities} from '../../content/src/items.ts';
// Design baseline: conditional on an eligible equipment drop, not per kill.
// Exactly 100,000 integer buckets. No live loot generation or reward grant in phase 06.
export const rarityWeights=[44500,27000,15000,8000,3500,1500,400,80,19,1] as const;
export const RARITY_TOTAL=100000;
export function rarityForRoll(roll:number):number{
 if(!Number.isSafeInteger(roll)||roll<0||roll>=RARITY_TOTAL)throw new RangeError('Invalid rarity roll');
 let boundary=0;
 for(let i=0;i<rarityWeights.length;i++){boundary+=rarityWeights[i];if(roll<boundary)return i;}
 throw new Error('Invalid rarity table');
}
export function rarityOdds(){return rarities.map((r,i)=>({...r,weight:rarityWeights[i],percent:rarityWeights[i]/(RARITY_TOTAL/100)}));}
