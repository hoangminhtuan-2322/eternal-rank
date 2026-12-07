import {maskFromDirections,type WorldSnapshot,type WorldPlayer,type WorldJoin} from '../../../packages/game-core/src/world-sync.ts';
import {unpackWorldSnapshot} from '../../../packages/game-core/src/world-wire.ts';
import {canStand,type Direction,type Point} from '../../../packages/game-core/src/exploration.ts';
export type WorldConnection='connecting'|'online'|'reconnecting'|'in-use'|'unauthorized';
const api=(import.meta.env?.VITE_API_URL||'http://localhost:3001').replace(/\/$/,'')+'/api/world';
const validPlayer=(v:WorldPlayer)=>v&&typeof v.id==='string'&&typeof v.name==='string'&&['berserker','ranger','elementalist'].includes(v.kind)&&canStand(v)&&Number.isFinite(v.vx)&&Number.isFinite(v.vy);
function valid(v:WorldSnapshot):boolean{return !!v&&Number.isSafeInteger(v.tick)&&v.tick>=0&&Number.isSafeInteger(v.ack)&&v.ack>=0&&validPlayer(v.self)&&Array.isArray(v.peers)&&v.peers.length<=49&&v.peers.every(validPlayer)&&Number.isInteger(v.online)&&v.online>=1&&v.online<=50;}
export class WorldBuffer{
 private previous:WorldSnapshot|undefined;
 private current:WorldSnapshot|undefined;
 private arrived=0;
 private interval=200;
 push(snapshot:WorldSnapshot,now:number,reset=false){
  if(!valid(snapshot))throw Error('INVALID_WORLD_SNAPSHOT');
  if(!reset&&this.current&&(snapshot.tick<this.current.tick||snapshot.ack<this.current.ack))throw Error('STALE_WORLD_SNAPSHOT');
  const rendered=reset?undefined:this.sample(now);
  this.previous=!reset&&this.current&&rendered?{...this.current,self:{...this.current.self,...rendered.self},peers:rendered.peers}:undefined;
  this.current=snapshot;
  this.interval=Math.max(100,Math.min(500,now-this.arrived));this.arrived=now;
 }
 clear(){this.previous=undefined;this.current=undefined;}
 latest(){return this.current;}
 sample(now:number):{self:Point;peers:WorldPlayer[]}|undefined{
  if(!this.current)return;
  const c=this.current,p=this.previous,t=p?Math.max(0,Math.min(1,(now-this.arrived)/this.interval)):1;
  const blend=(next:WorldPlayer,old:WorldPlayer|undefined):WorldPlayer=>{
   if(!old||old.id!==next.id)return next;
   const x=old.x+(next.x-old.x)*t,y=old.y+(next.y-old.y)*t;
   return canStand({x,y})?{...next,x,y}:next;
  };
  return {self:blend(c.self,p?.self),peers:now-this.arrived>1200?[]:c.peers.map(v=>blend(v,p?.peers.find(o=>o.id===v.id)))};
 }
}
export function connectWorld(options:{input:()=>ReadonlySet<Direction>;running:()=>boolean;status:(s:WorldConnection)=>void;clearInput:()=>void;snapshot:(s:WorldSnapshot)=>void}){
 const buffer=new WorldBuffer(),client=crypto.randomUUID();
 let alive=true,lease='',seq=0,timer=0,controller:AbortController|undefined,failures=0,terminal=false;
 const post=async(path:string,body:object)=>{
  const c=new AbortController();controller=c;
  const timeout=window.setTimeout(()=>c.abort(),2500);
  try{const response=await fetch(api+path,{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:c.signal});return {status:response.status,value:await response.json()};}
  finally{clearTimeout(timeout);if(controller===c)controller=undefined;}
 };
 async function poll(){
  if(!alive||terminal)return;
  let delay=200;
  try{
   if(document.hidden||navigator.onLine===false){options.clearInput();options.status('reconnecting');delay=1000;return;}
   if(!lease){
    const r=await post('/join',{client});if(!alive)return;
    if(r.status===401){options.status('unauthorized');terminal=true;return;}
    if(r.status===409&&r.value?.error==='WORLD_IN_USE'){options.status('in-use');delay=1800;return;}
    if(r.status!==200)throw Error('JOIN');
    const joined=r.value as WorldJoin;if(typeof joined.lease!=='string'||!valid(joined.snapshot))throw Error('INVALID_JOIN');
    lease=joined.lease;seq=joined.snapshot.ack;buffer.push(joined.snapshot,performance.now(),true);options.snapshot(joined.snapshot);
   }else{
    const mask=maskFromDirections(options.input());
    const r=await post('/input',{lease,seq:++seq,mask,run:options.running()});if(!alive)return;
    if(r.status===401){options.clearInput();options.status('unauthorized');terminal=true;return;}
    if(r.status===404||r.value?.error==='STALE_INPUT'){lease='';options.clearInput();options.status('reconnecting');delay=500;return;}
    if(r.status!==200)throw Error('SYNC');
    const snapshot=unpackWorldSnapshot(r.value);if(!snapshot)throw Error('INVALID_WIRE');buffer.push(snapshot,performance.now());options.snapshot(snapshot);
   }
   failures=0;options.status('online');
  }catch{if(alive){options.clearInput();options.status('reconnecting');delay=Math.min(2000,250*2**Math.min(++failures,3));}}
  finally{if(alive&&!terminal)timer=window.setTimeout(poll,delay);}
 }
 options.status('connecting');void poll();
 return {buffer,dispose(){alive=false;clearTimeout(timer);controller?.abort();if(lease)void fetch(api+'/leave',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({lease}),keepalive:true}).catch(()=>{});buffer.clear();}};
}
