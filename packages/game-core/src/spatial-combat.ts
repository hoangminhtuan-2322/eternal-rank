import {createCombat,damage,weaponProfiles,trainingEnemies,type WeaponId,type EnemyId} from './combat.ts';
import {bossById,phaseFor,dangerContains,type BossId,type BossPattern} from '../../content/src/bosses.ts';
import {towerFloor} from './quest-tower.ts';
import {ATTACK_MS,COMBAT_DURATION} from './active-combat.ts';
import type {HeroClass,Point} from './exploration.ts';
export const ARENA={width:800,height:480,margin:28,step:50,playerSpeed:155} as const;
export const DODGE={distance:108,cooldown:3500,recovery:240} as const;
export const pillars=[{x:400,y:128,r:28},{x:400,y:352,r:28}] as const;
const armor={berserker:{armor:8,resist:3},ranger:{armor:4,resist:5},elementalist:{armor:3,resist:9}} as const;
const ai={training_slime:{speed:75,range:52,interval:1500},training_wolf:{speed:122,range:58,interval:850},training_sentinel:{speed:64,range:220,interval:1600}} as const;
export const spatialWeapons:Record<WeaponId,{range:number;speed:number;radius:number;effect:string}>={sword:{range:78,speed:0,radius:26,effect:'arc'},greatsword:{range:100,speed:0,radius:39,effect:'cleave'},dagger:{range:59,speed:0,radius:18,effect:'double'},spear:{range:148,speed:0,radius:15,effect:'thrust'},bow:{range:360,speed:420,radius:6,effect:'arrow'},crossbow:{range:325,speed:620,radius:5,effect:'bolt'},staff:{range:340,speed:285,radius:13,effect:'orb'},spellblade:{range:128,speed:0,radius:33,effect:'rune'}};
export type SpatialCommand={kind:'move'|'attack'|'skill'|'dodge';x:number;y:number}|{kind:'guard'};
export type SpatialEvent={id:number;kind:'attack'|'skill'|'dodge'|'hit'|'enemy_hit'|'enemy_shot'|'miss'|'guard'|'victory'|'defeat'|'draw'|'abandon'|'room'|'phase'|'warning'|'blast';x:number;y:number;at:number;amount?:number;tx?:number;ty?:number};
export type Shot={id:number;owner:'hero'|'enemy';x:number;y:number;vx:number;vy:number;remaining:number;radius:number;power:number};
export type CombatBonuses={hp:number;mana:number;attack:number;skill:number;armor:number;resist:number};
export type DungeonState={id:BossId;room:1|2|3;phase:number;nextHazardAt:number;hazard?:{x:number;y:number;r:number;pattern:BossPattern;at:number;power:number}};
export type SpatialState={tower?:{floor:number;startedAt:number};loot?:boolean;dungeon?:DungeonState;bonuses?:CombatBonuses;usedSkill?:boolean;kind:HeroClass;weapon:WeaponId;enemy:EnemyId;player:Point;target:Point;foe:Point;hp:number;maxHp:number;mana:number;maxMana:number;enemyHp:number;enemyMaxHp:number;outcome:'active'|'victory'|'defeat'|'draw'|'abandoned';seq:number;now:number;simAt:number;deadline:number;nextActionAt:number;skillReadyAt:number;guardUntil:number;dodgeReadyAt?:number;enemyReadyAt:number;manaAt:number;eventId:number;shotId:number;events:SpatialEvent[];shots:Shot[]};
export function validPoint(p:unknown):p is Point{if(!p||typeof p!=='object')return false;const v=p as Point;return Number.isFinite(v.x)&&Number.isFinite(v.y)&&v.x>=0&&v.x<=ARENA.width&&v.y>=0&&v.y<=ARENA.height;}
export function parseCommand(v:unknown):SpatialCommand|null{
 if(!v||typeof v!=='object'||Array.isArray(v))return null;
 const c=v as Record<string,unknown>,kind=c.kind,x=c.x,y=c.y;
 if(kind==='guard'&&Object.keys(c).length===1)return {kind};
 if((kind==='move'||kind==='attack'||kind==='skill'||kind==='dodge')&&Object.keys(c).length===3&&Object.hasOwn(c,'x')&&Object.hasOwn(c,'y')&&typeof x==='number'&&typeof y==='number'&&validPoint({x,y}))return {kind,x,y};
 return null;
}
const dist=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
const clamp=(p:Point):Point=>({x:Math.max(ARENA.margin,Math.min(ARENA.width-ARENA.margin,p.x)),y:Math.max(ARENA.margin,Math.min(ARENA.height-ARENA.margin,p.y))});
export function segmentCircle(a:Point,b:Point,c:Point,r:number):number|null{
 const dx=b.x-a.x,dy=b.y-a.y,fx=a.x-c.x,fy=a.y-c.y,k=dx*dx+dy*dy;
 if(fx*fx+fy*fy<=r*r)return 0;if(k===0)return null;
 const l=2*(fx*dx+fy*dy),m=fx*fx+fy*fy-r*r,d=l*l-4*k*m;
 if(d<0)return null;const t=(-l-Math.sqrt(d))/(2*k);return t>=0&&t<=1?t:null;
}
function walk(p:Point,target:Point,speed:number):Point{const d=dist(p,target);if(d<.001)return {...p};const k=Math.min(1,speed/d),v=clamp({x:p.x+(target.x-p.x)*k,y:p.y+(target.y-p.y)*k});const free=(q:Point)=>pillars.every(o=>dist(q,o)>=o.r+15);if(free(v))return v;const x={x:v.x,y:p.y},y={x:p.x,y:v.y};return free(x)&&dist(x,p)>.001?x:free(y)?y:{...p};}
export function stepSpatialPlayer(player:Point,target:Point):Point{
 return walk(player,target,ARENA.playerSpeed*ARENA.step/1000);
}
function dodgeDestination(from:Point,aim:Point):Point{
 const length=dist(from,aim);
 if(length<1)return from;
 const scale=Math.min(1,DODGE.distance/length);
 const endpoint=clamp({x:from.x+(aim.x-from.x)*scale,y:from.y+(aim.y-from.y)*scale});
 const travel=dist(from,endpoint);
 if(travel<1)return from;
 const hit=Math.min(...pillars.map(pillar=>segmentCircle(from,endpoint,pillar,pillar.r+14.999)??1));
 const fraction=hit>=1?1:Math.max(0,hit-1/travel);
 return {x:from.x+(endpoint.x-from.x)*fraction,y:from.y+(endpoint.y-from.y)*fraction};
}
function copy(s:SpatialState):SpatialState{return {...s,...(s.dungeon?{dungeon:{...s.dungeon,hazard:s.dungeon.hazard?{...s.dungeon.hazard}:undefined}}:{}),player:{...s.player},foe:{...s.foe},target:{...s.target},shots:s.shots.map(p=>({...p})),events:[...s.events]};}
function ev(s:SpatialState,kind:SpatialEvent['kind'],p:Point,at:number,amount?:number,target?:Point){s.events=[...s.events,{id:++s.eventId,kind,x:p.x,y:p.y,at,...(amount===undefined?{}:{amount}),...(target?{tx:target.x,ty:target.y}:{})}].slice(-24);}
function end(s:SpatialState,result:SpatialState['outcome'],at:number){s.outcome=result;s.shots=[];if(s.dungeon)delete s.dungeon.hazard;ev(s,result==='abandoned'?'abandon':result as 'victory'|'defeat'|'draw',s.player,at);}
export function createSpatial(kind:HeroClass,weapon:WeaponId,enemy:EnemyId,now:number,bonuses?:CombatBonuses):SpatialState{
 if(!Number.isSafeInteger(now)||now<0)throw Error('Invalid clock');const h=createCombat(kind,weapon,enemy),player={x:175,y:240};
 return {kind,weapon,enemy,...(bonuses?{bonuses,usedSkill:false}:{}),player,target:{...player},foe:{x:605,y:240},hp:h.hp+(bonuses?.hp??0),maxHp:h.maxHp+(bonuses?.hp??0),mana:h.mana+(bonuses?.mana??0),maxMana:h.maxMana+(bonuses?.mana??0),enemyHp:h.enemyHp,enemyMaxHp:h.enemyMaxHp,outcome:'active',seq:0,now,simAt:now,deadline:now+COMBAT_DURATION,nextActionAt:now,skillReadyAt:now,guardUntil:0,dodgeReadyAt:now,enemyReadyAt:now+ai[enemy].interval,manaAt:now+2000,eventId:0,shotId:0,events:[],shots:[]};
}
export function createDungeon(kind:HeroClass,weapon:WeaponId,id:BossId,now:number,bonuses:CombatBonuses):SpatialState{
 const b=bossById(id);if(!b)throw Error('Unknown boss');
 const s=createSpatial(kind,weapon,'training_slime',now,bonuses);
 s.loot=true;s.dungeon={id,room:1,phase:1,nextHazardAt:now+6000};s.deadline=now+240000;return s;
}
export function createTower(kind:HeroClass,weapon:WeaponId,floor:number,now:number,bonuses:CombatBonuses):SpatialState{
 const spec=towerFloor(floor);if(!spec)throw Error('Invalid tower floor');
 const s=createSpatial(kind,weapon,spec.enemy,now,bonuses);
 s.tower={floor,startedAt:now};s.enemyHp=s.enemyMaxHp=spec.hp;
 if(spec.boss){s.dungeon={id:spec.boss,room:3,phase:1,nextHazardAt:now+4500};s.loot=true;}
 return s;
}
function nextRoom(s:SpatialState,at:number){
 const d=s.dungeon!,b=bossById(d.id)!;d.room=d.room===1?2:3;d.phase=1;delete d.hazard;d.nextHazardAt=at+4500;
 s.enemy=d.room===2?'training_wolf':b.enemy;
 s.enemyHp=s.enemyMaxHp=d.room===3?b.hp:Math.round(b.hp*.35);
 s.player={x:175,y:240};s.target={...s.player};s.foe={x:605,y:240};s.shots=[];
 s.hp=Math.min(s.maxHp,s.hp+Math.ceil(s.maxHp*.25));s.mana=Math.min(s.maxMana,s.mana+Math.ceil(s.maxMana*.25));
 s.enemyReadyAt=at+2000;ev(s,'room',s.foe,at);
}
function hit(s:SpatialState,owner:Shot['owner'],power:number,at:number){
 if(owner==='hero'){const n=Math.min(s.enemyHp,power);s.enemyHp-=n;ev(s,'hit',s.foe,at,n);if(!s.enemyHp){if(s.dungeon&&s.dungeon.room<3)nextRoom(s,at);else end(s,'victory',at);}else if(s.dungeon?.room===3){const phase=phaseFor(s.enemyHp,s.enemyMaxHp);if(phase>s.dungeon.phase){s.dungeon.phase=phase;ev(s,'phase',s.foe,at);}}}
 else{const n=Math.min(s.hp,at<s.guardUntil?Math.max(1,Math.ceil(power/2)):power);s.hp-=n;ev(s,'enemy_hit',s.player,at,n);if(!s.hp)end(s,'defeat',at);}
}
function shoot(s:SpatialState,owner:Shot['owner'],from:Point,to:Point,speed:number,range:number,radius:number,power:number){const d=dist(from,to);if(d<.001)return false;if(s.shots.length>=32)return false;s.shots.push({id:++s.shotId,owner,x:from.x,y:from.y,vx:(to.x-from.x)/d*speed,vy:(to.y-from.y)/d*speed,remaining:range,radius,power});return true;}
function simulate(s:SpatialState,at:number){
 s.player=stepSpatialPlayer(s.player,s.target);
 const d=s.dungeon,b=d?.room===3?bossById(d.id):undefined,spec=s.tower?towerFloor(s.tower.floor):null;
 const base=ai[s.enemy],e=b?{speed:(spec?.speed??b.speed)+8*(d!.phase-1),range:base.range,interval:Math.max(750,base.interval-150*(d!.phase-1))}:spec?{...base,speed:spec.speed}:base;
 const en=b?{...trainingEnemies[s.enemy],power:(spec?.power??b.power)+3*(d!.phase-1),armor:spec?.armor??b.armor,resist:spec?.resist??b.resist}:spec?{...trainingEnemies[s.enemy],power:spec.power,armor:spec.armor,resist:spec.resist}:trainingEnemies[s.enemy],h=armor[s.kind];
 if(b&&d){
  if(d.hazard&&at>=d.hazard.at){const z=d.hazard;delete d.hazard;ev(s,'blast',z,at);if(dangerContains(z.pattern,s.player.x,s.player.y,z.x,z.y,z.r))hit(s,'enemy',z.power,at);if(s.outcome!=='active')return;}
  if(!d.hazard&&at>=d.nextHazardAt){const r=b.radius+12*(d.phase-1);d.hazard={x:s.player.x,y:s.player.y,r,pattern:d.phase===3?'circle':b.pattern,at:at+b.windup,power:damage((spec?.power??b.power)+10*d.phase,'magical',h.armor+(s.bonuses?.armor??0),h.resist+(s.bonuses?.resist??0))};d.nextHazardAt=at+b.windup+Math.max(1200,b.interval-450*(d.phase-1));ev(s,'warning',d.hazard,at);}
 }
 if(dist(s.foe,s.player)>e.range*.82)s.foe=walk(s.foe,s.player,e.speed*ARENA.step/1000);
 if(dist(s.foe,s.player)<=e.range&&at>=s.enemyReadyAt){
  s.enemyReadyAt=at+e.interval;const power=damage(en.power,en.damage,h.armor+(s.bonuses?.armor??0),h.resist+(s.bonuses?.resist??0));
  if(s.enemy==='training_sentinel'){shoot(s,'enemy',s.foe,s.player,245,270,10,power);ev(s,'enemy_shot',s.foe,at,undefined,s.player);}
  else hit(s,'enemy',power,at);
 }
 if(s.outcome!=='active')return;
 const room=s.dungeon?.room,keep:Shot[]=[];
 for(const p of s.shots){
  const speed=Math.hypot(p.vx,p.vy),length=Math.min(p.remaining,speed*ARENA.step/1000),a={x:p.x,y:p.y},b={x:p.x+p.vx/speed*length,y:p.y+p.vy/speed*length};
  const target=p.owner==='hero'?s.foe:s.player,t=segmentCircle(a,b,target,16+p.radius);
  const blocked=Math.min(...pillars.map(o=>segmentCircle(a,b,o,o.r+p.radius)??Infinity));
  if(t!==null&&t<blocked){hit(s,p.owner,p.power,at);if(s.outcome!=='active'||s.dungeon?.room!==room)return;continue;}
  if(blocked!==Infinity||!validPoint(b)||p.remaining<=length){ev(s,'miss',blocked!==Infinity?{x:a.x+(b.x-a.x)*blocked,y:a.y+(b.y-a.y)*blocked}:b,at);continue;}
  keep.push({...p,...b,remaining:p.remaining-length});
 }
 s.shots=keep;
 if(at>=s.manaAt){s.manaAt+=2000;s.mana=Math.min(s.maxMana,s.mana+2);}
}
export function tickSpatial(prev:SpatialState,now:number):SpatialState{
 const s=copy(prev);if(!Number.isSafeInteger(now)||now<s.now||s.outcome!=='active')return s;
 const stop=Math.min(now,s.deadline);
 while(s.outcome==='active'&&s.simAt+ARENA.step<=stop){s.simAt+=ARENA.step;simulate(s,s.simAt);}
 if(s.outcome==='active'&&now>=s.deadline)end(s,'draw',s.deadline);s.now=now;return s;
}
export function commandSpatial(prev:SpatialState,raw:unknown,now:number):{ok:boolean;state:SpatialState;reason?:string}{
 const s=tickSpatial(prev,now),c=parseCommand(raw);const fail=(reason:string)=>({ok:false,state:s,reason});
 if(!c||!Number.isSafeInteger(now)||now<prev.now)return fail('INVALID_INPUT');
 if(s.outcome!=='active')return fail('FINISHED');
 if(c.kind==='move'){s.target=clamp(c);s.seq++;return {ok:true,state:s};}
 if(c.kind==='dodge'){
  if(now<(s.dodgeReadyAt??0))return fail('DODGE_COOLDOWN');
  const start=s.player,destination=dodgeDestination(start,c);
  if(dist(start,destination)<2)return fail('DODGE_BLOCKED');
  s.player=destination;s.target={...destination};
  s.dodgeReadyAt=now+DODGE.cooldown;
  s.nextActionAt=Math.max(s.nextActionAt,now+DODGE.recovery);
  s.seq++;ev(s,'dodge',start,now,undefined,destination);
  return {ok:true,state:s};
 }
 if(now<s.nextActionAt)return fail('ACTION_WAIT');
 if(c.kind==='guard'){s.guardUntil=now+1500;s.nextActionAt=now+900;s.seq++;ev(s,'guard',s.player,now);return {ok:true,state:s};}
 const w=weaponProfiles[s.weapon],p=spatialWeapons[s.weapon],skill=c.kind==='skill';
 if(skill&&now<s.skillReadyAt)return fail('COOLDOWN');if(skill&&s.mana<w.manaCost)return fail('NO_MANA');
 const d=dist(s.player,c);if(d<1)return fail('INVALID_INPUT');if(p.speed&&s.shots.length>=32)return fail('ACTION_WAIT');
 const endpoint={x:s.player.x+(c.x-s.player.x)/d*p.range,y:s.player.y+(c.y-s.player.y)/d*p.range};
 const boss=s.dungeon?.room===3?bossById(s.dungeon.id):undefined;
 const en=(s.tower?towerFloor(s.tower.floor):null)??boss??trainingEnemies[s.enemy],power=damage((skill?w.skillPower:w.power)+(s.bonuses?.attack??0)+(skill?(s.bonuses?.skill??0):0),w.damage,en.armor,en.resist);
 s.seq++;s.nextActionAt=now+(skill?Math.max(650,ATTACK_MS[s.weapon]):ATTACK_MS[s.weapon]);
 if(skill){if(s.bonuses)s.usedSkill=true;s.mana-=w.manaCost;s.skillReadyAt=now+w.cooldown*1500;}
 ev(s,c.kind,s.player,now,undefined,endpoint);
 if(p.speed)shoot(s,'hero',s.player,c,p.speed,p.range,p.radius+(skill?4:0),power);
 else{const t=segmentCircle(s.player,endpoint,s.foe,16+p.radius+(skill?8:0)),blocked=Math.min(...pillars.map(o=>segmentCircle(s.player,endpoint,o,o.r)??Infinity));if(t!==null&&t<blocked)hit(s,'hero',power,now);else ev(s,'miss',endpoint,now);}
 return {ok:true,state:s};
}
export function abandonSpatial(prev:SpatialState,now:number){const s=tickSpatial(prev,now);if(s.outcome==='active')end(s,'abandoned',s.now);return s;}
