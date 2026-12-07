import {canStand,type Point} from './exploration.ts';
import type {EnemyId} from './combat.ts';
export type DungeonRoom=1|2|3;
export type DungeonView={room:DungeonRoom;status:'fighting'|'intermission'|'cleared';remainingMs:number};
export const DUNGEON_GATE={x:800,y:855} as const;
export const ROOM_DELAY=1800;
export type DungeonSpawn=Point&{id:string;kind:EnemyId;boss?:'moss_king'};
export function dungeonSpawns(room:DungeonRoom):DungeonSpawn[]{
 const spawns:DungeonSpawn[]=room===1?[{id:'d1-slime',kind:'training_slime',x:730,y:970},{id:'d1-wolf',kind:'training_wolf',x:870,y:970}]:room===2?[{id:'d2-wolf',kind:'training_wolf',x:720,y:1000},{id:'d2-sentinel',kind:'training_sentinel',x:880,y:1000}]:[{id:'d3-moss',kind:'training_slime',boss:'moss_king',x:800,y:1020}];
 if(!spawns.every(canStand))throw Error('INVALID_DUNGEON_GEOMETRY');return spawns;
}
export function validDungeon(v:unknown):v is DungeonView{
 if(!v||typeof v!=='object'||Array.isArray(v))return false;
 const d=v as DungeonView;
 return Object.keys(d).length===3&&[1,2,3].includes(d.room)&&['fighting','intermission','cleared'].includes(d.status)&&Number.isSafeInteger(d.remainingMs)&&d.remainingMs>=0&&d.remainingMs<=ROOM_DELAY&&(d.status==='intermission'?d.room<3:d.remainingMs===0)&&(d.status!=='cleared'||d.room===3);
}
