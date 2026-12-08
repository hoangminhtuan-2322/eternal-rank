// Input transport cadence: keep regular polling unchanged; only wake early for changed intent.
// The server still enforces its original 10 requests/session/second limit.
export const WORLD_INPUT_MIN_MS=125;
export const WORLD_INPUT_POLL_MS=200;
export function urgentInputDelay(now:number,lastStarted:number){
 return Math.max(0,WORLD_INPUT_MIN_MS-(now-lastStarted));
}
export function inputIntentChanged(mask:number,run:boolean,sentMask:number,sentRun:boolean){
 return mask!==sentMask||(mask!==0&&run!==sentRun);
}
