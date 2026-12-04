// Read-only hints derived from a server snapshot; never submit commands or grant rewards.
type Point={x:number;y:number};
type Hazard=Point&{r:number;pattern:'circle'|'ring'|'cross';at:number};
export type TacticalSnapshot={outcome:string;now:number;deadline:number;player:Point;foe:Point;hp:number;maxHp:number;mana:number;nextActionAt:number;skillReadyAt:number;dodgeReadyAt?:number;dungeon?:{hazard?:Hazard}};
export type Tactic='finished'|'sync'|'evade'|'watch'|'recover'|'approach'|'mana'|'skill'|'attack';
export function tacticalGuide(s:TacticalSnapshot,elapsed:number,reach:number,manaCost:number,busy:boolean,blocked:boolean,contains:(pattern:Hazard['pattern'],x:number,y:number,cx:number,cy:number,r:number)=>boolean){
 const age=Number.isFinite(elapsed)?Math.max(0,elapsed):Infinity;
 const now=s.now+Math.min(age,2000),distance=Math.hypot(s.player.x-s.foe.x,s.player.y-s.foe.y);
 const h=s.dungeon?.hazard;
 const dodge=s.outcome==='active'&&age<=2000&&now<s.deadline&&now>=(s.dodgeReadyAt??0)&&!busy;
 const skillWait=Math.max(0,s.skillReadyAt-now,s.nextActionAt-now);
 const danger=!!h&&contains(h.pattern,s.player.x,s.player.y,h.x,h.y,h.r);
 let tactic:Tactic;
 if(s.outcome!=='active')tactic='finished';
 else if(age>2000||now>=s.deadline)tactic='sync';
 else if(danger)tactic='evade';
 else if(h)tactic='watch';
 else if(busy||now<s.nextActionAt)tactic='recover';
 else if(blocked||distance>reach)tactic='approach';
 else if(s.mana<manaCost)tactic='mana';
 else if(skillWait===0)tactic='skill';
 else tactic='attack';
 return {tactic,distance:Math.round(distance),reach,skillWait,dodge,danger,blocked,lowHp:s.maxHp>0&&s.hp/s.maxHp<=.25};
}
export type RecentEvent={id:number;kind:string;amount?:number};
export function recentCombat(events:readonly RecentEvent[]){
 const seen=new Set<number>();let dealt=0,taken=0,dodges=0,guards=0,misses=0,count=0;
 for(const e of events.slice(-24)){
  if(seen.has(e.id))continue;seen.add(e.id);count++;
  const amount=Number.isFinite(e.amount)&&e.amount!>=0?e.amount!:0;
  if(e.kind==='hit')dealt+=amount;
  else if(e.kind==='enemy_hit')taken+=amount;
  else if(e.kind==='dodge')dodges++;
  else if(e.kind==='guard')guards++;
  else if(e.kind==='miss')misses++;
 }
 return {dealt,taken,dodges,guards,misses,count};
}
export type QuestFilter='all'|'ready'|'progress'|'locked'|'claimed';
export function questView<T extends {status:Exclude<QuestFilter,'all'>}>(rows:readonly T[],filter:QuestFilter){
 return {rows:filter==='all'?[...rows]:rows.filter(q=>q.status===filter),ready:rows.filter(q=>q.status==='ready').length};
}
