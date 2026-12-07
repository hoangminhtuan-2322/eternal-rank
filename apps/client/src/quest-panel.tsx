import {useEffect,useRef,useState} from 'react';
import type {Quest,QuestGroup,Metric} from '../../../packages/content/src/quests.ts';
import type {Locale} from '../../../packages/shared/src/config.ts';
import {questView,type QuestFilter} from './gameplay-guide.ts';
type Entry=Quest&{period:number;amount:number;status:'claimed'|'locked'|'ready'|'progress'};
type Board={current:Entry[];backlog:Entry[];day:number;week:number};
const base=(import.meta.env.VITE_API_URL||'http://localhost:3001').replace(/\/$/,'')+'/api/progression/quests';
const groups=['main','side','daily','weekly'] as const;
const labels={vi:{title:'Nhật ký nhiệm vụ',open:'Mở nhiệm vụ',close:'Đóng nhiệm vụ',sync:'Đồng bộ nhiệm vụ',claim:'Nhận thưởng',backlog:'Thưởng kỳ trước',main:'Chính tuyến',side:'Phụ',daily:'Hàng ngày',weekly:'Hàng tuần',ready:'Hoàn thành',claimed:'Đã nhận',locked:'Chưa mở',progress:'Đang làm',hint:'Tiến độ do máy chủ ghi nhận. Kỳ ngày/tuần theo UTC (tuần bắt đầu thứ Hai); không mất thưởng đã hoàn thành khi nghỉ game.',error:'Không thực hiện được. Hãy đồng bộ rồi thử lại.',metrics:{hunt:'Thắng săn quái',boss:'Thắng phó bản',tower:'Tầng đã vượt',idle:'Phút Idle đã nhận',gear:'Trang bị rơi đã nhận',ore:'Quặng rơi đã nhận'}},en:{title:'Quest journal',open:'Open quests',close:'Close quests',sync:'Sync quests',claim:'Claim reward',backlog:'Earlier earned rewards',main:'Main story',side:'Side',daily:'Daily',weekly:'Weekly',ready:'Complete',claimed:'Claimed',locked:'Locked',progress:'In progress',hint:'Server tracks progress. Daily/weekly periods use UTC (Monday start); earned rewards never expire when you take a break.',error:'Action failed. Sync and try again.',metrics:{hunt:'Monster hunt wins',boss:'Dungeon wins',tower:'Floors cleared',idle:'Claimed idle minutes',gear:'Looted gear credited',ore:'Looted ore credited'}}} as const;
function Journal({locale,refresh,onChange}:{locale:Locale;refresh:number;onChange:()=>void}){
 const t=labels[locale],[board,setBoard]=useState<Board|null>(null),[group,setGroup]=useState<QuestGroup|'backlog'>('main'),[busy,setBusy]=useState(false),[error,setError]=useState(false),[receipt,setReceipt]=useState<{exp:number;gold:number}|null>(null);
 const [filter,setFilter]=useState<QuestFilter>('all');
 const alive=useRef(false),lock=useRef(false),queued=useRef(false);
 async function run(entry?:Entry){
  if(lock.current){queued.current=true;return;}lock.current=true;setBusy(true);setError(false);
  try{
   if(entry){const r=await fetch(base+'/claim',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({questId:entry.id,period:entry.period}),signal:AbortSignal.timeout(12000)});const v=await r.json();if(!r.ok)throw Error(v.error);if(alive.current){setReceipt(v.reward);onChange();}}
   const r=await fetch(base,{credentials:'include',signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('HTTP');const v=await r.json();if(alive.current)setBoard(v);
  }catch{if(alive.current)setError(true);}finally{lock.current=false;if(alive.current){setBusy(false);if(queued.current){queued.current=false;void run();}}}
 }
 useEffect(()=>{alive.current=true;void run();return()=>{alive.current=false;};},[refresh]);
 const groupRows=group==='backlog'?board?.backlog??[]:board?.current.filter(q=>q.group===group)??[];
 const {rows,ready}=questView(groupRows,filter);
 const vi=locale==='vi';
 return <><p className="combatHint">{t.hint}</p><div className="economyButtons">{[...groups,'backlog' as const].map(g=><button key={g} aria-pressed={group===g} onClick={()=>{setGroup(g);setFilter('all');}}>{t[g]}{g==='backlog'&&board?' ('+board.backlog.length+')':''}</button>)}</div><button disabled={busy} onClick={()=>void run()}>{t.sync}</button>
 <div className="u5QuestFilters"><label>{vi?'Trạng thái nhiệm vụ':'Quest status'} <select aria-label={vi?'Lọc nhiệm vụ':'Filter quests'} value={filter} onChange={e=>setFilter(e.target.value as QuestFilter)}><option value="all">{vi?'Tất cả':'All'}</option>{(['ready','progress','locked','claimed'] as const).map(status=><option key={status} value={status}>{t[status]}</option>)}</select></label><span>{vi?'Có thể nhận trong nhóm':'Claimable in group'}: {board?ready:'—'}</span></div>
 {board&&rows.length===0&&<p className="combatHint">{vi?'Không có nhiệm vụ khớp bộ lọc.':'No quests match this filter.'}</p>}
 {receipt&&<p className="rewardNotice" role="status" data-testid="quest-receipt">+{receipt.exp} EXP · +{receipt.gold} Gold</p>}
 <div className="economyRows">{rows.map(q=><div className="economyRow" key={q.id+':'+q.period} data-testid={'quest-'+q.id}><div><strong>{q[locale]}</strong><small>{t.metrics[q.metric as Metric]} · {Math.min(q.amount,q.target)}/{q.target} · {t[q.status]}</small>{q.period>=0&&<small>{new Date(q.period).toISOString().slice(0,10)} UTC</small>}<div className="battleTrack mana" role="progressbar" aria-label={q[locale]} aria-valuemin={0} aria-valuemax={q.target} aria-valuenow={Math.min(q.amount,q.target)}><i style={{width:Math.min(100,q.amount/q.target*100)+'%'}}/></div><small>+{q.exp} EXP · +{q.gold} Gold</small></div><button disabled={busy||q.status!=='ready'} onClick={()=>void run(q)}>{q.status==='claimed'?t.claimed:t.claim}</button></div>)}</div>
 {error&&<p className="accountError" role="alert">{t.error}</p>}</>;
}
export function QuestPanel({locale,refresh,onChange,initialOpen=false}:{locale:Locale;refresh:number;onChange:()=>void;initialOpen?:boolean}){const t=labels[locale],[open,setOpen]=useState(initialOpen);return <section className="combatPanel" aria-label={t.title}><header><div><span className="eyebrow">08 / ETERNAL QUESTS</span><h2>{t.title}</h2></div><button aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?t.close:t.open}</button></header>{open&&<Journal locale={locale} refresh={refresh} onChange={onChange}/>}</section>;}
