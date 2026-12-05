import {test} from 'node:test';
import assert from 'node:assert/strict';
import {groundDetails,riverEdge,shadowProfile} from '../apps/client/src/environment-art.ts';
test('ground detail is seeded, bounded and deterministic',()=>{
 const a=groundDetails(1600,1100),b=groundDetails(1600,1100);
 assert.deepEqual(a,b);assert.equal(a.length,480);
 assert.notDeepEqual(a,groundDetails(1600,1100,2719));
 for(const d of a)assert.ok(d.x>=0&&d.x<1600&&d.y>=0&&d.y<1100&&d.size>=2&&d.size<=7&&d.variant>=0&&d.variant<4);
 assert.equal(groundDetails(1600,1100,1,9999).length,640);
 assert.deepEqual(groundDetails(0,1100),[]);
 assert.deepEqual(groundDetails(1600,1100,1,NaN),[]);
});
test('river edge stays finite at and beyond bounds',()=>{
 assert.equal(riverEdge(550),1457);
 for(const y of [-1000,0,550,1100,9000])assert.ok(Number.isFinite(riverEdge(y))&&riverEdge(y)>=1457&&riverEdge(y)<=1640);
});
test('contact shadows scale predictably without changing collision geometry',()=>{
 assert.ok(shadowProfile(30,'tree').rx>shadowProfile(30,'pillar').rx);
 assert.deepEqual(shadowProfile(-1,'tree'),{rx:0,ry:0,dx:0,dy:0});
 assert.equal(shadowProfile(40,'crystal').ry,19.2);
});
