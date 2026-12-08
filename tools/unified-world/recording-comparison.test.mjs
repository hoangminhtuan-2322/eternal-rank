import test from 'node:test';
import assert from 'node:assert/strict';
import {RECORDING_ORDER,summarizeRecording} from './recording-comparison.mjs';
const trials=()=>RECORDING_ORDER.map(recording=>({recording,clients:[{fps:recording?40:55,p95:recording?40:25},{fps:recording?44:57,p95:recording?42:27}]}));
test('ABBA order and paired clients produce separate recording aggregates',()=>{
 assert.deepEqual(RECORDING_ORDER,[true,false,false,true]);
 assert.deepEqual(summarizeRecording(trials()),{on:{fps:42,meanClientP95:41,samples:4},off:{fps:56,meanClientP95:26,samples:4},fpsDifference:14});
});
test('reject incomplete, misordered and invalid samples',()=>{
 assert.throws(()=>summarizeRecording(trials().slice(1)));
 const wrong=trials();wrong[1].recording=true;assert.throws(()=>summarizeRecording(wrong));
 const bad=trials();bad[0].clients[0].fps=NaN;assert.throws(()=>summarizeRecording(bad));
});
