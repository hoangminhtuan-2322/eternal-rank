// Balanced order keeps warmup/runner drift from always favoring one condition.
export const RECORDING_ORDER=Object.freeze([true,false,false,true]);
export function summarizeRecording(trials){
 if(trials.length!==RECORDING_ORDER.length||trials.some((t,i)=>t.recording!==RECORDING_ORDER[i]||t.clients.length!==2||t.clients.some(c=>!Number.isFinite(c.fps)||c.fps<=0||!Number.isFinite(c.p95)||c.p95<=0)))throw Error('Incomplete matched recording trials');
 const avg=values=>values.reduce((a,b)=>a+b,0)/values.length;
 const mode=recording=>{const clients=trials.filter(t=>t.recording===recording).flatMap(t=>t.clients);return {fps:avg(clients.map(c=>c.fps)),meanClientP95:avg(clients.map(c=>c.p95)),samples:clients.length};};
 const on=mode(true),off=mode(false);
 return {on,off,fpsDifference:off.fps-on.fps};
}
