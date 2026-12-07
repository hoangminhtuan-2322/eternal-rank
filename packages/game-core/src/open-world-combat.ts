import {WORLD,canStand,move,type Point,type Direction,type HeroClass} from './exploration.ts';
import {createCombat,damage,trainingEnemies,weaponProfiles,type EnemyId,type WeaponId} from './combat.ts';
import {baseWorldLoadout,type WorldLoadout} from './world-loadout.ts';
import {bosses,dangerContains,phaseFor} from '../../content/src/bosses.ts';
import {dungeonSpawns,DUNGEON_GATE,ROOM_DELAY,type DungeonRoom,type DungeonView} from './shared-dungeon.ts';
import type {TrialQuest} from './world-interaction.ts';
export type OpenAction={kind:'attack'|'skill'|'pickup';target:string};
export type Fighter=Point&{id:string;kind:HeroClass;loadout?:WorldLoadout};
export type Mob=Point&{id:string;kind:EnemyId;hp:number;maxHp:number;state:'idle'|'chase'|'windup'|'dead';boss?:'moss_king';phase?:1|2|3;hazard?:{x:number;y:number;radius:number;remainingMs:number}};
export type Drop=Point&{id:string;item:'ore';quantity:number};
export type CombatEvent={id:number;kind:'attack'|'skill'|'hit'|'kill'|'pickup'|'respawn';actor:string;target:string;amount:number;x:number;y:number;weapon?:WeaponId};
export type CombatView={epoch:string;selfId:string;weapon:WeaponId;hp:number;maxHp:number;mana:number;maxMana:number;attackMs:number;skillMs:number;deadMs:number;ore:number;mobs:Mob[];drops:Drop[];events:CombatEvent[];result:string;fieldQuest?:TrialQuest;dungeon?:DungeonView};
const home=[{x:510,y:965,kind:'training_slime'},{x:670,y:980,kind:'training_slime'},{x:920,y:980,kind:'training_wolf'},{x:1060,y:965,kind:'training_wolf'},{x:1250,y:960,kind:'training_sentinel'}] as const;
const RANGE=650,SAFE_Y=900,LEASH=240,DROP_TTL=30000,MAX_DROPS=40,MAX_ORE=10000;
const dist=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
const hostile=(p:Point)=>p.y>=SAFE_Y;
export function crowdCost(point:Point,others:readonly Point[]){return others.reduce((sum,p)=>sum+Math.max(0,36-dist(point,p))*.9,0);}
function clearLine(a:Point,b:Point){
 const n=Math.max(1,Math.ceil(dist(a,b)/8));for(let i=1;i<=n;i++)if(!canStand({x:a.x+(b.x-a.x)*i/n,y:a.y+(b.y-a.y)*i/n}))return false;return true;
}
export function parseOpenAction(value:unknown):OpenAction|undefined{
 if(!value||typeof value!=='object'||Array.isArray(value))return;
 const v=value as Record<string,unknown>;
 if(Object.keys(v).length!==2||typeof v.kind!=='string'||!['attack','skill','pickup'].includes(v.kind)||typeof v.target!=='string'||!/^[-a-zA-Z0-9]{1,64}$/.test(v.target))return;
 return {kind:v.kind as OpenAction['kind'],target:v.target};
}
type Vital={loadout:WorldLoadout;hp:number;maxHp:number;mana:number;maxMana:number;attackAt:number;skillAt:number;deadUntil:number;ore:number;result:string;regenAt:number};
const fieldBoss=bosses[0];
type InternalMob=Mob&{home:Point;bossReadyAt?:number;castPhase?:number;steer?:Direction[];readyAt:number;strikeAt:number;target?:string;damage:Map<string,number>};
type InternalDrop=Drop&{owner:string;expires:number};
/** All combat, mobs and trial loot are process-local; no durable account/economy writes. */
export class OpenWorldCombat{
 private vitals=new Map<string,Vital>();
 private mobs:InternalMob[]=home.map((h,i)=>({id:'mob-'+i,kind:h.kind,x:h.x,y:h.y,home:{x:h.x,y:h.y},hp:trainingEnemies[h.kind].hp,maxHp:trainingEnemies[h.kind].hp,state:'idle',readyAt:0,strikeAt:0,damage:new Map()}));
 private drops=new Map<string,InternalDrop>();
 private events:(CombatEvent&{at:number})[]=[];
 private serial=0;
 private dropSerial=0;
 private readonly epoch:string;
 private room:DungeonRoom=1;
 private roomStatus:DungeonView['status']='fighting';
 private nextRoomAt=0;
 private readonly dungeon:boolean;
 constructor(epoch:string,interactive=false,dungeon=false){this.epoch=epoch;this.dungeon=dungeon;if(dungeon){this.loadRoom(1);return;}if(interactive)this.mobs.push({id:'boss-moss',kind:fieldBoss.enemy,boss:fieldBoss.id,x:330,y:1040,home:{x:330,y:1040},hp:fieldBoss.hp,maxHp:fieldBoss.hp,state:'idle',readyAt:0,strikeAt:0,damage:new Map()});}
 private loadRoom(room:DungeonRoom){this.room=room;this.roomStatus='fighting';this.nextRoomAt=0;this.mobs=dungeonSpawns(room).map(h=>({...h,home:{x:h.x,y:h.y},hp:h.boss?fieldBoss.hp:trainingEnemies[h.kind].hp,maxHp:h.boss?fieldBoss.hp:trainingEnemies[h.kind].hp,state:'idle',readyAt:0,strikeAt:0,damage:new Map()}));}
 dungeonView(now:number):DungeonView|undefined{return this.dungeon?{room:this.room,status:this.roomStatus,remainingMs:this.roomStatus==='intermission'?Math.max(0,Math.min(ROOM_DELAY,Math.ceil(this.nextRoomAt-now))):0}:undefined;}
 private vital(p:Fighter,now:number){
  let v=this.vitals.get(p.id);
  if(!v){const loadout=p.loadout??baseWorldLoadout(p.kind),c=createCombat(p.kind,loadout.weapon,'training_slime');v={loadout:{...loadout},hp:c.hp+loadout.hp,maxHp:c.maxHp+loadout.hp,mana:c.mana+loadout.mana,maxMana:c.maxMana+loadout.mana,attackAt:0,skillAt:0,deadUntil:0,ore:0,result:'',regenAt:now+1000};this.vitals.set(p.id,v);}
  return v;
 }
 private event(kind:CombatEvent['kind'],actor:string,target:string,amount:number,p:Point,now:number,weapon?:WeaponId){
  this.events.push({id:++this.serial,kind,actor,target,amount,x:p.x,y:p.y,at:now,...(weapon?{weapon}:{})});if(this.events.length>64)this.events.shift();
 }
 refreshLoadout(p:Fighter,loadout:WorldLoadout){
  const v=this.vitals.get(p.id);if(!v)return;
  const c=createCombat(p.kind,loadout.weapon,'training_slime');
  v.loadout={...loadout};v.maxHp=c.maxHp+loadout.hp;v.maxMana=c.maxMana+loadout.mana;
  v.hp=Math.min(v.hp,v.maxHp);v.mana=Math.min(v.mana,v.maxMana);
 }
 ore(p:Fighter,now:number){return this.vital(p,now).ore;}
 alive(p:Fighter,now:number){return this.vital(p,now).hp>0;}
 /** Reset only expired actor records; a reconnect retains HP, cooldown and trial pouch. */
 retain(ids:ReadonlySet<string>){for(const id of this.vitals.keys())if(!ids.has(id))this.vitals.delete(id);for(const [id,d] of this.drops)if(!ids.has(d.owner))this.drops.delete(id);for(const m of this.mobs)for(const id of m.damage.keys())if(!ids.has(id))m.damage.delete(id);}
 tick(players:Fighter[],now:number,dt:number,respawn:(id:string)=>void){
  const active=new Map(players.map(p=>[p.id,p]));
  const respawned=new Set<string>();
  for(const [id,d] of this.drops)if(d.expires<=now)this.drops.delete(id);
  this.events=this.events.filter(e=>now-e.at<=1000);
  for(const p of players){
   const v=this.vital(p,now);
   if(!v.hp&&now>=v.deadUntil){respawned.add(p.id);respawn(p.id);v.hp=v.maxHp;v.mana=v.maxMana;v.regenAt=now+1000;v.result='RESPAWN';this.event('respawn',p.id,p.id,0,this.dungeon?DUNGEON_GATE:WORLD.spawn,now);}
   else if(v.hp&&now>=v.regenAt){v.regenAt=now+1000;v.mana=Math.min(v.maxMana,v.mana+2);if(!hostile(p))v.hp=Math.min(v.maxHp,v.hp+6);}
  }
  if(this.dungeon&&this.roomStatus==='intermission'&&now>=this.nextRoomAt)this.loadRoom((this.room+1) as DungeonRoom);
  for(const m of this.mobs){
   if(!m.hp){
    if(this.dungeon)continue;
    if(now>=m.readyAt){Object.assign(m,m.home);m.hp=m.maxHp;m.state='idle';m.damage.clear();m.target=undefined;m.strikeAt=0;m.bossReadyAt=undefined;m.castPhase=undefined;}
    continue;
   }
   if(m.boss){this.tickFieldBoss(m,players,respawned,now,dt);continue;}
   const eligible=(p:Fighter)=>!respawned.has(p.id)&&hostile(p)&&this.alive(p,now)&&dist(p,m.home)<=LEASH&&dist(p,m)<=190;
   let target=m.target?active.get(m.target):undefined;
   if(!target||!eligible(target)){m.target=undefined;m.strikeAt=0;m.state='idle';target=players.filter(eligible).sort((a,b)=>dist(a,m)-dist(b,m)||a.id.localeCompare(b.id))[0];}
   if(!target){
    m.state='idle';m.strikeAt=0;
    if(dist(m,m.home)>4)this.walk(m,m.home,dt);
    else if(m.hp<m.maxHp){m.hp=m.maxHp;m.damage.clear();}
    continue;
   }
   m.target=target.id;
   if(dist(m,target)<=42&&clearLine(m,target)){
    if(m.state!=='windup'){m.state='windup';m.strikeAt=now+450;}
    if(now>=m.strikeAt){
     const v=this.vital(target,now),c=createCombat(target.kind,v.loadout.weapon,m.kind);
     const amount=Math.min(v.hp,damage(trainingEnemies[m.kind].power,trainingEnemies[m.kind].damage,(c.kind==='berserker'?8:c.kind==='ranger'?4:3)+v.loadout.armor,(c.kind==='berserker'?3:c.kind==='ranger'?5:9)+v.loadout.resist));
     v.hp-=amount;this.event('hit',m.id,target.id,amount,target,now);
     if(!v.hp){v.deadUntil=now+4000;v.result='DEFEATED';}
     m.strikeAt=now+1200;
    }
   }else{m.state='chase';m.strikeAt=0;this.walk(m,target,dt);}
  }
 }
 private tickFieldBoss(m:InternalMob,players:Fighter[],respawned:ReadonlySet<string>,now:number,dt:number){
  const phase=phaseFor(m.hp,m.maxHp),radius=fieldBoss.radius+(phase-1)*9;
  const eligible=(p:Fighter)=>!respawned.has(p.id)&&hostile(p)&&this.alive(p,now)&&dist(p,m.home)<=LEASH&&dist(p,m)<=190;
  if(m.state==='windup'){
   if(now<m.strikeAt)return;
   const castPhase=m.castPhase??phase,castRadius=fieldBoss.radius+(castPhase-1)*9;
   for(const p of players)if(eligible(p)&&dangerContains(fieldBoss.pattern,p.x,p.y,m.x,m.y,castRadius)&&clearLine(m,p)){
    const v=this.vital(p,now);
    const amount=Math.min(v.hp,damage(fieldBoss.power+(castPhase-1)*3,trainingEnemies[m.kind].damage,(p.kind==='berserker'?8:p.kind==='ranger'?4:3)+v.loadout.armor,(p.kind==='berserker'?3:p.kind==='ranger'?5:9)+v.loadout.resist));
    v.hp-=amount;this.event('hit',m.id,p.id,amount,p,now);if(!v.hp){v.deadUntil=now+4000;v.result='DEFEATED';}
   }
   m.state='idle';m.strikeAt=0;m.castPhase=undefined;m.bossReadyAt=now+fieldBoss.interval-(castPhase-1)*400;return;
  }
  const target=players.filter(eligible).sort((a,b)=>dist(a,m)-dist(b,m)||a.id.localeCompare(b.id))[0];
  if(!target){m.state='idle';m.strikeAt=0;if(dist(m,m.home)>4)this.walk(m,m.home,dt);else{m.hp=m.maxHp;m.damage.clear();m.bossReadyAt=undefined;}return;}
  if(dist(m,target)<=radius&&clearLine(m,target)){
   m.state='idle';if(now>=(m.bossReadyAt??0)){m.state='windup';m.castPhase=phase;m.strikeAt=now+fieldBoss.windup-(phase-1)*150;}
  }else{m.state='chase';this.walk(m,target,dt);}
 }
 private walk(m:InternalMob,target:Point,dt:number){
  // Bounded look-ahead steering: evaluate eight legal headings, prefer progress and prior heading.
  if(dist(m,target)<=4)return;
  const choices:Direction[][]=[['up'],['up','right'],['right'],['down','right'],['down'],['down','left'],['left'],['up','left']];
  let best:Point|undefined,bestDir:Direction[]|undefined,cost=Infinity;
  const neighbors=this.mobs.filter(other=>other!==m&&other.hp>0&&dist(m,other)<90);
  for(const dirs of choices){
   const set=new Set(dirs);let probe:Point=m;
   for(let i=0;i<4;i++){const next=move(probe,set,50*(m.boss?fieldBoss.speed/WORLD.speed:.45));if(!hostile(next)||dist(next,m.home)>LEASH||!canStand(next))break;probe=next;}
   const next=move(m,set,dt*(m.boss?fieldBoss.speed/WORLD.speed:.45));
   if(!hostile(next)||dist(next,m.home)>LEASH||!canStand(next)||dist(next,m)<.01)continue;
   const score=dist(probe,target)+crowdCost(probe,neighbors)+(!clearLine(probe,target)?8:0)+(m.steer?.join(',')===dirs.join(',')?-3:0);
   if(score<cost){cost=score;best=next;bestDir=dirs;}
  }
  if(best){Object.assign(m,best);m.steer=bestDir;}
 }
 act(p:Fighter,action:OpenAction,now:number,eligibleIds:ReadonlySet<string>){
  const v=this.vital(p,now),finish=(result:string)=>{v.result=result;return result;};
  if(!v.hp)return finish('DEFEATED');
  if(action.kind==='pickup'){
   const d=this.drops.get(action.target);
   if(!d||d.expires<=now||d.owner!==p.id)return finish('DROP_UNAVAILABLE');
   if(dist(p,d)>56||!clearLine(p,d))return finish('OUT_OF_RANGE');
   if(v.ore+d.quantity>MAX_ORE)return finish('POUCH_FULL');
   this.drops.delete(d.id);v.ore+=d.quantity;this.event('pickup',p.id,d.id,d.quantity,d,now);return finish('PICKED_UP');
  }
  const m=this.mobs.find(m=>m.id===action.target);
  if(!m||!m.hp)return finish('TARGET_UNAVAILABLE');
  if(!hostile(p)||!hostile(m))return finish('SAFE_ZONE');
  const w=weaponProfiles[v.loadout.weapon],skill=action.kind==='skill';
  const reach=36+w.reach*22+(skill?12:0);
  if(dist(p,m)>reach||!clearLine(p,m))return finish('OUT_OF_RANGE');
  if(now<v.attackAt||skill&&now<v.skillAt)return finish('COOLDOWN');
  if(skill&&v.mana<w.manaCost)return finish('NO_MANA');
  v.attackAt=now+550;if(skill){v.skillAt=now+1000*w.cooldown;v.mana-=w.manaCost;}
  const e=m.boss?fieldBoss:trainingEnemies[m.kind],amount=Math.min(m.hp,damage((skill?w.skillPower:w.power)+v.loadout.attack+(skill?v.loadout.skill:0),w.damage,e.armor,e.resist));
  m.hp-=amount;m.damage.set(p.id,(m.damage.get(p.id)??0)+amount);
  this.event(action.kind,p.id,m.id,amount,m,now,v.loadout.weapon);
  if(!m.hp){
   m.state='dead';m.readyAt=now+(m.boss?20000:8000);m.strikeAt=0;
   const winner=[...m.damage].filter(([id])=>eligibleIds.has(id)).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0]?.[0];
   if(!this.dungeon&&winner&&this.drops.size<MAX_DROPS){const id=this.epoch+'-'+(++this.dropSerial);this.drops.set(id,{id,owner:winner,item:'ore',quantity:1,x:m.x,y:m.y,expires:now+DROP_TTL});}
   this.event('kill',p.id,m.id,amount,m,now);
   if(this.dungeon&&this.mobs.every(m=>!m.hp)){this.roomStatus=this.room===3?'cleared':'intermission';this.nextRoomAt=now+ROOM_DELAY;}
   return finish('KILLED');
  }
  return finish('HIT');
 }
 view(p:Fighter,now:number):CombatView{
  const v=this.vital(p,now);
  return {epoch:this.epoch,selfId:p.id,weapon:v.loadout.weapon,hp:v.hp,maxHp:v.maxHp,mana:v.mana,maxMana:v.maxMana,attackMs:Math.max(0,Math.ceil(v.attackAt-now)),skillMs:Math.max(0,Math.ceil(v.skillAt-now)),deadMs:Math.max(0,Math.ceil(v.deadUntil-now)),ore:v.ore,result:v.result,...(this.dungeon?{dungeon:this.dungeonView(now)}:{}),
   mobs:this.mobs.filter(m=>dist(p,m)<=RANGE).map(({id,kind,x,y,hp,maxHp,state,boss,strikeAt,castPhase})=>({id,kind,x,y,hp,maxHp,state,...(boss?{boss,phase:phaseFor(hp,maxHp) as 1|2|3,...(state==='windup'?{hazard:{x,y,radius:fieldBoss.radius+((castPhase??phaseFor(hp,maxHp))-1)*9,remainingMs:Math.max(0,Math.ceil(strikeAt-now))}}:{})}:{})})),
   drops:[...this.drops.values()].filter(d=>d.owner===p.id&&dist(p,d)<=RANGE).map(({id,item,quantity,x,y})=>({id,item,quantity,x,y})),
   events:this.events.filter(e=>dist(e,p)<=RANGE).slice(-16).map(({at,...e})=>e)};
 }
 clear(){this.vitals.clear();this.drops.clear();this.events=[];}
}
