/** Opt-in integration contract for approved directional art. No auto-loading or gameplay changes. */
export const headings=['S','SE','E','NE','N','NW','W','SW'] as const;
export const counts={idle:1,walk:12,run:12,turn:13,attack:13,dodge:13} as const;
export type Heading=typeof headings[number];
export type Action=keyof typeof counts;
export type Hero='berserker'|'ranger'|'elementalist';
export type Page={name:string;width:number;height:number;frames:number;decodedBytes:number;pngBytes:number};
export type Manifest={version:1;classes:Record<Hero,Record<Action,Page[]>>};
export type Rect={x:number;y:number;w:number;h:number};
export type Frame={frame:Rect;rotated:false;trimmed:true;spriteSourceSize:Rect;sourceSize:{w:number;h:number};pivot:{x:number;y:number}};
export type Atlas={frames:Record<string,Frame>;meta:{size:{w:number;h:number}}};
export type Selection={texture:string;frame:string;origin:{x:number;y:number};trim:Rect;source:{w:number;h:number}};
export const frameName=(heading:Heading,action:Action,index:number)=>`${heading}/${action}/${String(index).padStart(2,'0')}`;
export function headingFor(dx:number,dy:number,previous:Heading):Heading{
 if(!Number.isFinite(dx)||!Number.isFinite(dy)||Math.hypot(dx,dy)<.001)return previous;
 const angle=Math.atan2(dx,dy),last=headings.indexOf(previous)*Math.PI/4;
 const delta=Math.atan2(Math.sin(angle-last),Math.cos(angle-last));
 if(Math.abs(delta)<=Math.PI/8+Math.PI/36)return previous;
 return headings[(Math.round(angle/(Math.PI/4))+8)%8];
}
export function frameIndex(action:Action,phase:number):number{
 const n=counts[action];if(n===1||!Number.isFinite(phase))return 0;
 if(action==='walk'||action==='run')return Math.floor(((phase%1+1)%1)*n);
 return Math.round(Math.max(0,Math.min(1,phase))*(n-1));
}
export function actionLoadPlan(manifest:Manifest,kind:Hero,action:Action,base:string){
 if(manifest.version!==1)throw Error('Unsupported atlas version');
 const pages=manifest.classes[kind]?.[action];
 if(!pages?.length)throw Error('Missing directional action');
 const names=new Set<string>();let count=0;
 const plan=pages.map((p,i)=>{
  if(p.name!==`${kind}-${action}-${i}`||names.has(p.name)||![128,256,512,1024].includes(p.width)||![128,256,512,1024].includes(p.height)||p.decodedBytes!==p.width*p.height*4||!Number.isInteger(p.frames)||p.frames<=0)throw Error('Invalid atlas page');
  names.add(p.name);count+=p.frames;
  const root=base.replace(/\/$/,'')+'/'+p.name;
  return {key:'directional-'+p.name,image:root+'.png',data:root+'.json',bytes:p.decodedBytes,page:p};
 });
 if(count!==headings.length*counts[action])throw Error('Incomplete action');
 return plan;
}
/** Build only after the PNG and JSON pages are loaded; reject incomplete/incorrect assets. */
export function indexAction(plan:ReturnType<typeof actionLoadPlan>,action:Action,atlases:Record<string,Atlas>){
 const result=new Map<string,Selection>();
 for(const entry of plan){
  const a=atlases[entry.key];if(!a||a.meta.size.w!==entry.page.width||a.meta.size.h!==entry.page.height||Object.keys(a.frames).length!==entry.page.frames)throw Error('Atlas page mismatch');
  for(const [name,f] of Object.entries(a.frames)){
   const r=f.frame,t=f.spriteSourceSize,s=f.sourceSize;
   if(result.has(name)||f.rotated!==false||f.trimmed!==true||![r.x,r.y,r.w,r.h,t.x,t.y,t.w,t.h,s.w,s.h].every(Number.isInteger)||r.x<2||r.y<2||r.w<1||r.h<1||r.x+r.w+2>a.meta.size.w||r.y+r.h+2>a.meta.size.h||t.x<0||t.y<0||t.w!==r.w||t.h!==r.h||t.x+t.w>s.w||t.y+t.h>s.h||s.w!==160||s.h!==160||f.pivot.x!==.5||f.pivot.y!==.825)throw Error('Invalid directional frame');
   result.set(name,{texture:entry.key,frame:name,origin:f.pivot,trim:t,source:s});
  }
 }
 for(const h of headings)for(let i=0;i<counts[action];i++)if(!result.has(frameName(h,action,i)))throw Error('Missing directional frame');
 if(result.size!==headings.length*counts[action])throw Error('Unexpected directional frames');
 return result;
}
/** A missing frame is a fallback signal; callers must keep the existing painted rig. */
export function selectFrame(index:ReadonlyMap<string,Selection>,heading:Heading,action:Action,phase:number){return index.get(frameName(heading,action,frameIndex(action,phase)));}
