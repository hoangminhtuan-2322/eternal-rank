import test from 'node:test';
import assert from 'node:assert/strict';
import {turnHeading,blendBodyPose,RenderCadence} from '../../apps/client/src/motion-polish.ts';
const vector=degrees=>({x:Math.cos(degrees*Math.PI/180),y:Math.sin(degrees*Math.PI/180)});
const angle=(a,b)=>Math.abs(Math.atan2(a.x*b.y-a.y*b.x,a.x*b.x+a.y*b.y));
test('eight headings, reversals, wraparound and reset preserve unit direction and bounded turn',()=>{
 for(let a=0;a<360;a+=45)for(let b=0;b<360;b+=45){let p=vector(a),target=vector(b);for(let i=0;i<12;i++){const next=turnHeading(p,target,16);assert.ok(Math.abs(Math.hypot(next.x,next.y)-1)<1e-9);assert.ok(angle(p,next)<=28.8*Math.PI/180+1e-9);assert.ok(angle(next,target)<=angle(p,target)+1e-9);p=next;}assert.ok(angle(p,target)<1e-9);}
 assert.ok(angle(turnHeading(vector(179),vector(-179),16),vector(-179))<1e-9);
 assert.ok(angle(turnHeading(vector(0),vector(180),0,true),vector(180))<1e-9);
 assert.deepEqual(turnHeading({x:0,y:1},{x:0,y:0},16),{x:0,y:1});
});
test('monster recovery converges without overshoot, alpha and reduced motion remain immediate',()=>{
 const start={sx:1.12,sy:.85,angle:-.05,alpha:1},end={sx:1,sy:1,angle:0,alpha:0};let p=start;
 for(let i=0;i<30;i++){const q=blendBodyPose(p,end,16,false);assert.ok(q.sx<=p.sx&&q.sx>=1&&q.sy>=p.sy&&q.sy<=1&&q.angle>=p.angle&&q.angle<=0);assert.equal(q.alpha,0);p=q;}
 assert.ok(Math.abs(p.sx-1)<.00001);assert.deepEqual(blendBodyPose(start,end,16,true),end);
});
test('render cadence reports actual sample intervals and resets hidden gaps',()=>{
 const c=new RenderCadence();let result;for(let i=0;i<=65;i++)result=c.sample(i*1000/60,true)??result;
 assert.ok(Math.abs(result.fps-60)<.001);assert.ok(Math.abs(result.p95-1000/60)<.001);
 c.sample(2000,false);assert.equal(c.sample(9000,true),undefined);assert.equal(c.sample(9016,true),undefined);
});
