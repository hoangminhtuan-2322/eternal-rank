import type {Scope,Quest} from '../../content/src/quests.ts';
import {bosses} from '../../content/src/bosses.ts';
import type {EnemyId} from './combat.ts';
export const DAY=86400000,WEEK=7*DAY,TOWER_CAP=100;
export function periodFor(scope:Scope,now:number){
 if(!Number.isSafeInteger(now)||now<0)throw Error('Invalid clock');
 if(scope==='life')return -1;
 const day=Math.floor(now/DAY);
 return scope==='day'?day*DAY:(Math.floor((day+3)/7)*7-3)*DAY;
}
export function validPeriod(scope:Scope,period:unknown,now:number):period is number{
 return typeof period==='number'&&Number.isSafeInteger(period)&&(scope==='life'?period===-1:period>=0&&period<=periodFor(scope,now)&&period===periodFor(scope,period));
}
export function questStatus(q:Quest,amount:number,claimed:boolean,previous:boolean){
 return claimed?'claimed':!previous?'locked':amount>=q.target?'ready':'progress';
}
export function towerFloor(floor:unknown){
 if(typeof floor!=='number'||!Number.isSafeInteger(floor)||floor<1||floor>TOWER_CAP)return null;
 const boss=floor%10===0?bosses[(floor/10-1)%bosses.length]:undefined;
 const enemy:EnemyId=boss?.enemy??(['training_slime','training_wolf','training_sentinel'] as const)[(floor-1)%3];
 return {floor,level:3+Math.floor((floor-1)/5),boss:boss?.id,enemy,hp:55+floor*9+(boss?70+floor*3:0),power:10+floor+(boss?10:0),armor:Math.floor(floor/5)+(boss?5:0),resist:Math.floor(floor/6)+(boss?5:0),speed:Math.min(130,60+Math.floor(floor*.6)),exp:40+floor*8+(boss?100:0),gold:20+floor*4+(boss?80:0),classXp:5+floor,weaponXp:3+floor,skillXp:2+Math.floor(floor/2),unlock:0};
}
