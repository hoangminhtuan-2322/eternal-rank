import {useEffect,useRef,useState,type KeyboardEvent} from 'react';
import {weapons} from '../../../packages/content/src/weapons.ts';
import {trainingEnemies,weaponProfiles,type WeaponId,type EnemyId} from '../../../packages/game-core/src/combat.ts';
import {ARENA,spatialWeapons,type SpatialState,type SpatialCommand} from '../../../packages/game-core/src/spatial-combat.ts';
import type {Locale} from '../../../packages/shared/src/config.ts';
import type {Point} from '../../../packages/game-core/src/exploration.ts';
type Battle={id:string;state:SpatialState;rewardsEnabled:false};
type Intent={path:string;body?:object;command?:SpatialCommand};
const base=(import.meta.env.VITE_API_URL||'http://localhost:3001').replace(/\/$/,'')+'/api/spatial-training';
const labels={
 vi:{title:'Đấu trường bản đồ Phaser',open:'Mở chiến đấu bản đồ',close:'Đóng đấu trường',desc:'Di chuyển trên bản đồ, né đạn, tấn công và phòng thủ. Trận thử nghiệm không cấp phần thưởng.',weapon:'Vũ khí bản đồ',enemy:'Quái bản đồ',start:'Vào bản đồ chiến đấu',leave:'Thoát trận bản đồ',sync:'Đồng bộ bản đồ',field:'Sân chiến đấu Phaser',guide:'Nhấn/chạm vào bản đồ để di chuyển. WASD hoặc mũi tên đi từng đoạn; phím 1 đánh, 2 kỹ năng, 3 phòng thủ. Tấn công nhắm vào vị trí quái đã đồng bộ.',attack:'Tấn công bản đồ',skill:'Kỹ năng bản đồ',guard:'Phòng thủ bản đồ',up:'Đi lên',down:'Đi xuống',left:'Đi trái',right:'Đi phải',hp:'HP người chơi',mana:'Mana bản đồ',foe:'HP quái',active:'Đang đấu',victory:'Chiến thắng',defeat:'Thất bại',draw:'Hết giờ',abandoned:'Đã rời trận',training_slime:'Slime',training_wolf:'Sói',training_sentinel:'Vệ binh cổ',loading:'Đang tải bản đồ',unavailable:'Không tải được đồ họa. Hãy đóng và mở lại.',ready:'Sẵn sàng',time:'Còn lại',cooldown:'Hồi kỹ năng',range:'Tầm đánh',error:'Không thể thực hiện',errors:{ACTION_WAIT:'Đang hồi đòn.',COOLDOWN:'Đang hồi kỹ năng.',NO_MANA:'Không đủ Mana.',STALE_ACTION:'Lệnh cũ, đã đồng bộ.',TRY_LATER:'Thao tác quá nhanh.',FINISHED:'Trận đã kết thúc.',TRAINING_NOT_FOUND:'Trận đã hết hạn.',UNAUTHORIZED:'Hãy đăng nhập lại.',CHARACTER_REQUIRED:'Cần có nhân vật.',NETWORK:'Mất kết nối. Hãy đồng bộ lại.',INVALID_INPUT:'Lệnh không hợp lệ.'}},
 en:{title:'Phaser map arena',open:'Open map combat',close:'Close arena',desc:'Move, dodge projectiles, attack and guard on the map. Practice grants no rewards.',weapon:'Map weapon',enemy:'Map opponent',start:'Enter combat map',leave:'Leave map battle',sync:'Sync map',field:'Phaser combat field',guide:'Click/tap the map to move. WASD or arrows move in steps; 1 attack, 2 skill, 3 guard. Attacks aim at the last synchronized enemy position.',attack:'Map attack',skill:'Map skill',guard:'Map guard',up:'Move up',down:'Move down',left:'Move left',right:'Move right',hp:'Player HP',mana:'Map mana',foe:'Enemy HP on map',active:'Fighting',victory:'Victory',defeat:'Defeat',draw:'Time expired',abandoned:'Abandoned',training_slime:'Slime',training_wolf:'Wolf',training_sentinel:'Ancient sentinel',loading:'Loading map',unavailable:'Graphics unavailable. Close and reopen.',ready:'Ready',time:'Remaining',cooldown:'Skill cooldown',range:'Reach',error:'Action failed',errors:{ACTION_WAIT:'Attack recovering.',COOLDOWN:'Skill cooling down.',NO_MANA:'Not enough mana.',STALE_ACTION:'Old command; synchronized.',TRY_LATER:'Too many actions.',FINISHED:'Battle ended.',TRAINING_NOT_FOUND:'Battle expired.',UNAUTHORIZED:'Sign in again.',CHARACTER_REQUIRED:'Create a character.',NETWORK:'Connection lost. Sync again.',INVALID_INPUT:'Invalid command.'}}
} as const;
type T=typeof labels[Locale];
function Meter({name,value,max,kind}:{name:string;value:number;max:number;kind:string}){return <div className="battleMeter"><div><span>{name}</span><b>{value}/{max}</b></div><div className={'battleTrack '+kind} role="progressbar" aria-label={name} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}><i style={{width:(value/max*100)+'%'}}/></div></div>;}
function MapCanvas({battle,move,t}:{battle:Battle;move:(p:Point)=>void;t:T}){
 const host=useRef<HTMLDivElement>(null),latest=useRef(battle.state),moveRef=useRef(move);
 latest.current=battle.state;moveRef.current=move;
 const [status,setStatus]=useState('loading');
 useEffect(()=>{const parent=host.current;if(!parent)return;let dead=false;let game:{destroy(removeCanvas:boolean):void}|undefined;const mount=document.createElement('div');mount.className='worldMount';parent.appendChild(mount);
 let reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;try{const saved=JSON.parse(localStorage.getItem('er.graphics.v1')||'null');if(typeof saved?.reduced==='boolean')reduced=saved.reduced;}catch{}
 const timer=window.setTimeout(()=>{if(!dead)setStatus('unavailable');},12000);
 import('./spatial-scene.ts').then(({mountSpatial})=>{if(dead)return;game=mountSpatial(mount,{read:()=>latest.current,move:p=>moveRef.current(p),ready:()=>{if(!dead){clearTimeout(timer);setStatus('ready');}},reduced});}).catch(()=>{if(!dead){clearTimeout(timer);setStatus('unavailable');}});
 return()=>{dead=true;clearTimeout(timer);game?.destroy(true);mount.remove();};},[battle.id]);
 const s=battle.state;
 return <div className="spatialCanvas" ref={host} data-testid="spatial-canvas" data-ready={status} data-x={s.player.x} data-y={s.player.y} data-enemy-x={s.foe.x} data-enemy-y={s.foe.y} data-shots={s.shots.length} data-seq={s.seq} data-event={s.events.at(-1)?.kind||'none'}>{status!=='ready'&&<div className="worldOverlay">{status==='loading'?t.loading:t.unavailable}</div>}</div>;
}
function Arena({locale}:{locale:Locale}){
 const t=labels[locale], [weapon,setWeapon]=useState<WeaponId>('staff'),[enemy,setEnemy]=useState<EnemyId>('training_slime'),[battle,setBattle]=useState<Battle|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[elapsed,setElapsed]=useState(0);
 const current=useRef<Battle|null>(null),alive=useRef(false),lock=useRef(false),pending=useRef<Intent|null>(null),lastSync=useRef(0);
 async function run(intent:Intent,quiet=false){
  if(!alive.current)return;if(lock.current){if(!quiet&&!pending.current)pending.current=intent;return;}lock.current=true;if(!quiet)setBusy(true);
  try{
   let body=intent.body;
   if(intent.command){const s=current.current;if(!s||s.state.outcome!=='active')return;body={id:s.id,seq:s.state.seq+1,command:intent.command};}
   const response=await fetch(base+intent.path,{credentials:'include',method:body===undefined?'GET':'POST',headers:body===undefined?{}:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
   const v=await response.json();if(!alive.current)return;
   if(v.id&&v.state){const b:Battle={id:v.id,state:v.state,rewardsEnabled:false};current.current=b;setBattle(b);lastSync.current=performance.now();setElapsed(0);}
   if(v.error==='TRAINING_NOT_FOUND'||v.error==='UNAUTHORIZED'){current.current=null;setBattle(null);}
   if(!quiet||!response.ok&&v.error!=='TRAINING_NOT_FOUND')setError(response.ok?'':String(v.error||'NETWORK'));
  }catch{if(alive.current)setError('NETWORK');}
  finally{lock.current=false;if(alive.current){const next=pending.current;pending.current=null;if(next)void run(next);else setBusy(false);}}
 }
 useEffect(()=>{alive.current=true;void run({path:''},true);const poll=window.setInterval(()=>{if(!document.hidden&&current.current?.state.outcome==='active')void run({path:''},true);},500);const timer=window.setInterval(()=>{if(current.current?.state.outcome==='active')setElapsed(performance.now()-lastSync.current);},100);return()=>{alive.current=false;pending.current=null;clearInterval(poll);clearInterval(timer);};},[]);
 const s=battle?.state,active=s?.outcome==='active',now=(s?.now??0)+(active?elapsed:0),w=weaponProfiles[s?.weapon??weapon];
 function send(command:SpatialCommand){if(!active||busy)return;void run({path:'/action',command});}
 function move(p:Point){send({kind:'move',x:Math.round(Math.min(ARENA.width,Math.max(0,p.x))),y:Math.round(Math.min(ARENA.height,Math.max(0,p.y)))});}
 function step(dx:number,dy:number){if(!s)return;move({x:s.player.x+dx*115,y:s.player.y+dy*115});}
 const attackReady=!!s&&!!active&&now>=s.nextActionAt&&!busy;
 const skillReady=attackReady&&!!s&&now>=s.skillReadyAt&&s.mana>=w.manaCost;
 function attack(kind:'attack'|'skill'){if(!s||(kind==='skill'?!skillReady:!attackReady))return;send({kind,x:s.foe.x,y:s.foe.y});}
 function key(e:KeyboardEvent<HTMLDivElement>){if(e.target!==e.currentTarget||e.repeat)return;const k=e.key.toLowerCase();const map:Record<string,[number,number]>={w:[0,-1],arrowup:[0,-1],s:[0,1],arrowdown:[0,1],a:[-1,0],arrowleft:[-1,0],d:[1,0],arrowright:[1,0]};if(map[k]){e.preventDefault();step(...map[k]);}else if(k==='1'||k==='2'||k==='3'){e.preventDefault();if(k==='3'&&attackReady)send({kind:'guard'});else if(k==='1'||k==='2')attack(k==='1'?'attack':'skill');}}
 return <><p>{t.desc}</p><div className="combatSetup"><label>{t.weapon}<select aria-label={t.weapon} disabled={!!active||busy} value={active&&s?s.weapon:weapon} onChange={e=>setWeapon(e.target.value as WeaponId)}>{weapons.map(w=><option key={w.id} value={w.id}>{w[locale]}</option>)}</select></label><label>{t.enemy}<select aria-label={t.enemy} disabled={!!active||busy} value={active&&s?s.enemy:enemy} onChange={e=>setEnemy(e.target.value as EnemyId)}>{Object.keys(trainingEnemies).map(k=><option key={k} value={k}>{t[k as EnemyId]}</option>)}</select></label><button disabled={!!active||busy} onClick={()=>void run({path:'/start',body:{weapon,enemy}})}>{t.start}</button></div>
 {s&&battle&&<div className="battleField" role="region" aria-label={t.field} tabIndex={0} onKeyDown={key} onPointerDown={e=>{if((e.target as HTMLElement).tagName==='CANVAS')e.currentTarget.focus({preventScroll:true});}}>
 <div className="battleVitals"><div><Meter name={t.hp} value={s.hp} max={s.maxHp} kind="hp"/><Meter name={t.mana} value={s.mana} max={s.maxMana} kind="mana"/></div><div><Meter name={t.foe} value={s.enemyHp} max={s.enemyMaxHp} kind="enemy"/><p className="combatHint">{t[s.enemy]} · {t.range} {spatialWeapons[s.weapon].range}</p></div></div>
 <MapCanvas key={battle.id} battle={battle} move={move} t={t}/>
 <div className="battleStats"><span data-testid="spatial-outcome">{t[s.outcome]}</span><span>{t.time}: {Math.ceil(Math.max(0,s.deadline-now)/1000)}s</span><span>{t.cooldown}: {now>=s.skillReadyAt?t.ready:((s.skillReadyAt-now)/1000).toFixed(1)+'s'}</span></div>
 <div className="spatialControls"><div className="dpad">{([{k:'up',d:[0,-1],a:'↑'},{k:'left',d:[-1,0],a:'←'},{k:'down',d:[0,1],a:'↓'},{k:'right',d:[1,0],a:'→'}] as const).map(v=><button key={v.k} className={'direction '+v.k} aria-label={t[v.k]} disabled={!active||busy} onClick={()=>step(v.d[0],v.d[1])}>{v.a}</button>)}</div><div className="spatialAttacks"><button disabled={!attackReady} onClick={()=>attack('attack')}>1 · {t.attack}</button><button disabled={!skillReady} onClick={()=>attack('skill')}>2 · {t.skill}</button><button disabled={!attackReady} onClick={()=>send({kind:'guard'})}>3 · {t.guard}</button></div></div>
 <p className="combatHint">{t.guide}</p><button disabled={!active||busy} onClick={()=>void run({path:'/abandon',body:{id:battle.id}})}>{t.leave}</button>
 </div>}
 <div className="battleFooter"><button disabled={busy} onClick={()=>void run({path:''})}>{t.sync}</button>{error&&<p role="alert" className="accountError">{Object.hasOwn(t.errors,error)?t.errors[error as keyof typeof t.errors]:t.error}</p>}</div></>;
}
export function SpatialPanel({locale}:{locale:Locale}){const t=labels[locale],[open,setOpen]=useState(false);return <section className="combatPanel" aria-label={t.title}><header><div><span className="eyebrow">03 / SPATIAL TRAINING</span><h2>{t.title}</h2></div><button aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?t.close:t.open}</button></header>{open&&<Arena locale={locale}/>}</section>;}
