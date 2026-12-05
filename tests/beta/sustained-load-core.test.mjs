import test from 'node:test';
import assert from 'node:assert/strict';
import {frameCounter,latencySummary,verifyIdleRewards} from './sustained-load-core.mjs';
test('counts complete SSE frames across arbitrary transport boundaries',()=>{
 const c=frameCounter();c.push('retry: 5000\n: re');assert.equal(c.ready,0);
 c.push('ady\n\n: heartbeat\n\nevent: account-');c.push('change\ndata: {}\n\n');
 assert.deepEqual([c.ready,c.heartbeat,c.changes],[1,1,1]);
 assert.throws(()=>c.push('x'.repeat(16385)),/frame size/);
});
test('nearest-rank latency statistics do not mutate samples',()=>{
 const input=[100,4,2,10];assert.deepEqual(latencySummary(input),{count:4,p50:4,p95:100,p99:100,max:100});
 assert.deepEqual(input,[100,4,2,10]);assert.equal(latencySummary([]).p95,null);
 assert.throws(()=>latencySummary([NaN]));
});
test('conservation check rejects duplicate receipt, duplicate character and wrong balances',()=>{
 const expected=new Map([['a',{exp:3,gold:2}],['b',{exp:6,gold:4}]]);
 const rows=[{id:'a',receipts:1,exp:'3',gold:'2',receipt_exp:'3',receipt_gold:'2'},{id:'b',receipts:1,exp:'6',gold:'4',receipt_exp:'6',receipt_gold:'4'}];
 verifyIdleRewards(expected,rows);
 for(const bad of [[{...rows[0],receipts:2},rows[1]],[rows[0],rows[0]],[{...rows[0],gold:'3'},rows[1]],[{...rows[0],receipt_exp:'2'},rows[1]]])assert.throws(()=>verifyIdleRewards(expected,bad));
});
