import type {Db} from './db.ts';
import {deriveWorldLoadout} from '../../../packages/game-core/src/world-loadout.ts';
import {initialProgress,type Progress} from '../../../packages/game-core/src/progression.ts';
import type {Gear} from '../../../packages/game-core/src/economy.ts';
import type {HeroClass} from '../../../packages/game-core/src/exploration.ts';
/** Single MVCC read, no initialization or durable mutations. */
export async function readWorldCharacter(db:Db,owner:string){
 const row=(await db.query(`SELECT c.id,c.name,c.class_id,p.exp,p.gold,p.attrs,p.class_xp,p.weapon_xp,p.skill_xp,p.realm,p.rebirth,p.unlocked,
 COALESCE((SELECT json_agg(json_build_object('id',g.id,'item_id',g.item_id,'slot',g.slot,'upgrade',g.upgrade,'equipped',g.equipped) ORDER BY g.id)
 FROM er.inventory_gear g WHERE g.character_id=c.id AND g.equipped),'[]'::json) AS gear
 FROM er.characters c LEFT JOIN er.progression p ON p.character_id=c.id WHERE c.owner_id=$1`,[owner])).rows[0];
 if(!row||!['berserker','ranger','elementalist'].includes(row.class_id))return;
 const kind=row.class_id as HeroClass;
 const progress:Progress=row.exp==null?initialProgress():{exp:Number(row.exp),gold:Number(row.gold),attrs:row.attrs,classXp:row.class_xp,weaponXp:row.weapon_xp,skillXp:row.skill_xp,realm:row.realm,rebirth:row.rebirth,unlocked:row.unlocked};
 return {owner,id:String(row.id),name:String(row.name),kind,loadout:deriveWorldLoadout(kind,progress,row.gear as Gear[])};
}
