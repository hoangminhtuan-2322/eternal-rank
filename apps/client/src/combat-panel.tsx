import {useEffect,useRef,useState,type KeyboardEvent} from 'react';
import type {Locale} from '../../../packages/shared/src/config.ts';
import {weapons} from '../../../packages/content/src/weapons.ts';
import {weaponProfiles,trainingEnemies,type WeaponId,type EnemyId,type Action} from '../../../packages/game-core/src/combat.ts';
import {ATTACK_MS,type ActiveState,type ActiveEvent} from '../../../packages/game-core/src/active-combat.ts';
import {CombatArt} from './combat-art.tsx';
type Battle={id:string;state:ActiveState;rewardsEnabled:false};
type Failure={error:string;id?:string;state?:ActiveState;rewardsEnabled?:false};
const base=(import.meta.env.VITE_API_URL||'http://localhost:3001').replace(/\/$/,'')+'/api/active-training';
const labels={
vi:{title:'Đấu trường tập luyện',desc:'Chiến đấu chủ động · máy chủ quyết định kết quả · không phần thưởng',weapon:'Vũ khí tập luyện',enemy:'Đối thủ',start:'Bắt đầu tập luyện',abandon:'Rời trận',refresh:'Đồng bộ trận',hp:'Máu',mana:'Mana',enemyHp:'Máu đối thủ',distance:'Khoảng cách',reach:'Tầm đánh',cooldown:'Hồi kỹ năng',time:'Thời gian còn lại',attack:'Đánh thường',skill:'Kỹ năng',guard:'Phòng thủ',approach:'Tiến gần',retreat:'Lùi xa',active:'Đang chiến đấu',victory:'Chiến thắng',defeat:'Thất bại',draw:'Hết giờ',abandoned:'Đã rời trận',training_slime:'Slime tập luyện',training_wolf:'Sói tập luyện',training_sentinel:'Vệ binh cổ',physical:'Vật lý',magical:'Phép thuật',hybrid:'Hỗn hợp',events:'Diễn biến trận đấu',enemy_attack:'Đối thủ tấn công',enemy_approach:'Đối thủ tiếp cận',abandonEvent:'Rời trận',guide:'Phím 1–5 khi vùng chiến đấu được focus; hoặc chạm các nút. Quái tự hành động kể cả khi bạn đứng yên.',ready:'Sẵn sàng',waiting:'Đang đồng bộ',errors:{UNAUTHORIZED:'Hãy đăng nhập lại.',CHARACTER_REQUIRED:'Cần tạo nhân vật.',TRAINING_NOT_FOUND:'Trận không còn tồn tại. Hãy bắt đầu lại.',INVALID_INPUT:'Yêu cầu không hợp lệ.',STALE_ACTION:'Đã đồng bộ lại lượt đánh.',ACTION_WAIT:'Đòn đánh đang hồi.',COOLDOWN:'Kỹ năng đang hồi.',OUT_OF_RANGE:'Ngoài tầm đánh.',NO_MANA:'Không đủ Mana.',AT_BOUNDARY:'Đã đến giới hạn di chuyển.',FINISHED:'Trận đã kết thúc.',TRY_LATER:'Thao tác quá nhanh. Hãy thử lại.',NETWORK:'Mất kết nối. Đồng bộ lại trận.',DATABASE_UNAVAILABLE:'Máy chủ chưa sẵn sàng.',ORIGIN_DENIED:'Nguồn yêu cầu không hợp lệ.'}},
en:{title:'Training arena',desc:'Active combat · server-owned results · no rewards',weapon:'Training weapon',enemy:'Opponent',start:'Start training',abandon:'Leave battle',refresh:'Sync battle',hp:'HP',mana:'Mana',enemyHp:'Enemy HP',distance:'Distance',reach:'Reach',cooldown:'Skill cooldown',time:'Time remaining',attack:'Basic attack',skill:'Skill',guard:'Guard',approach:'Approach',retreat:'Retreat',active:'Fighting',victory:'Victory',defeat:'Defeat',draw:'Time expired',abandoned:'Abandoned',training_slime:'Training slime',training_wolf:'Training wolf',training_sentinel:'Ancient sentinel',physical:'Physical',magical:'Magical',hybrid:'Hybrid',events:'Battle events',enemy_attack:'Enemy attack',enemy_approach:'Enemy approaches',abandonEvent:'Leave battle',guide:'Keys 1–5 when the combat area has focus, or tap the buttons. The enemy acts even when you stand still.',ready:'Ready',waiting:'Syncing',errors:{UNAUTHORIZED:'Sign in again.',CHARACTER_REQUIRED:'Create a character first.',TRAINING_NOT_FOUND:'Encounter expired. Start again.',INVALID_INPUT:'Invalid request.',STALE_ACTION:'Battle synchronized.',ACTION_WAIT:'Attack is recovering.',COOLDOWN:'Skill is cooling down.',OUT_OF_RANGE:'Out of range.',NO_MANA:'Not enough mana.',AT_BOUNDARY:'Movement limit reached.',FINISHED:'Battle has ended.',TRY_LATER:'Too many actions. Try again.',NETWORK:'Connection lost. Sync battle.',DATABASE_UNAVAILABLE:'Server unavailable.',ORIGIN_DENIED:'Request origin denied.'}}
} as const;
type ErrorCode=keyof typeof labels.en.errors;
async function request(path:string,body?:object):Promise<{battle?:Battle;error?:ErrorCode}>{
 try{
  const response=await fetch(base+path,{credentials:'include',method:body===undefined?'GET':'POST',headers:body===undefined?{}:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
  const v=await response.json() as Failure;
  const battle=v.id&&v.state?{id:v.id,state:v.state,rewardsEnabled:false as const}:undefined;
  return response.ok?{battle}: {battle,error:Object.hasOwn(labels.en.errors,v.error)?v.error as ErrorCode:'NETWORK'};
 }catch{return {error:'NETWORK'};}
}
function Meter({label,value,max,kind}:{label:string;value:number;max:number;kind:string}){return <div className="battleMeter"><div><span>{label}</span><b>{value}/{max}</b></div><div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} className={'battleTrack '+kind}><i style={{width:100*Math.max(0,Math.min(1,value/max))+'%'}}/></div></div>;}
const actionList:Action[]=['attack','skill','guard','approach','retreat'];
const icons=['⚔','✦','⬡','➜','↶'];
export function CombatPanel({locale,characterName}:{locale:Locale;characterName:string}){
 const t=labels[locale], [weapon,setWeapon]=useState<WeaponId>('sword'),[enemy,setEnemy]=useState<EnemyId>('training_slime');
 const [battle,setBattle]=useState<Battle|null>(null),[error,setError]=useState<ErrorCode|null>(null),[busy,setBusy]=useState(false),[elapsed,setElapsed]=useState(0);
 const pending=useRef<{path:string;body?:object}|null>(null);
 const lock=useRef(false),alive=useRef(false),lastSync=useRef(0),battleRef=useRef<Battle|null>(null);
 const [reduced,setReduced]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches);
 useEffect(()=>{const read=()=>{try{const v=JSON.parse(localStorage.getItem('er.graphics.v1')||'null');setReduced(typeof v?.reduced==='boolean'?v.reduced:window.matchMedia('(prefers-reduced-motion: reduce)').matches);}catch{}};read();const id=window.setInterval(read,1000);return()=>clearInterval(id);},[]);
 async function run(path:string,body?:object,quiet=false){
  if(!alive.current)return;
  if(lock.current){if(!quiet&&!pending.current)pending.current={path,body};return;}
  lock.current=true;if(!quiet)setBusy(true);
  try{const r=await request(path,body);if(!alive.current)return;
   if(r.battle){battleRef.current=r.battle;setBattle(r.battle);lastSync.current=performance.now();setElapsed(0);}
   if(r.error==='TRAINING_NOT_FOUND'||r.error==='UNAUTHORIZED'){battleRef.current=null;setBattle(null);}
   if(!quiet||r.error&&r.error!=='TRAINING_NOT_FOUND')setError(r.error??null);
  }finally{lock.current=false;if(alive.current){const next=pending.current;pending.current=null;if(next)void run(next.path,next.body);else setBusy(false);}}
 }
 useEffect(()=>{alive.current=true;void run('',undefined,true);
  const timer=window.setInterval(()=>{if(!document.hidden&&battleRef.current?.state.outcome==='active')void run('',undefined,true);},1000);
  const clock=window.setInterval(()=>{if(battleRef.current?.state.outcome==='active')setElapsed(Math.max(0,performance.now()-lastSync.current));},100);
  return()=>{alive.current=false;pending.current=null;clearInterval(timer);clearInterval(clock);};
 },[]);
 const s=battle?.state,active=s?.outcome==='active',w=weaponProfiles[s?.weapon??weapon],now=(s?.now??0)+(active?elapsed:0);
 const ready=!!active&&!!s&&now>=s.nextActionAt;
 function allowed(a:Action){if(!ready||!s||busy)return false;if((a==='attack'||a==='skill')&&s.distance>w.reach)return false;if(a==='skill'&&(s.mana<w.manaCost||now<s.skillReadyAt))return false;if(a==='approach'&&s.distance===1||a==='retreat'&&s.distance===8)return false;return true;}
 function act(a:Action){if(battle&&allowed(a))void run('/action',{id:battle.id,seq:battle.state.seq+1,action:a});}
 function key(e:KeyboardEvent<HTMLElement>){if(e.target!==e.currentTarget||e.repeat)return;const a=actionList[Number(e.key)-1];if(a){e.preventDefault();act(a);}}
 function eventName(e:ActiveEvent){return e.kind==='abandon'?t.abandonEvent:t[e.kind];}
 const effect=s?.events.filter(e=>['attack','skill','enemy_attack','guard','approach','retreat'].includes(e.kind)).at(-1);
 const playerEffect=s?.events.filter(e=>e.kind==='attack'||e.kind==='skill').at(-1);
 const cooldown=s?Math.max(0,(s.skillReadyAt-now)/1000):0;
 return <section className="combatPanel" aria-label={t.title}><header><div><span className="eyebrow">02 / TRAINING ARENA</span><h2>{t.title}</h2><p>{t.desc}</p></div><span className="worldTag">SERVER · PvE</span></header>
 <div className="combatSetup"><label>{t.weapon}<select aria-label={t.weapon} disabled={!!active||busy} value={s&&active?s.weapon:weapon} onChange={e=>setWeapon(e.target.value as WeaponId)}>{weapons.map(v=><option key={v.id} value={v.id}>{v[locale]}</option>)}</select></label><label>{t.enemy}<select aria-label={t.enemy} disabled={!!active||busy} value={s&&active?s.enemy:enemy} onChange={e=>setEnemy(e.target.value as EnemyId)}>{Object.keys(trainingEnemies).map(id=><option key={id} value={id}>{t[id as EnemyId]}</option>)}</select></label><button disabled={!!active||busy} onClick={()=>void run('/start',{weapon,enemy})}>{t.start}</button></div>
 <p className="combatHint">{t[w.damage]} · {t.reach}: {w.reach} · {ATTACK_MS[s?.weapon??weapon]/1000}s · MP {w.manaCost}</p>
 {s&&battle&&<div className="battleField" data-testid="battle-field" tabIndex={0} onKeyDown={key} aria-label={t.guide}>
 <div className="battleVitals"><div><strong>{characterName}</strong><Meter label={t.hp} value={s.hp} max={s.maxHp} kind="hp"/><Meter label={t.mana} value={s.mana} max={s.maxMana} kind="mana"/></div><div><strong>{t[s.enemy]}</strong><Meter label={t.enemyHp} value={s.enemyHp} max={s.enemyMaxHp} kind="enemy"/></div></div>
 <CombatArt key={battle.id} state={s} event={effect} playerEffect={playerEffect} reduced={reduced}/>
 <div className="battleStats"><span data-testid="battle-outcome">{t[s.outcome]}</span><span>{t.distance}: {s.distance}</span><span>{t.time}: {Math.ceil(Math.max(0,s.deadline-now)/1000)}s</span><span>{t.cooldown}: {cooldown?cooldown.toFixed(1)+'s':t.ready}</span></div>
 <div className="battleActions">{actionList.map((a,i)=><button key={a} disabled={!allowed(a)} onClick={()=>act(a)} aria-label={t[a]}><span>{icons[i]}</span><small>{i+1} · {t[a]}</small></button>)}</div>
 <div className="battleFooter"><p>{t.guide}</p><button disabled={busy||!active} onClick={()=>void run('/abandon',{id:battle.id})}>{t.abandon}</button></div>
 <div className="battleLog"><strong>{t.events}</strong>{s.events.slice(-5).reverse().map(e=><div key={e.id}>{eventName(e)}{e.amount!==undefined?' −'+e.amount:''}</div>)}</div>
 </div>}
 <div className="battleFooter"><button disabled={busy} onClick={()=>void run('')}>{t.refresh}</button>{busy&&<span>{t.waiting}</span>}{error&&<p className="accountError" role="alert">{t.errors[error]}</p>}</div>
 </section>;
}
