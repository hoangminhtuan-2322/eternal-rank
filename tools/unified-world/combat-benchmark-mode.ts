// Keep the original video-on acceptance as the default; the comparison is explicit.
export function combatBenchmarkMode(value:unknown){
 if(value!==undefined&&value!=='on'&&value!=='off')throw Error('Invalid UGW combat recording mode');
 const recording=value!=='off';
 return {recording,users:recording?['browser_ugw042_a','browser_ugw042_b']:['browser_ugw042_off_a','browser_ugw042_off_b'],names:recording?['Cavern A','Cavern B']:['Cavern C','Cavern D']};
}
