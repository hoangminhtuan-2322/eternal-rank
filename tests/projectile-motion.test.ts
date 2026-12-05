import assert from 'node:assert/strict';
import test from 'node:test';
import {traceProjectile,projectileAt} from '../apps/client/src/projectile-motion.ts';
import type {Shot} from '../packages/game-core/src/spatial-combat.ts';

const arrow:Shot={id:1,owner:'hero',x:330,y:128,vx:500,vy:0,remaining:200,radius:5,power:8};

test('visual projectile follows elapsed time and stops at the first pillar',()=>{
 const path=traceProjectile(arrow);
 assert.deepEqual(projectileAt(path,0),{x:330,y:128});
 assert.deepEqual(projectileAt(path,50),{x:355,y:128});
 assert.deepEqual(projectileAt(path,100),{x:367,y:128});
 assert.deepEqual(projectileAt(path,400),{x:367,y:128});
});
test('visual projectile honors remaining range, frame horizon, and stationary shots',()=>{
 const shot={...arrow,y:40,remaining:18};
 assert.deepEqual(projectileAt(traceProjectile(shot),900),{x:348,y:40});
 assert.deepEqual(projectileAt(traceProjectile({...shot,remaining:300}),900),{x:425,y:40});
 assert.deepEqual(projectileAt(traceProjectile({...shot,vx:0}),900),{x:330,y:40});
});
