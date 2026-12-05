import assert from 'node:assert/strict';

export function frameCounter(){
 let tail='',ready=0,heartbeat=0,changes=0;
 return {push(text){
  tail+=text;
  let end;
  while((end=tail.indexOf('\n\n'))!==-1){
   const frame=tail.slice(0,end);tail=tail.slice(end+2);
   if(frame.split('\n').includes(': ready'))ready++;
   if(frame.split('\n').includes(': heartbeat'))heartbeat++;
   if(frame.split('\n').includes('event: account-change'))changes++;
  }
  if(tail.length>16384)throw Error('Unexpected SSE frame size');
 },get ready(){return ready;},get heartbeat(){return heartbeat;},get changes(){return changes;}};
}
export function latencySummary(samples){
 if(!samples.length)return {count:0,p50:null,p95:null,p99:null,max:null};
 assert.ok(samples.every(x=>Number.isFinite(x)&&x>=0));
 const sorted=[...samples].sort((a,b)=>a-b);
 const at=p=>Math.round(sorted[Math.ceil(p*sorted.length)-1]*100)/100;
 return {count:sorted.length,p50:at(.5),p95:at(.95),p99:at(.99),max:at(1)};
}
export function verifyIdleRewards(expected,rows){
 assert.equal(rows.length,expected.size,'One row per fixture character');
 const seen=new Set();
 for(const row of rows){
  const reward=expected.get(row.id);assert.ok(reward,'Unexpected fixture character');
  assert.ok(!seen.has(row.id),'Duplicate fixture character');seen.add(row.id);
  assert.equal(Number(row.receipts),1,'Exactly one idle receipt');
  assert.equal(row.exp,String(reward.exp));assert.equal(row.gold,String(reward.gold));
  assert.equal(row.receipt_exp,String(reward.exp));assert.equal(row.receipt_gold,String(reward.gold));
 }
}
