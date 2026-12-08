// Offline authoring gate only. This module is not a production renderer.
export const CLASSES=Object.freeze(['berserker','ranger','elementalist']);
export const HEADINGS=Object.freeze(['S','SE','E','NE','N','NW','W','SW']);
export const ART_HEIGHT=384;
export const DISPLAY_HEIGHT=106;
const finite=Number.isFinite;
const point=p=>Array.isArray(p)&&p.length===2&&p.every(finite);
const inside=(p,w,h)=>point(p)&&p[0]>=0&&p[0]<=w&&p[1]>=0&&p[1]<=h;
const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const exactKeys=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const fail=m=>{throw Error(m);};
function validateLimb(l,w,h,label,leg){
 if(!l||![l.start,l.joint,l.end].every(p=>inside(p,w,h))||length(l.start,l.joint)<1||length(l.joint,l.end)<1)fail(label+': invalid joint chain');
 if(!Array.isArray(l.outline)||l.outline.length<3||!l.outline.every(p=>inside(p,w,h)))fail(label+': invalid outline');
 const area=l.outline.reduce((a,p,i)=>{const q=l.outline[(i+1)%l.outline.length];return a+p[0]*q[1]-q[0]*p[1];},0);
 if(Math.abs(area)<2)fail(label+': degenerate outline');
 if(leg&&!(l.start[1]<l.joint[1]&&l.joint[1]<l.end[1]))fail(label+': non-neutral leg chain');
}
/** Validates metadata, not decoded pixels, visual quality, licensing or IK reach. */
export function validatePaintedRigPack(pack){
 if(pack?.version!==1||pack.style!=='painted'||!exactKeys(pack.classes,CLASSES))fail('Invalid painted rig pack');
 const digests=new Set();let count=0;
 for(const kind of CLASSES){
  const views=pack.classes[kind];if(!exactKeys(views,HEADINGS))fail(kind+': eight distinct views required');
  for(const heading of HEADINGS){
   const v=views[heading],label=kind+'/'+heading;
   if(!v||v.image!==`painted-v10/${kind}/${heading}.png`||v.width<64||v.width>512||!Number.isInteger(v.width)||v.height!==ART_HEIGHT||!inside(v.root,v.width,v.height))fail(label+': invalid image/root metadata');
   if(typeof v.sha256!=='string'||!/^[a-f0-9]{64}$/.test(v.sha256)||digests.has(v.sha256))fail(label+': missing or duplicate artwork digest');
   digests.add(v.sha256);
   for(const part of ['arms','legs']){
    if(!exactKeys(v[part],['left','right']))fail(label+': missing anatomical '+part);
    for(const side of ['left','right'])validateLimb(v[part][side],v.width,v.height,label+'/'+part+'/'+side,part==='legs');
   }
   count++;
  }
 }
 return {classes:CLASSES.length,headings:HEADINGS.length,views:count};
}
/** Desired foot offset in display pixels for a new independently authored view.
 * The same world anchor must be retained by the caller. No mirroring, movement
 * of the root, or claim that the desired target is anatomically reachable. */
export function contactOffset(view,side,worldRoot,anchor,lift=0,displayHeight=DISPLAY_HEIGHT){
 const foot=view?.legs?.[side]?.end,origin=view?.root;
 if(!['left','right'].includes(side)||!point(foot)||!point(origin)||!finite(view.height)||view.height<=0||!point(worldRoot)||!point(anchor)||!finite(lift)||lift<0||!finite(displayHeight)||displayHeight<=0)fail('Invalid contact projection');
 const s=displayHeight/view.height;
 return [anchor[0]-worldRoot[0]-(foot[0]-origin[0])*s,anchor[1]-worldRoot[1]-(foot[1]-origin[1])*s-lift];
}
