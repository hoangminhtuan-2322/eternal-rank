import test from 'node:test';
import assert from 'node:assert/strict';
import {combatBenchmarkMode} from './combat-benchmark-mode.ts';
test('default and explicit video-on retain original fixture identities',()=>{
 const expected={recording:true,users:['browser_ugw042_a','browser_ugw042_b'],names:['Cavern A','Cavern B']};
 assert.deepEqual(combatBenchmarkMode(undefined),expected);
 assert.deepEqual(combatBenchmarkMode('on'),expected);
});
test('video-off uses isolated fixture identities and rejects invalid modes',()=>{
 const off=combatBenchmarkMode('off'),on=combatBenchmarkMode('on');
 assert.equal(off.recording,false);
 assert.equal(new Set([...off.users,...on.users]).size,4);
 assert.equal(new Set([...off.names,...on.names].map(n=>n.toLowerCase().normalize('NFC'))).size,4);
 assert.deepEqual(off.users,['browser_ugw042_off_a','browser_ugw042_off_b']);
 for(const value of [null,true,'OFF',''])assert.throws(()=>combatBenchmarkMode(value));
});
