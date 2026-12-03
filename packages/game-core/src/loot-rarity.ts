import {rarities} from '../../content/src/items.ts';
// Design baseline: conditional on an eligible equipment drop, not per kill.
// Exactly 10,000 integer buckets. No live loot generation or reward grant in phase 06.
export const rarityWeights=[4400,2700,1500,800,350,150,60,25,10,5] as const;
export const RARITY_TOTAL=10000;
export function rarityForRoll(roll:number):number{
 if(!Number.isSafeInteger(roll)||roll<0||roll>=RARITY_TOTAL)throw new RangeError('Invalid rarity roll');
 let boundary=0;
 for(let i=0;i<rarityWeights.length;i++){boundary+=rarityWeights[i];if(roll<boundary)return i;}
 throw new Error('Invalid rarity table');
}
export function rarityOdds(){return rarities.map((r,i)=>({...r,weight:rarityWeights[i],percent:rarityWeights[i]/100}));}
