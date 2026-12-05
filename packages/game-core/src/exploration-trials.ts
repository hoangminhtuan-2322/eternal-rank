import {WORLD,type Point} from './exploration.ts';

export const TRIAL_IDS=['courtyard','watch','perimeter'] as const;
export type TrialId=typeof TRIAL_IDS[number];
export type TrialMedal='gold'|'silver'|'bronze';
type Route={checkpoints:readonly Point[];goldMs:number;silverMs:number};

export const TRIALS:Record<TrialId,Route>={
 courtyard:{checkpoints:[{x:920,y:650},{x:920,y:770},{x:800,y:770},WORLD.spawn],goldMs:3200,silverMs:4700},
 watch:{checkpoints:[{x:650,y:650},{x:650,y:460},{x:945,y:460},{x:945,y:650},WORLD.spawn],goldMs:4700,silverMs:6300},
 perimeter:{checkpoints:[{x:1110,y:650},{x:1130,y:495},{x:1280,y:520},{x:1340,y:720},{x:1050,y:735},WORLD.spawn],goldMs:6400,silverMs:8600},
};

export const CHECKPOINT_RADIUS=24;

export type Trial={id:TrialId;reached:number;startedAt:number|null;finishedMs:number|null};
export type TrialRecords=Partial<Record<TrialId,number>>;

export function beginTrial(id:TrialId):Trial{
 return {id,reached:0,startedAt:null,finishedMs:null};
}

export function nextCheckpoint(trial:Trial){
 return TRIALS[trial.id].checkpoints[trial.reached];
}

export function advanceTrial(trial:Trial,position:Point,now:number,moving:boolean):Trial{
 const target=nextCheckpoint(trial);
 if(!target||(trial.startedAt===null&&!moving))return trial;
 const startedAt=trial.startedAt??now;
 const reached=trial.reached+Number(Math.hypot(position.x-target.x,position.y-target.y)<=CHECKPOINT_RADIUS);
 if(startedAt===trial.startedAt&&reached===trial.reached)return trial;
 const finishedMs=reached===TRIALS[trial.id].checkpoints.length?Math.max(1,Math.round(now-startedAt)):null;
 return {...trial,startedAt,reached,finishedMs};
}

export function trialMedal(id:TrialId,ms:number):TrialMedal{
 const {goldMs,silverMs}=TRIALS[id];
 return ms<=goldMs?'gold':ms<=silverMs?'silver':'bronze';
}

export function readTrialRecords(value:unknown):TrialRecords{
 const records:TrialRecords={};
 if(typeof value!=='object'||value===null)return records;
 const stored=value as Record<string,unknown>;
 for(const id of TRIAL_IDS){
  const time=stored[id];
  if(typeof time==='number'&&Number.isSafeInteger(time)&&time>0)records[id]=time;
 }
 return records;
}

export function updateTrialRecords(records:TrialRecords,trial:Trial):TrialRecords{
 const time=trial.finishedMs;
 if(time===null||time>=(records[trial.id]??Infinity))return records;
 return {...records,[trial.id]:time};
}
