import {useRef,useState} from 'react';
import {WORLD,type Point} from '../../../packages/game-core/src/exploration.ts';
import {
 TRIAL_IDS,TRIALS,advanceTrial,beginTrial,nextCheckpoint,readTrialRecords,trialMedal,updateTrialRecords,
 type Trial,type TrialId,type TrialRecords,
} from '../../../packages/game-core/src/exploration-trials.ts';
import type {Locale} from '../../../packages/shared/src/config.ts';

const storageKey='external-rank-sanctuary-trials-v1';

function loadRecords():TrialRecords{
 try{return readTrialRecords(JSON.parse(localStorage.getItem(storageKey)??'null'));}
 catch{return {};}
}

export function useExplorationTrial(){
 const [selected,select]=useState<TrialId>('courtyard');
 const [trial,setTrial]=useState<Trial|null>(null);
 const [elapsed,setElapsed]=useState(0);
 const [records,setRecords]=useState(loadRecords);
 const active=useRef<Trial|null>(null);
 const currentRecords=useRef(records);
 function start(){
  active.current=beginTrial(selected);
  setTrial(active.current);
  setElapsed(0);
 }
 function cancel(){
  active.current=null;
  setTrial(null);
  setElapsed(0);
 }
 function checkpoint(point:Point,moving:boolean){
  const current=active.current;
  if(!current||current.finishedMs!==null)return undefined;
  const result=advanceTrial(current,point,performance.now(),moving);
  if(result!==current){
   active.current=result;
   setTrial(result);
   if(result.finishedMs!==null){
    const previous=loadRecords();
    for(const id of TRIAL_IDS){
     const local=currentRecords.current[id];
     if(local!==undefined&&local<(previous[id]??Infinity))previous[id]=local;
    }
    const updated=updateTrialRecords(previous,result);
    currentRecords.current=updated;
    setRecords(updated);
    try{localStorage.setItem(storageKey,JSON.stringify(updated));}catch{/* Record remains in memory. */}
    setElapsed(result.finishedMs);
   }
  }
  return nextCheckpoint(result);
 }
 function tick(){
  const current=active.current;
  if(current?.startedAt!=null&&current.finishedMs===null)setElapsed(performance.now()-current.startedAt);
 }
 return {selected,select,trial,records,elapsed,start,cancel,checkpoint,tick};
}
type TrialControls=ReturnType<typeof useExplorationTrial>;

const strings={
 vi:{
  title:'Thử thách đường chạy',route:'Chọn đường chạy',start:'Bắt đầu',retry:'Chạy lại',cancel:'Hủy lượt',
  instructions:'Chạm lần lượt các ấn sáng rồi trở về điểm xuất phát. Thời gian tính từ bước đầu tiên.',
  armed:'Di chuyển để bắt đầu tính giờ.',running:'Ấn đã chạm',done:'Hoàn thành',
  best:'Kỷ lục trên thiết bị',none:'Chưa có',gold:'Vàng',silver:'Bạc',bronze:'Đồng',
  courtyard:'Sân thánh địa · Dễ',watch:'Vòng vọng gác · Vừa',perimeter:'Đường biên rừng · Khó',
 },
 en:{
  title:'Sanctuary time trials',route:'Select a course',start:'Start trial',retry:'Run again',cancel:'Cancel run',
  instructions:'Touch the glowing runes in order, then return to spawn. The timer starts on your first step.',
  armed:'Move to start the timer.',running:'Runes reached',done:'Complete',
  best:'Device record',none:'None yet',gold:'Gold',silver:'Silver',bronze:'Bronze',
  courtyard:'Courtyard · Easy',watch:'Watch circuit · Medium',perimeter:'Forest perimeter · Hard',
 },
} as const;

function timeLabel(ms:number){
 const tenths=Math.floor(ms/100);
 return Math.floor(tenths/600)+':'+String(Math.floor(tenths/10)%60).padStart(2,'0')+'.'+(tenths%10);
}

export function ExplorationTrialPanel({controls,locale,ready,onStart}:{controls:TrialControls;locale:Locale;ready:boolean;onStart:()=>void}){
 const {trial,elapsed,selected,records,select,cancel}=controls;
 const t=strings[locale],route=TRIALS[selected],best=records[selected];
 const running=trial!==null&&trial.finishedMs===null;
 const medal=trial?.finishedMs!=null?t[trialMedal(trial.id,trial.finishedMs)]:null;
 return <section className="trialPanel" aria-label={t.title}>
  <div className="trialTop">
   <div><h3>{t.title}</h3><p>{t.instructions}</p></div>
   <span className="trialClock">{timeLabel(elapsed)}</span>
  </div>
  <div className="trialActions">
   <label className="worldField">{t.route}<select value={selected} disabled={running}
    onChange={e=>{cancel();select(e.target.value as TrialId);}}>
    {TRIAL_IDS.map(id=><option key={id} value={id}>{t[id]}</option>)}
   </select></label>
   {running?<button type="button" onClick={cancel}>{t.cancel}</button>:
    <button type="button" disabled={!ready} onClick={onStart}>{trial?t.retry:t.start}</button>}
  </div>
  <div className="trialResults">
   <span>{t.best} <b>{best===undefined?t.none:timeLabel(best)+' · '+t[trialMedal(selected,best)]}</b></span>
   <span>{t.gold} ≤ {timeLabel(route.goldMs)} · {t.silver} ≤ {timeLabel(route.silverMs)}</span>
  </div>
  {trial&&<div className="trialProgress" role="status" data-trial-step={trial.reached}>
   <span>{medal?t.done+' · '+medal:trial.startedAt===null?t.armed:t.running}</span>
   <b>{trial.reached} / {route.checkpoints.length}</b>
  </div>}
 </section>;
}

export function TrialMapRoute({trial}:{trial:Trial|null}){
 if(!trial)return null;
 const points=TRIALS[trial.id].checkpoints;
 return <g aria-hidden="true">
  <polyline points={[WORLD.spawn,...points].map(p=>p.x+','+p.y).join(' ')}
   fill="none" stroke="#221d19" strokeWidth="16" strokeLinejoin="round"/>
  <polyline points={[WORLD.spawn,...points].map(p=>p.x+','+p.y).join(' ')}
   fill="none" stroke="#ffd587" strokeWidth="7" strokeDasharray="14 12" strokeLinejoin="round"/>
  {points.map((point,index)=><circle key={index} cx={point.x} cy={point.y} r={index===trial.reached?28:17}
   fill={index===trial.reached?'#fff0ad':index<trial.reached?'#8ad7ae':'#293d43'} stroke="#f9d68c" strokeWidth="6"/>)}
 </g>;
}
