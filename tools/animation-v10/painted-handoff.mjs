import {contactOffset,DISPLAY_HEIGHT} from './painted-rig-contract.mjs';
const sides=['left','right'];
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
// Offline conservative gate: both targets must be reachable at the supplied pelvis.
// Never modifies world anchors, swaps anatomical feet, or advances simulation.
export function planPaintedHandoff(view,root,contacts,pelvis=[0,0],height=DISPLAY_HEIGHT){
 if(!Array.isArray(pelvis)||pelvis.length!==2||!pelvis.every(Number.isFinite))throw Error('Invalid pelvis');
 if(!contacts||!sides.every(s=>contacts[s]&&typeof contacts[s].planted==='boolean'&&Number.isSafeInteger(contacts[s].id)&&contacts[s].id>=0&&Number.isFinite(contacts[s].lift)&&contacts[s].lift>=0&&(!contacts[s].planted||contacts[s].lift===0))||contacts.left.id===contacts.right.id)throw Error('Invalid anatomical contacts');
 const targets={};let support=0,reachable=true;
 for(const side of sides){
  const c=contacts[side],offset=contactOffset(view,side,root,c.anchor,c.lift,height),l=view.legs[side],s=height/view.height;
  const upper=distance(l.start,l.joint)*s,lower=distance(l.joint,l.end)*s;
  const hip=[root[0]+(l.start[0]-view.root[0])*s+pelvis[0],root[1]+(l.start[1]-view.root[1])*s+pelvis[1]];
  const d=distance(hip,[c.anchor[0],c.anchor[1]-c.lift]);
  if(!Number.isFinite(upper)||!Number.isFinite(lower)||upper<=0||lower<=0||d>upper+lower+1e-8||d<Math.abs(upper-lower)-1e-8)reachable=false;
  if(c.planted)support++;
  targets[side]={id:c.id,planted:c.planted,offset,anchor:[...c.anchor],lift:c.lift};
 }
 return support&&reachable?{accepted:true,targets}:{accepted:false,reason:support?'unreachable':'no-support'};
}
