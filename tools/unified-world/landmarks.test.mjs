import test from 'node:test';
import assert from 'node:assert/strict';
import {landmarks,nearestLandmark,INTERACTION_RADIUS} from '../../apps/client/src/world-landmarks.ts';
import {canStand,WORLD} from '../../packages/game-core/src/exploration.ts';
test('all interactions have distinct reachable positions and valid windows',()=>{
 assert.equal(new Set(landmarks.map(p=>p.id)).size,landmarks.length);
 for(const p of landmarks){assert.ok(canStand(p));assert.equal(nearestLandmark(p)?.id,p.id);assert.ok(p.vi&&p.en);}
});
test('spawn is safe and does not auto-open a window',()=>{assert.ok(canStand(WORLD.spawn));assert.equal(nearestLandmark(WORLD.spawn),undefined);});
test('interaction radius is inclusive, with invalid coordinates rejected',()=>{
 const p=landmarks[0];assert.equal(nearestLandmark({x:p.x,y:p.y-INTERACTION_RADIUS})?.id,p.id);
 assert.equal(nearestLandmark({x:p.x,y:p.y-INTERACTION_RADIUS-.01}),undefined);
 for(const v of [NaN,Infinity,-Infinity])assert.equal(nearestLandmark({x:v,y:p.y}),undefined);
 assert.equal(nearestLandmark(p,-1),undefined);
});
