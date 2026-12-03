import {combatPower,initialProgress,levelFor,type Progress} from './progression.ts';
import {equipmentBonuses,equipmentPower,type Gear} from './economy.ts';
import {itemById} from '../../content/src/items.ts';
export const boards=[
 {id:'level',vi:'Cấp độ',en:'Level',weeklyVi:'EXP nhận trong tuần',weeklyEn:'EXP earned this week',unit:'level',weeklyUnit:'xp'},
 {id:'power',vi:'Lực chiến',en:'Combat power',weeklyVi:'Đỉnh lực chiến trong tuần',weeklyEn:'Weekly peak power',unit:'power',weeklyUnit:'power'},
 {id:'tower',vi:'Tháp Vô Tận',en:'Infinity Tower',weeklyVi:'Tầng vượt mới trong tuần',weeklyEn:'New floors this week',unit:'floor',weeklyUnit:'floor'},
 {id:'boss',vi:'Săn Boss',en:'Boss hunting',weeklyVi:'Boss thắng trong tuần',weeklyEn:'Boss wins this week',unit:'wins',weeklyUnit:'wins'},
 {id:'pvp_power',vi:'PvP sức mạnh',en:'Power PvP',weeklyVi:'Elo sức mạnh tăng/giảm',weeklyEn:'Power Elo change',unit:'elo',weeklyUnit:'elo'},
 {id:'pvp_balanced',vi:'PvP cân bằng',en:'Balanced PvP',weeklyVi:'Elo cân bằng tăng/giảm',weeklyEn:'Balanced Elo change',unit:'elo',weeklyUnit:'elo'}
] as const;
export type BoardId=typeof boards[number]['id'];
export const boardById=(x:unknown)=>boards.find(b=>b.id===x);
export type RankedInput={id:string;name:string;classId:string;score:number;tie:number};
export function rankRows<T extends RankedInput>(rows:readonly T[]){
 for(const r of rows)if(!Number.isSafeInteger(r.score)||!Number.isSafeInteger(r.tie))throw Error('Unsafe leaderboard value');
 const sorted=[...rows].sort((a,b)=>a.score===b.score?(a.tie===b.tie?(a.id<b.id?-1:a.id>b.id?1:0):a.tie-b.tie):a.score>b.score?-1:1);
 let rank=0;return sorted.map((r,i)=>{const prev=sorted[i-1];if(!prev||r.score!==prev.score||r.tie!==prev.tie)rank=i+1;return {...r,rank};});
}
export function publicPower(p:Progress,gear:readonly Gear[]){
 const weapon=itemById(gear.find(g=>g.equipped&&g.slot==='weapon')?.item_id)?.weapon??'sword';
 return combatPower(p)+equipmentPower(equipmentBonuses(gear,weapon));
}
export function progressFromRow(r:{exp?:string|null;gold?:string|null;attrs?:Progress['attrs'];class_xp?:number;weapon_xp?:Progress['weaponXp'];skill_xp?:Progress['skillXp'];realm?:number;rebirth?:number;unlocked?:number}):Progress{
 return r.exp==null?initialProgress():{exp:Number(r.exp),gold:Number(r.gold),attrs:r.attrs!,classXp:r.class_xp!,weaponXp:r.weapon_xp!,skillXp:r.skill_xp!,realm:r.realm!,rebirth:r.rebirth!,unlocked:r.unlocked!};
}
export const publicLevel=(p:Progress)=>levelFor(p.exp);
