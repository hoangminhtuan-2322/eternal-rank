import {createCombat,damage,weaponProfiles,trainingEnemies,type WeaponId,type EnemyId,type Action,type Outcome} from './combat.ts';
import type {HeroClass} from './exploration.ts';
export const ATTACK_MS:Readonly<Record<WeaponId,number>>={sword:850,greatsword:1450,dagger:450,spear:1000,bow:800,crossbow:1350,staff:1050,spellblade:900};
const AI_MS:Readonly<Record<EnemyId,number>>={training_slime:1500,training_wolf:850,training_sentinel:1250};
const defense={berserker:{armor:8,resist:3},ranger:{armor:4,resist:5},elementalist:{armor:3,resist:9}} as const;
export const COMBAT_DURATION=120000;
export type ActiveEvent={id:number;kind:'attack'|'skill'|'guard'|'approach'|'retreat'|'enemy_attack'|'enemy_approach'|'victory'|'defeat'|'draw'|'abandon';amount?:number;at:number};
export type ActiveState={kind:HeroClass;weapon:WeaponId;enemy:EnemyId;hp:number;maxHp:number;mana:number;maxMana:number;enemyHp:number;enemyMaxHp:number;distance:number;outcome:Outcome|'abandoned';seq:number;eventId:number;startedAt:number;now:number;deadline:number;nextEnemyAt:number;nextManaAt:number;nextActionAt:number;skillReadyAt:number;guardUntil:number;events:ActiveEvent[]};
export function createActive(kind:HeroClass,weapon:WeaponId,enemy:EnemyId,now:number):ActiveState{
 if(!Number.isSafeInteger(now)||now<0)throw Error('Invalid clock');
 const s=createCombat(kind,weapon,enemy);
 return {kind,weapon,enemy,hp:s.hp,maxHp:s.maxHp,mana:s.mana,maxMana:s.maxMana,enemyHp:s.enemyHp,enemyMaxHp:s.enemyMaxHp,distance:s.distance,outcome:'active',seq:0,eventId:0,startedAt:now,now,deadline:now+COMBAT_DURATION,nextEnemyAt:now+AI_MS[enemy],nextManaAt:now+2000,nextActionAt:now,skillReadyAt:now,guardUntil:0,events:[]};
}
function copy(s:ActiveState):ActiveState{return {...s,events:[...s.events]};}
function event(s:ActiveState,kind:ActiveEvent['kind'],at:number,amount?:number){s.events=[...s.events,{id:++s.eventId,kind,at,...(amount===undefined?{}:{amount})}].slice(-16);}
function end(s:ActiveState,outcome:'victory'|'defeat'|'draw'|'abandoned',at:number){s.outcome=outcome;event(s,outcome==='abandoned'?'abandon':outcome,at);}
export function tickActive(previous:ActiveState,time:number):ActiveState{
 const s=copy(previous);
 if(!Number.isSafeInteger(time)||time<s.now||s.outcome!=='active')return s;
 const stop=Math.min(time,s.deadline);
 const e=trainingEnemies[s.enemy],h=defense[s.kind];
 // Bounded to 120s of ticks per encounter; no continuous per-player server loop.
 while(s.outcome==='active'&&Math.min(s.nextEnemyAt,s.nextManaAt)<=stop){
  const at=Math.min(s.nextEnemyAt,s.nextManaAt);
  if(s.nextEnemyAt===at){
   s.nextEnemyAt+=AI_MS[s.enemy];
   if(s.distance>e.reach){
    s.distance=Math.max(e.reach,s.distance-(s.enemy==='training_wolf'?2:1));event(s,'enemy_approach',at);
   }else{
    const hit=damage(e.power,e.damage,h.armor,h.resist);
    const taken=Math.min(s.hp,at<s.guardUntil?Math.max(1,Math.ceil(hit/2)):hit);
    s.hp-=taken;event(s,'enemy_attack',at,taken);
    if(!s.hp)end(s,'defeat',at);
   }
  }
  if(s.outcome==='active'&&s.nextManaAt===at){s.nextManaAt+=2000;s.mana=Math.min(s.maxMana,s.mana+2);}
 }
 if(s.outcome==='active'&&time>=s.deadline)end(s,'draw',s.deadline);
 s.now=time;
 return s;
}
export type ActiveReason='FINISHED'|'OUT_OF_RANGE'|'NO_MANA'|'COOLDOWN'|'AT_BOUNDARY'|'INVALID_ACTION'|'ACTION_WAIT';
export function actActive(previous:ActiveState,action:Action,time:number):{ok:true;state:ActiveState}|{ok:false;state:ActiveState;reason:ActiveReason}{
 const s=tickActive(previous,time);
 const fail=(reason:ActiveReason)=>({ok:false as const,state:s,reason});
 if(!Number.isSafeInteger(time)||time<previous.now||!['attack','skill','guard','approach','retreat'].includes(action))return fail('INVALID_ACTION');
 if(s.outcome!=='active')return fail('FINISHED');
 if(s.now<s.nextActionAt)return fail('ACTION_WAIT');
 const w=weaponProfiles[s.weapon],e=trainingEnemies[s.enemy];
 if((action==='attack'||action==='skill')&&s.distance>w.reach)return fail('OUT_OF_RANGE');
 if(action==='skill'&&s.now<s.skillReadyAt)return fail('COOLDOWN');
 if(action==='skill'&&s.mana<w.manaCost)return fail('NO_MANA');
 if((action==='approach'&&s.distance===1)||(action==='retreat'&&s.distance===8))return fail('AT_BOUNDARY');
 s.seq++;s.nextActionAt=s.now+(action==='attack'?ATTACK_MS[s.weapon]:action==='skill'?Math.max(650,ATTACK_MS[s.weapon]):action==='guard'?900:450);
 if(action==='attack'||action==='skill'){
  const hit=Math.min(s.enemyHp,damage(action==='skill'?w.skillPower:w.power,w.damage,e.armor,e.resist));
  s.enemyHp-=hit;event(s,action,s.now,hit);
  if(action==='skill'){s.mana-=w.manaCost;s.skillReadyAt=s.now+w.cooldown*1500;}
  if(!s.enemyHp)end(s,'victory',s.now);
 }else{
  if(action==='approach')s.distance=Math.max(1,s.distance-2);
  if(action==='retreat')s.distance=Math.min(8,s.distance+2);
  if(action==='guard')s.guardUntil=s.now+1500;
  event(s,action,s.now);
 }
 return {ok:true,state:s};
}
export function abandonActive(previous:ActiveState,time:number){
 const s=tickActive(previous,time);if(s.outcome==='active')end(s,'abandoned',s.now);return s;
}
