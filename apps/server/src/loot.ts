import {randomInt} from 'node:crypto';
import type {Tx} from './db.ts';
import {planLoot} from '../../../packages/game-core/src/loot.ts';
import {BAG_LIMIT,MATERIAL_LIMIT} from '../../../packages/game-core/src/economy.ts';
import type {SpatialState} from '../../../packages/game-core/src/spatial-combat.ts';
export async function grantLoot(tx:Tx,id:string,state:SpatialState){
 const plan=planLoot(state.enemy,state.dungeon?.id,randomInt);
 const material:Record<string,number>={},overflow:Record<string,number>={};
 for(const [item,amount] of [['ore',plan.ore],['crystal',plan.crystal]] as const){
  const old=(await tx.query('SELECT quantity FROM er.inventory_materials WHERE character_id=$1 AND item_id=$2',[id,item])).rows[0]?.quantity??0;
  const credited=Math.min(amount,MATERIAL_LIMIT-old);material[item]=credited;overflow[item]=amount-credited;
  if(credited>0)await tx.query('INSERT INTO er.inventory_materials(character_id,item_id,quantity) VALUES($1,$2,$3) ON CONFLICT(character_id,item_id) DO UPDATE SET quantity=EXCLUDED.quantity',[id,item,old+credited]);
 }
 let gear:null|{id:string;itemId:string;rarity:number}=null,skippedGear:string|null=null;
 if(plan.gear){
  const count=(await tx.query('SELECT count(*)::int AS n FROM er.inventory_gear WHERE character_id=$1',[id])).rows[0].n;
  if(count<BAG_LIMIT){const g=(await tx.query('INSERT INTO er.inventory_gear(character_id,item_id,slot) VALUES($1,$2,$3) RETURNING id',[id,plan.gear.id,plan.gear.kind])).rows[0];gear={id:g.id,itemId:plan.gear.id,rarity:plan.gear.rarity};}
  else skippedGear=plan.gear.id;
 }
 return {gear,material,overflow,skippedGear};
}
