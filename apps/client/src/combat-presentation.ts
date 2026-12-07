import {VIEW,cameraFor,type Point} from '../../../packages/game-core/src/exploration.ts';
import type {Mob} from '../../../packages/game-core/src/open-world-combat.ts';
export type RenderTarget=Point&{id:string};
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export function combatCamera(self:Point,target:Point|undefined){
 if(!target||self.y<900||Math.hypot(target.x-self.x,target.y-self.y)>240)return cameraFor(self);
 return cameraFor({x:self.x+clamp((target.x-self.x)*.28,-64,64),y:self.y+clamp((target.y-self.y)*.18,-36,36)});
}
export function cycleCombatTarget(self:Point,mobs:readonly Mob[],visible:readonly RenderTarget[],current:string,reverse=false){
 const shown=new Set(visible.filter(p=>p.x>=20&&p.x<=VIEW.width-20&&p.y>=20&&p.y<=VIEW.height-20).map(p=>p.id));
 const candidates=mobs.filter(m=>m.hp>0&&shown.has(m.id)).sort((a,b)=>Math.hypot(a.x-self.x,a.y-self.y)-Math.hypot(b.x-self.x,b.y-self.y)||a.id.localeCompare(b.id));
 if(!candidates.length)return '';
 const index=candidates.findIndex(m=>m.id===current);
 return candidates[index<0?(reverse?candidates.length-1:0):(index+(reverse?-1:1)+candidates.length)%candidates.length].id;
}
/** Pure presentation: never changes authoritative coordinates, reach or damage. */
export function mobPose(kind:Mob['kind'],state:Mob['state'],gait:number,age:number,hitAge:number,reduced:boolean){
 if(reduced)return {sx:1,sy:1,angle:0,alpha:1};
 const phase=gait/14*Math.PI*2,walk=state==='chase',windup=state==='windup';
 const slime=kind==='training_slime';
 const wave=walk?Math.sin(phase):0;
 const brace=windup?Math.sin(Math.PI*clamp(age/450,0,1)):0;
 const impact=hitAge>=0&&hitAge<180?Math.sin(Math.PI*hitAge/180):0;
 return {sx:1+wave*(slime?.09:.025)+brace*.055+impact*.04,sy:1-wave*(slime?.075:.025)-brace*.07-impact*.04,angle:walk&&!slime?wave*.035:0,alpha:state==='dead'?1-clamp(age/440,0,1):1};
}
export function peerLabelLane(self:Point,peer:Point&{id:string},peers:readonly (Point&{id:string})[]){
 if(Math.hypot(self.x-peer.x,self.y-peer.y)>60&&!peers.some(p=>p.id!==peer.id&&Math.hypot(p.x-peer.x,p.y-peer.y)<60))return 0;
 const nearby=peers.filter(p=>Math.hypot(p.x-peer.x,p.y-peer.y)<60).map(p=>p.id).sort();
 return Math.min(5,nearby.indexOf(peer.id)+1)*16;
}
export function withinCombatView(p:Point,camera:Point,margin=100){
 return p.x>=camera.x-margin&&p.x<=camera.x+VIEW.width+margin&&p.y>=camera.y-margin&&p.y<=camera.y+VIEW.height+margin;
}
export function weaponStrikeAngle(weapon:string,age:number,skill:boolean,vertical:number,reduced:boolean){
 if(reduced||age<0||age>=430)return .38;
 const t=clamp(age/430,0,1),rise=Math.sin(Math.PI*t),drive=Math.sin(2*Math.PI*t);
 if(weapon==='bow'||weapon==='crossbow'||weapon==='staff')return .38*(1-rise)+clamp(vertical,-1,1)*.68*rise;
 return .38-drive*(skill?1.3:.95);
}

export type LabelAnchor=Point&{id:string;width:number;height:number;priority:number};
/** Bounded nameplate packing, independent from physics and input hitboxes. */
export function layoutCombatLabels(anchors:readonly LabelAnchor[],camera:Point){
 const offsets=new Map<string,number|null>(),placed:{x:number;y:number;width:number;height:number}[]=[];
 for(const a of [...anchors].sort((a,b)=>b.priority-a.priority||a.id.localeCompare(b.id))){
  let chosen:number|null=null;
  for(const offset of [0,-20,-40,-60,-80,20]){
   const box={x:a.x-a.width/2,y:a.y-a.height+offset,width:a.width,height:a.height};
   if(box.y<camera.y+4||box.y+box.height>camera.y+VIEW.height-4)continue;
   if(placed.some(p=>box.x<p.x+p.width+4&&p.x<box.x+box.width+4&&box.y<p.y+p.height+3&&p.y<box.y+box.height+3))continue;
   chosen=offset;placed.push(box);break;
  }
  // The selected target remains readable even when no free lane exists.
  offsets.set(a.id,chosen===null&&a.priority>=3?0:chosen);
 }
 return offsets;
}
export function combatCameraStep(current:Point,target:Point,dt:number,reduced:boolean):Point{
 if(reduced||Math.hypot(target.x-current.x,target.y-current.y)>240)return {...target};
 const distance=Math.hypot(target.x-current.x,target.y-current.y),weight=1-Math.exp(-clamp(dt,0,100)/(distance>80?45:70));
 return {x:Math.abs(target.x-current.x)<.7?current.x:current.x+(target.x-current.x)*weight,y:Math.abs(target.y-current.y)<.7?current.y:current.y+(target.y-current.y)*weight};
}

const smooth01=(v:number)=>{const t=clamp(v,0,1);return t*t*(3-2*t);};
/** Distance-driven gait and smoothly blended windup/recovery; the feet remain at the render anchor. */
export function advancedMobPose(kind:Mob['kind'],state:Mob['state'],gait:number,blend:number,age:number,hitAge:number,reduced:boolean,boss=false){
 if(reduced)return {sx:1,sy:1,angle:0,alpha:1};
 const slime=kind==='training_slime',stride=slime?32:kind==='training_wolf'?48:64;
 const wave=Math.sin(gait/stride*2*Math.PI),effort=clamp(blend,0,1);
 const charge=state==='windup'?smooth01(age/(boss?900:220)):0;
 const recoil=hitAge>=0&&hitAge<260?Math.sin(Math.PI*hitAge/260):0;
 const dying=state==='dead'?smooth01(age/440):0;
 return {sx:1+wave*effort*(slime?.075:.022)+charge*.06+recoil*.035,sy:1-wave*effort*(slime?.09:.034)-charge*.085-recoil*.045,angle:slime?0:wave*effort*.025-charge*.018+recoil*.015,alpha:1-dying};
}
export function overlapOpacity(distance:number,reduced:boolean){
 if(reduced)return distance<24?.65:1;
 return .5+.5*smooth01((distance-12)/42);
}
/** Match weapon anticipation, release and recovery to the existing hand rig. */
export function advancedStrikeAngle(weapon:string,age:number,skill:boolean,vertical:number,reduced:boolean){
 if(reduced||age<0||age>=430)return .38;
 const ranged=weapon==='bow'||weapon==='crossbow'||weapon==='staff',heavy=weapon==='greatsword'||weapon==='staff';
 const prep=ranged?88:heavy?70:48,release=ranged?120:heavy?172:137;
 const aim=clamp(vertical,-1,1)*.65,back=ranged?aim+.12:.38+(skill?.78:.58),follow=ranged?aim-.07:.38-(skill?1.34:1.08);
 if(age<prep)return .38+(back-.38)*smooth01(age/prep);
 if(age<release)return back+(follow-back)*smooth01((age-prep)/(release-prep));
 return follow+(.38-follow)*smooth01((age-release)/(430-release));
}
