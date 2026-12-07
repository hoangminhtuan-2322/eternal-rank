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
