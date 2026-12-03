import type {Tx} from './db.ts';
import {quests,type Metric,type Scope,type Quest} from '../../../packages/content/src/quests.ts';
import {periodFor,questStatus} from '../../../packages/game-core/src/quest-tower.ts';
export async function recordQuestMetrics(tx:Tx,id:string,now:number,metrics:Partial<Record<Metric,number>>){
 const rows:(string|number)[][]=[];
 for(const scope of ['life','day','week'] as const)for(const [metric,n] of Object.entries(metrics))if(Number.isSafeInteger(n)&&n>0)rows.push([id,scope,periodFor(scope,now),metric,n]);
 if(!rows.length)return;
 const params=rows.flat(),values=rows.map((_,i)=>'('+Array.from({length:5},(_,j)=>'$'+(i*5+j+1)).join(',')+')').join(',');
 await tx.query('INSERT INTO er.quest_counters(character_id,scope,period,metric,amount) VALUES '+values+' ON CONFLICT(character_id,scope,period,metric) DO UPDATE SET amount=LEAST(1000000000,er.quest_counters.amount+EXCLUDED.amount)',params);
}
export async function questEntry(tx:Tx,id:string,q:Quest,period:number){
 const amount=Number((await tx.query('SELECT amount FROM er.quest_counters WHERE character_id=$1 AND scope=$2 AND period=$3 AND metric=$4',[id,q.scope,period,q.metric])).rows[0]?.amount??0);
 const claimed=(await tx.query('SELECT id FROM er.quest_claims WHERE character_id=$1 AND quest_id=$2 AND period=$3',[id,q.id,period])).rows[0]?.id as string|undefined;
 const previous=!q.previous||!!(await tx.query('SELECT 1 FROM er.quest_claims WHERE character_id=$1 AND quest_id=$2 AND period=-1',[id,q.previous])).rowCount;
 return {amount,claimed,status:questStatus(q,amount,!!claimed,previous)};
}
export async function questBoard(tx:Tx,id:string,now:number){
 const day=periodFor('day',now),week=periodFor('week',now);
 const counts=(await tx.query("SELECT scope,period,metric,amount FROM er.quest_counters WHERE character_id=$1 AND (scope='life' OR (scope='day' AND period=$2) OR (scope='week' AND period=$3))",[id,day,week])).rows;
 const claimed=(await tx.query('SELECT quest_id,period FROM er.quest_claims WHERE character_id=$1 AND period IN(-1,$2,$3)',[id,day,week])).rows;
 const has=(q:string,p:number)=>claimed.some(c=>c.quest_id===q&&Number(c.period)===p);
 const current=quests.map(q=>{const period=periodFor(q.scope,now),amount=Number(counts.find(c=>c.scope===q.scope&&Number(c.period)===period&&c.metric===q.metric)?.amount??0);return {...q,period,amount,status:questStatus(q,amount,has(q.id,period),!q.previous||has(q.previous,-1))};});
 // Return the oldest completed unclaimed past period for each repeatable template, never expire earned rewards.
 const backlog=[];
 for(const q of quests.filter(q=>q.scope!=='life')){
  const old=(await tx.query('SELECT c.period,c.amount FROM er.quest_counters c WHERE c.character_id=$1 AND c.scope=$2 AND c.metric=$3 AND c.amount>=$4 AND c.period<$5 AND NOT EXISTS(SELECT 1 FROM er.quest_claims k WHERE k.character_id=c.character_id AND k.quest_id=$6 AND k.period=c.period) ORDER BY c.period LIMIT 1',[id,q.scope,q.metric,q.target,periodFor(q.scope,now),q.id])).rows[0];
  if(old)backlog.push({...q,period:Number(old.period),amount:Number(old.amount),status:'ready'});
 }
 return {current,backlog,day,week};
}
export async function towerRecord(tx:Tx,id:string){
 const rows=(await tx.query('SELECT floor,elapsed_ms,cleared_at FROM er.tower_clears WHERE character_id=$1 ORDER BY floor',[id])).rows;
 return {highest:rows.at(-1)?.floor??0,totalMs:rows.reduce((n,r)=>n+r.elapsed_ms,0),clears:rows};
}
