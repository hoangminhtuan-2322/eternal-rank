import {canStand,type HeroClass} from './exploration.ts';
import type {WorldPlayer,WorldSnapshot} from './world-sync.ts';
const kinds=['berserker','ranger','elementalist'] as const;
type WirePlayer=[string,string,number,number,number,number,number];
export type WorldWire=[number,number,number,WirePlayer,WirePlayer[]];
const round=(v:number)=>Math.round(v*100)/100;
function packPlayer(p:WorldPlayer):WirePlayer{
 const rounded={x:round(p.x),y:round(p.y)};
 const point=canStand(rounded)?rounded:p; // Never quantize through a collision boundary.
 return [p.id,p.name,kinds.indexOf(p.kind),point.x,point.y,round(p.vx),round(p.vy)];
}
export function packWorldSnapshot(s:WorldSnapshot):WorldWire{
 return [s.tick,s.ack,s.online,packPlayer(s.self),s.peers.map(packPlayer)];
}
function unpackPlayer(v:unknown):WorldPlayer|undefined{
 if(!Array.isArray(v)||v.length!==7)return;
 const [id,name,k,x,y,vx,vy]=v;
 if(typeof id!=='string'||!id||id.length>64||typeof name!=='string'||name.length>64||!Number.isInteger(k)||k<0||k>2||![x,y,vx,vy].every(Number.isFinite)||!canStand({x,y}))return;
 return {id,name,kind:kinds[k] as HeroClass,x,y,vx,vy};
}
export function unpackWorldSnapshot(v:unknown):WorldSnapshot|undefined{
 if(!Array.isArray(v)||v.length!==5)return;
 const [tick,ack,online,rawSelf,rawPeers]=v;
 if(!Number.isSafeInteger(tick)||tick<0||!Number.isSafeInteger(ack)||ack<0||!Number.isInteger(online)||online<1||online>50||!Array.isArray(rawPeers)||rawPeers.length>49||rawPeers.length>=online)return;
 const self=unpackPlayer(rawSelf);if(!self)return;
 const ids=new Set([self.id]),peers:WorldPlayer[]=[];
 for(const raw of rawPeers){const p=unpackPlayer(raw);if(!p||ids.has(p.id))return;ids.add(p.id);peers.push(p);}
 return {tick,ack,online,self,peers};
}
