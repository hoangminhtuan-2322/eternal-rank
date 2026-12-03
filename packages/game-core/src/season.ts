export const DAY_MS=86400000,SEASON_MS=30*DAY_MS,EVENT_MS=7*DAY_MS,COMMUNITY_HP=3600,ATTEMPT_CAP=5,DUEL_MS=600000,ROUND_CAP=8;
export const seasonFor=(anchor:number,now:number)=>{if(!Number.isSafeInteger(anchor)||!Number.isSafeInteger(now)||anchor<0||now<anchor)throw Error('Invalid season clock');return Math.floor((now-anchor)/SEASON_MS)+1;};
export function seasonWindow(anchor:number,id:number){if(!Number.isSafeInteger(id)||id<1)throw Error('Invalid season');const start=anchor+(id-1)*SEASON_MS,end=start+SEASON_MS;if(!Number.isSafeInteger(end))throw Error('Invalid season window');return {id,start,end,eventStart:end-EVENT_MS};}
export type Activity='hunt'|'boss'|'tower'|'quest';
export function activityPoints(kind:Activity,special:boolean){return {points:{hunt:1,boss:5,tower:3,quest:2}[kind],eventWins:special&&(kind==='boss'||kind==='tower')?1:0};}
export const moves=['attack','skill','guard'] as const;
export type Move=typeof moves[number];
export const isMove=(x:unknown):x is Move=>typeof x==='string'&&(moves as readonly string[]).includes(x);
export type RaidState={version:1;round:number;hp:number;mana:number;damage:number;result:'active'|'complete'|'defeat'|'expired'|'abandoned';frames:{round:number;move:Move;damage:number;received:number;hp:number;mana:number}[]};
export const createRaid=():RaidState=>({version:1,round:0,hp:100,mana:30,damage:0,result:'active',frames:[]});
export const dangerNext=(s:RaidState)=>(s.round+1)%3===0;
export function raidTurn(s:RaidState,move:Move):RaidState|null{
 if(s.result!=='active'||!isMove(move)||move==='skill'&&s.mana<10)return null;
 const round=s.round+1,damage=move==='attack'?12:move==='skill'?24:0,raw=dangerNext(s)?32:12,received=Math.min(s.hp,move==='guard'?Math.ceil(raw*.25):raw);
 const hp=s.hp-received,mana=Math.min(30,s.mana+(move==='skill'?-10:move==='guard'?8:2));
 const result=hp===0?'defeat':round===ROUND_CAP?'complete':'active';
 return {...s,round,hp,mana,damage:s.damage+damage,result,frames:[...s.frames,{round,move,damage,received,hp,mana}]};
}
export const cosmetics=[
 {id:'participant',kind:'title',vi:'Lữ khách Mùa Giải',en:'Season Wanderer'},
 {id:'champion',kind:'title',vi:'Vinh Quang Mùa Giải',en:'Season Glory'},
 {id:'event_aura',kind:'appearance',vi:'Hào quang Lễ Hội',en:'Festival Aura'},
 {id:'raid_frame',kind:'appearance',vi:'Khung Diệt Long',en:'Dragonfall Frame'}
] as const;
export type Cosmetic=typeof cosmetics[number]['id'];
export const cosmeticById=(x:unknown)=>cosmetics.find(c=>c.id===x);
export function seasonRewards(score:number,rank:number,eventWins:number,damage:number,bossDefeated:boolean):Cosmetic[]{
 const out:Cosmetic[]=[];if(score>0)out.push('participant');if(score>0&&rank>=1&&rank<=3)out.push('champion');if(eventWins>=5)out.push('event_aura');if(damage>0&&bossDefeated)out.push('raid_frame');return out;
}
