import {fixedWindowLimiter} from './rate-limit.ts';

// Origin is authoritative when present. Fetch Metadata also protects cookie-bearing
// GET navigations/subresources (some game reads advance server-owned state).
export function apiOriginAllowed(method:string,origin:unknown,fetchSite:unknown,allowed:string){
 if(origin!==undefined)return origin===allowed;
 if(method!=='GET'&&method!=='HEAD'&&method!=='OPTIONS')return false;
 return fetchSite===undefined||fetchSite==='same-origin'||fetchSite==='none';
}

// Independent bounded per-account quotas complement, not replace, the IP quota.
// Call with a validated, normalized username or authenticated user id.
export function accountAttemptLimits(clock=()=>performance.now()){
 const login=fixedWindowLimiter(4096,60000,clock);
 const reset=fixedWindowLimiter(4096,60000,clock);
 const recovery=fixedWindowLimiter(4096,60000,clock);
 return (action:'login'|'reset'|'recovery',key:string)=>{
  if(action==='login')return login(key,8);
  if(action==='reset')return reset(key,5);
  return recovery(key,5);
 };
}
