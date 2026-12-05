import assert from 'node:assert/strict';
import {test} from 'node:test';
import {WORLD,canStand} from '../packages/game-core/src/exploration.ts';
import {TRIAL_IDS,TRIALS,advanceTrial,beginTrial,nextCheckpoint,readTrialRecords,trialMedal,updateTrialRecords} from '../packages/game-core/src/exploration-trials.ts';

test('each course returns to spawn with a walkable route through all checkpoints',()=>{
 for(const id of TRIAL_IDS){
  const {checkpoints,goldMs,silverMs}=TRIALS[id];
  let from=WORLD.spawn as {x:number;y:number};
  let total=0;
  for(const point of checkpoints){
   const distance=Math.hypot(point.x-from.x,point.y-from.y);
   assert.ok(distance>48,id+' has separated checkpoints');
   total+=distance;
   const samples=Math.ceil(distance/4);
   for(let i=0;i<=samples;i++){
    const progress=i/samples;
    const position={x:from.x+(point.x-from.x)*progress,y:from.y+(point.y-from.y)*progress};
    assert.ok(canStand(position),id+' crosses an obstacle at '+JSON.stringify(position));
   }
   from=point;
  }
  assert.deepEqual(from,WORLD.spawn);
  assert.ok(goldMs>=total/WORLD.runSpeed*1000);
  assert.ok(silverMs>goldMs);
 }
});

test('timing starts with movement, points count in order, and completion freezes',()=>{
 const trial=beginTrial('courtyard');
 const points=TRIALS.courtyard.checkpoints;
 assert.strictEqual(advanceTrial(trial,points[0],10,false),trial);
 const started=advanceTrial(trial,points[1],500,true);
 assert.equal(started.startedAt,500);
 assert.equal(started.reached,0);
 const first=advanceTrial(started,points[0],900,true);
 assert.equal(first.reached,1);
 assert.strictEqual(advanceTrial(first,points[0],1000,true),first);
 const finish=points.slice(1).reduce((state,p,i)=>advanceTrial(state,p,1600+700*i,true),first);
 assert.equal(finish.finishedMs,2500);
 assert.equal(nextCheckpoint(finish),undefined);
 assert.strictEqual(advanceTrial(finish,points[0],10000,true),finish);
});

test('records retain the fastest completed time per course and validate saved data',()=>{
 const records=readTrialRecords({courtyard:4000,watch:-2,perimeter:Infinity,unknown:1});
 assert.deepEqual(records,{courtyard:4000});
 assert.strictEqual(updateTrialRecords(records,beginTrial('courtyard')),records);
 assert.strictEqual(updateTrialRecords(records,{...beginTrial('courtyard'),finishedMs:4500}),records);
 assert.deepEqual(updateTrialRecords(records,{...beginTrial('courtyard'),finishedMs:2800}),{courtyard:2800});
 assert.equal(trialMedal('courtyard',3200),'gold');
 assert.equal(trialMedal('courtyard',3201),'silver');
 assert.equal(trialMedal('courtyard',4701),'bronze');
});
