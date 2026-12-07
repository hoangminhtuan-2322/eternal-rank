import {canStand} from './exploration.ts';
import {packWorldSnapshot,unpackWorldSnapshot,type WorldWire} from './world-wire.ts';
import type {WorldSnapshot} from './world-sync.ts';
type Motion=[number,number,number,number];
type Change=[number,...Motion];
export type WorldDelta=[2,number,number,number,number,Motion,Change[]];
export type WorldPacket=WorldWire|WorldDelta;
const same=(a:unknown[],b:unknown[])=>a.length===b.length&&a.every((v,i)=>v===b[i]);
const motion=(p:WorldWire[3]):Motion=>[p[3],p[4],p[5],p[6]];
/** Exact baseline by acknowledged input sequence. Membership/identity changes send full keyframe. */
export function encodeWorldPacket(next:WorldSnapshot,base:WorldSnapshot|undefined,requestedBase:number):WorldPacket{
 const n=packWorldSnapshot(next);
 if(!base||base.ack!==requestedBase||next.ack<=base.ack||next.ack-base.ack>32||next.ack%25===0)return n;
 const b=packWorldSnapshot(base);
 if(!same(n[3].slice(0,3),b[3].slice(0,3))||n[4].length!==b[4].length||n[4].some((p,i)=>!same(p.slice(0,3),b[4][i].slice(0,3))))return n;
 const changes:Change[]=[];
 n[4].forEach((p,i)=>{const m=motion(p);if(!same(m,motion(b[4][i])))changes.push([i,...m]);});
 return [2,base.ack,next.tick,next.ack,next.online,motion(n[3]),changes];
}
function validMotion(v:unknown):v is Motion{
 return Array.isArray(v)&&v.length===4&&v.every(x=>typeof x==='number'&&Number.isFinite(x))&&canStand({x:v[0],y:v[1]});
}
/** Decode atomically; reject corrupt, repeated or mismatched delta, never partially apply. */
export function decodeWorldPacket(packet:unknown,base:WorldSnapshot|undefined):WorldSnapshot|undefined{
 if(!Array.isArray(packet))return;
 if(packet.length===5)return unpackWorldSnapshot(packet);
 if(packet.length!==7||packet[0]!==2||!base)return;
 const [,ack,tick,nextAck,online,self,changes]=packet;
 if(ack!==base.ack||!Number.isSafeInteger(nextAck)||nextAck<=ack||nextAck-ack>32||!Number.isSafeInteger(tick)||tick<base.tick||!validMotion(self)||!Array.isArray(changes)||changes.length>base.peers.length)return;
 const b=packWorldSnapshot(base),seen=new Set<number>();
 for(const change of changes){
  if(!Array.isArray(change)||change.length!==5)return;
  const [i,...m]=change;
  if(!Number.isInteger(i)||i<0||i>=b[4].length||seen.has(i)||!validMotion(m))return;
  seen.add(i);b[4][i]=[...b[4][i].slice(0,3),...m] as WorldWire[3];
 }
 const raw:WorldWire=[tick,nextAck,online,[...b[3].slice(0,3),...self] as WorldWire[3],b[4]];
 return unpackWorldSnapshot(raw);
}
