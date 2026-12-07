import {loadGraphicsSettings} from './graphics-settings.ts';
import {useEffect,useRef,useState,type KeyboardEvent} from 'react';
import {bosses,bossById,dangerContains,type BossId} from '../../../packages/content/src/bosses.ts';
import {itemById,rarities} from '../../../packages/content/src/items.ts';
import {towerFloor,TOWER_CAP} from '../../../packages/game-core/src/quest-tower.ts';
import {weapons} from '../../../packages/content/src/weapons.ts';
import {trainingEnemies,weaponProfiles,type WeaponId,type EnemyId} from '../../../packages/game-core/src/combat.ts';
import {ARENA,DODGE,spatialWeapons,pillars,segmentCircle,type SpatialState,type SpatialCommand} from '../../../packages/game-core/src/spatial-combat.ts';
import type {Locale} from '../../../packages/shared/src/config.ts';
import type {Point} from '../../../packages/game-core/src/exploration.ts';
import {tacticalGuide,recentCombat,type Tactic} from './gameplay-guide.ts';
import {BattleSyncGate,freshBattleSnapshot} from './sync-guard.ts';
type Battle={id:string;state:SpatialState;rewardsEnabled:boolean;reward?:{exp:number;gold:number;floor?:number;boss?:BossId;loot?:{gear:{id:string;itemId:string;rarity:number}|null;material:Record<string,number>;overflow:Record<string,number>;skippedGear:string|null}}|null};
type Intent={path:string;body?:object;command?:SpatialCommand};
const apiBase=(import.meta.env.VITE_API_URL||'http://localhost:3001').replace(/\/$/,'')+'/api';
const dangerGuide={
 vi:{circle:'Vụ nổ tròn · Ra ngoài vòng',ring:'Vành sóng · Vào tâm hoặc ra ngoài vành',cross:'Đòn chữ thập · Né chéo vào khoảng trống'},
 en:{circle:'Circular blast · Move outside the circle',ring:'Shock ring · Move into the center or outside the ring',cross:'Cross strike · Move diagonally into a gap'},
} as const;
const labels={
 vi:{title:'Đấu trường bản đồ Phaser',open:'Mở chiến đấu bản đồ',close:'Đóng đấu trường',desc:'Di chuyển trên bản đồ, né đạn, tấn công và phòng thủ. Trận tập luyện không cấp phần thưởng.',weapon:'Vũ khí bản đồ',enemy:'Quái bản đồ',start:'Vào bản đồ chiến đấu',leave:'Thoát trận bản đồ',sync:'Đồng bộ bản đồ',field:'Sân chiến đấu Phaser',guide:'Nhấn/chạm vào bản đồ để di chuyển. WASD hoặc mũi tên đi từng đoạn; phím 1 đánh, 2 kỹ năng, 3 phòng thủ, 4 hoặc Space để lướt né. Lướt theo hướng vừa chọn; khi đứng yên, lướt ra xa quái.',attack:'Tấn công bản đồ',skill:'Kỹ năng bản đồ',guard:'Phòng thủ bản đồ',dodge:'Lướt né',dodgeCooldown:'Hồi lướt né',up:'Đi lên',down:'Đi xuống',left:'Đi trái',right:'Đi phải',hp:'HP người chơi',mana:'Mana bản đồ',foe:'HP quái',active:'Đang đấu',victory:'Chiến thắng',defeat:'Thất bại',draw:'Hết giờ',abandoned:'Đã rời trận',training_slime:'Slime',training_wolf:'Sói',training_sentinel:'Vệ binh cổ',loading:'Đang tải bản đồ',unavailable:'Không tải được đồ họa. Hãy đóng và mở lại.',ready:'Sẵn sàng',time:'Còn lại',cooldown:'Hồi kỹ năng',range:'Tầm đánh',error:'Không thể thực hiện',errors:{DODGE_COOLDOWN:'Đang hồi lướt né.',DODGE_BLOCKED:'Không thể lướt theo hướng này. Hãy đổi hướng.',ACTION_WAIT:'Đang hồi đòn.',COOLDOWN:'Đang hồi kỹ năng.',NO_MANA:'Không đủ Mana.',STALE_ACTION:'Lệnh cũ, đã đồng bộ.',TRY_LATER:'Thao tác quá nhanh.',FINISHED:'Trận đã kết thúc.',TRAINING_NOT_FOUND:'Trận đã hết hạn.',UNAUTHORIZED:'Hãy đăng nhập lại.',CHARACTER_REQUIRED:'Cần có nhân vật.',NETWORK:'Mất kết nối. Hãy đồng bộ lại.',INVALID_INPUT:'Lệnh không hợp lệ.'}},
 en:{title:'Phaser map arena',open:'Open map combat',close:'Close arena',desc:'Move, dodge projectiles, attack and guard on the map. Practice grants no rewards.',weapon:'Map weapon',enemy:'Map opponent',start:'Enter combat map',leave:'Leave map battle',sync:'Sync map',field:'Phaser combat field',guide:'Click/tap the map to move. WASD or arrows move in steps; 1 attack, 2 skill, 3 guard, 4 or Space to dodge. Dodge toward your movement target or away from the enemy while idle.',attack:'Map attack',skill:'Map skill',guard:'Map guard',dodge:'Dodge',dodgeCooldown:'Dodge cooldown',up:'Move up',down:'Move down',left:'Move left',right:'Move right',hp:'Player HP',mana:'Map mana',foe:'Enemy HP on map',active:'Fighting',victory:'Victory',defeat:'Defeat',draw:'Time expired',abandoned:'Abandoned',training_slime:'Slime',training_wolf:'Wolf',training_sentinel:'Ancient sentinel',loading:'Loading map',unavailable:'Graphics unavailable. Close and reopen.',ready:'Ready',time:'Remaining',cooldown:'Skill cooldown',range:'Reach',error:'Action failed',errors:{DODGE_COOLDOWN:'Dodge is cooling down.',DODGE_BLOCKED:'That direction is blocked. Try a different direction.',ACTION_WAIT:'Attack recovering.',COOLDOWN:'Skill cooling down.',NO_MANA:'Not enough mana.',STALE_ACTION:'Old command; synchronized.',TRY_LATER:'Too many actions.',FINISHED:'Battle ended.',TRAINING_NOT_FOUND:'Battle expired.',UNAUTHORIZED:'Sign in again.',CHARACTER_REQUIRED:'Create a character.',NETWORK:'Connection lost. Sync again.',INVALID_INPUT:'Invalid command.'}}
} as const;
type T=typeof labels[Locale];
function Meter({name,value,max,kind}:{name:string;value:number;max:number;kind:string}){return <div className="battleMeter"><div><span>{name}</span><b>{value}/{max}</b></div><div className={'battleTrack '+kind} role="progressbar" aria-label={name} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}><i style={{width:(value/max*100)+'%'}}/></div></div>;}
const tacticText:Record<Locale,Record<Tactic,string>>={
 vi:{finished:'Trận đấu đã kết thúc.',sync:'Dữ liệu có thể đã cũ. Hãy đồng bộ trước khi hành động.',evade:'Bạn đang ở vùng nguy hiểm theo dữ liệu gần nhất. Di chuyển ra ngoài vùng đỏ.',watch:'Boss đang chuẩn bị đánh. Giữ vị trí ngoài vùng đỏ.',recover:'Chờ hồi đòn và quan sát đối thủ.',approach:'Chỉnh vị trí để có đường đánh thông thoáng và đủ tầm.',mana:'Mana thấp. Cân nhắc đánh thường và giữ khoảng cách.',skill:'Có thể thử dùng kỹ năng (2).',attack:'Có thể thử đánh thường (1) trong khi chờ hồi kỹ năng.'},
 en:{finished:'Battle ended.',sync:'Snapshot may be stale. Sync before acting.',evade:'Last snapshot places you in danger. Move out of the red zone.',watch:'Boss is preparing an attack. Stay outside the red zone.',recover:'Wait for recovery and watch the opponent.',approach:'Reposition for a clear line and suitable range.',mana:'Low mana. Consider basic attacks and spacing.',skill:'Consider a skill (2).',attack:'Consider a basic attack (1) while the skill recovers.'}
};
function BattleGuide({s,locale,elapsed,busy}:{s:SpatialState;locale:Locale;elapsed:number;busy:boolean}){
 const vi=locale==='vi',w=spatialWeapons[s.weapon],profile=weaponProfiles[s.weapon];
 const blocked=pillars.some(p=>segmentCircle(s.player,s.foe,p,p.r+(w.speed?w.radius:0))!==null);
 const guide=tacticalGuide(s,elapsed,w.range,profile.manaCost,busy,blocked,dangerContains);
 return <aside className="u5Tactics" data-testid="u5-tactics" data-tactic={guide.tactic}>
  <strong>{vi?'Phân tích chiến thuật':'Tactical readout'}</strong>
  <p className={guide.tactic==='evade'?'u5Danger':''}>{tacticText[locale][guide.tactic]}</p>
  <div className="u5Metrics"><span>{vi?'Khoảng cách / tầm danh nghĩa':'Distance / nominal reach'}: {guide.distance}/{guide.reach}</span><span>{vi?'Đường đánh':'Line to target'}: {guide.blocked?(vi?'Có vật cản':'Obstructed'):(vi?'Thông thoáng':'Clear')}</span><span>{vi?'Lướt né':'Dodge'}: {guide.dodge?(vi?'Có thể dùng':'Available'):(vi?'Chưa sẵn sàng':'Not ready')}</span></div>
  {guide.lowHp&&s.outcome==='active'&&<p className="u5Danger">{vi?'HP thấp — ưu tiên sống sót.':'Low HP — prioritize survival.'}</p>}
  <small>{vi?'Chỉ là gợi ý theo snapshot gần nhất, không dự đoán chắc chắn trúng đòn. Máy chủ quyết định kết quả.':'Advisory only, based on last snapshot; hits are not guaranteed. The server decides results.'}</small>
 </aside>;
}
function BattleRecap({s,locale}:{s:SpatialState;locale:Locale}){
 const vi=locale==='vi',r=recentCombat(s.events);
 return <details className="u5Tactics" data-testid="u5-recap"><summary>{vi?'Diễn biến gần đây':'Recent combat recap'} ({r.count})</summary>
  <div className="u5Metrics"><span>{vi?'Sát thương gây ra':'Damage dealt'}: {r.dealt}</span><span>{vi?'Sát thương nhận':'Damage taken'}: {r.taken}</span><span>{vi?'Lướt né':'Dodges'}: {r.dodges}</span><span>{vi?'Phòng thủ':'Guards'}: {r.guards}</span><span>{vi?'Trượt':'Misses'}: {r.misses}</span></div>
  <small>{vi?'Tối đa 24 sự kiện gần nhất do máy chủ lưu, không phải thống kê toàn trận.':'Up to the latest 24 server events, not full-battle totals.'}</small></details>;
}
function MapCanvas({battle,move,t}:{battle:Battle;move:(p:Point)=>void;t:T}){
 const host=useRef<HTMLDivElement>(null),latest=useRef(battle.state),moveRef=useRef(move);
 latest.current=battle.state;moveRef.current=move;
 const [status,setStatus]=useState('loading');
 useEffect(()=>{const parent=host.current;if(!parent)return;let dead=false;let game:{destroy(removeCanvas:boolean):void}|undefined;const mount=document.createElement('div');mount.className='worldMount';parent.appendChild(mount);
 const {reduced,quality,fps}=loadGraphicsSettings();
 let visible=true;
 const observer=typeof IntersectionObserver==='undefined'?undefined:new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting??true;},{rootMargin:'100px'});
 observer?.observe(parent);
 const timer=window.setTimeout(()=>{if(!dead)setStatus('unavailable');},12000);
 import('./spatial-scene.ts').then(({mountSpatial})=>{if(dead)return;game=mountSpatial(mount,{read:()=>latest.current,move:p=>moveRef.current(p),ready:()=>{if(!dead){clearTimeout(timer);setStatus('ready');}},reduced,fps,low:quality==='low',visible:()=>visible&&!document.hidden});}).catch(()=>{if(!dead){clearTimeout(timer);setStatus('unavailable');}});
 return()=>{dead=true;observer?.disconnect();clearTimeout(timer);game?.destroy(true);mount.remove();};},[battle.id]);
 const s=battle.state;
 return <div className="spatialCanvas" ref={host} data-testid="spatial-canvas" data-ready={status} data-x={s.player.x} data-y={s.player.y} data-enemy-x={s.foe.x} data-enemy-y={s.foe.y} data-shots={s.shots.length} data-seq={s.seq} data-event={s.events.at(-1)?.kind||'none'}>{status!=='ready'&&<div className="worldOverlay">{status==='loading'?t.loading:t.unavailable}</div>}</div>;
}
function Arena({locale,earned=false,onReward,refresh=0,onExit,initialMode='hunt'}:{locale:Locale;earned?:boolean;onReward?:()=>void;refresh?:number;onExit?:()=>void;initialMode?:'hunt'|'dungeon'|'tower'}){
 const base=apiBase+(earned?'/progression/battle':'/spatial-training');const notified=useRef<string|null>(null);
 const t=labels[locale], [weapon,setWeapon]=useState<WeaponId>('staff'),[enemy,setEnemy]=useState<EnemyId>('training_slime'),[battle,setBattle]=useState<Battle|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[elapsed,setElapsed]=useState(0);
 const [mode,setMode]=useState<'hunt'|'dungeon'|'tower'>(initialMode),[boss,setBoss]=useState<BossId>('moss_king'),[clears,setClears]=useState<{id:BossId;clears:number;unlocked:boolean}[]>([]);
 const [tower,setTower]=useState<{highest:number;totalMs:number;cap:number;next:({floor:number;level:number;unlocked:boolean}|null)}|null>(null);
 async function loadTower(){try{const r=await fetch(apiBase+'/progression/tower',{credentials:'include',signal:AbortSignal.timeout(8000)});if(r.ok){const v=await r.json();if(alive.current)setTower(v);}}catch{}}
 async function loadDungeons(){try{const r=await fetch(apiBase+'/progression/dungeons',{credentials:'include',signal:AbortSignal.timeout(8000)});if(r.ok){const v=await r.json();if(alive.current)setClears(v.bosses);}}catch{}}
 const current=useRef<Battle|null>(null),alive=useRef(false),gate=useRef(new BattleSyncGate<Intent>(Math.random)),lastSync=useRef(0);
 const [synced,setSynced]=useState(false);
 async function run(intent:Intent,quiet=false){
  const write=intent.command!==undefined||intent.body!==undefined;
  if(!alive.current)return;
  const observed=current.current,state=observed?.state,clock=performance.now();
  if(write&&observed&&state?.outcome==='active'){
   const fresh=freshBattleSnapshot(state.now,state.deadline,lastSync.current,clock);
   if(!fresh&&!gate.current.reading)void run({path:''},true);
   // A newly clicked action can wait for the current GET, not for another POST.
   // Never replay a submitted mutation, and never carry the action across a battle or sequence change.
   if(gate.current.reading&&(intent.command!==undefined||intent.path==='/abandon')){
    if(gate.current.deferDuringRead(intent,observed.id,state.seq,clock))setBusy(true);
    return;
   }
   if(!fresh){setSynced(false);setError('STALE_ACTION');return;}
  }
  if(!gate.current.begin(write,performance.now(),!quiet))return;
  // An ordinary verified poll must not toggle enabled controls every 500ms.
  if(write||!quiet||!gate.current.ready||state?.outcome!=='active')setBusy(true);
  let result:'verified'|'uncertain'|'unauthorized'='uncertain';
  try{
   let body=intent.body;
   if(intent.command){const s=current.current;if(!s||s.state.outcome!=='active'){result='verified';return;}body={id:s.id,seq:s.state.seq+1,command:intent.command};}
   const response=await fetch(base+intent.path,{credentials:'include',method:body===undefined?'GET':'POST',headers:body===undefined?{}:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
   const v=await response.json().catch(()=>null);if(!alive.current)return;
   if(response.status===401||v?.error==='UNAUTHORIZED'){
    result='unauthorized';current.current=null;setBattle(null);setError('UNAUTHORIZED');return;
   }
   if(typeof v?.id==='string'&&v.state&&Number.isSafeInteger(v.state.seq)&&Number.isFinite(v.state.now)&&(response.ok||response.status===409)){
    const b:Battle={id:v.id,state:v.state,rewardsEnabled:!!v.rewardsEnabled,reward:v.reward};
    result='verified';
    if(b.reward&&notified.current!==b.id){notified.current=b.id;onReward?.();if(earned){void loadDungeons();void loadTower();}}
    current.current=b;setBattle(b);lastSync.current=performance.now();setElapsed(0);
   }else if(!write&&response.status===404&&v?.error==='TRAINING_NOT_FOUND'){
    result='verified';current.current=null;setBattle(null);
   }
   if(!response.ok&&!(result==='verified'&&!write&&response.status===404))setError(String(v?.error||'NETWORK'));
   else if(result!=='verified')setError('NETWORK');
   else if(!quiet)setError('');
   else setError(old=>old==='NETWORK'||old==='TRY_LATER'||old==='UNAUTHORIZED'?'':old);
  }catch{if(alive.current)setError('NETWORK');}
  finally{
   const finishedAt=performance.now();
   gate.current.finish(result,finishedAt);
   const latest=current.current;
   const deferred=gate.current.takeDeferred(latest?.id,latest?.state.seq,alive.current&&!document.hidden&&latest?.state.outcome==='active',finishedAt);
   if(alive.current){
    setSynced(gate.current.ready);setBusy(false);
    if(deferred)void run(deferred);
   }
  }
 }
 useEffect(()=>{
  alive.current=true;void run({path:''},true);if(earned)void loadDungeons();
  const poll=window.setInterval(()=>{if(gate.current.shouldPoll(current.current?.state.outcome==='active',!document.hidden&&navigator.onLine!==false,performance.now()))void run({path:''},true);},500);
  const timer=window.setInterval(()=>{if(!document.hidden&&current.current?.state.outcome==='active')setElapsed(performance.now()-lastSync.current);},100);
  const resume=()=>{if(!document.hidden&&navigator.onLine!==false&&gate.current.shouldPoll(true,true,performance.now()))void run({path:''},true);};
  window.addEventListener('online',resume);document.addEventListener('visibilitychange',resume);
  return()=>{alive.current=false;clearInterval(poll);clearInterval(timer);window.removeEventListener('online',resume);document.removeEventListener('visibilitychange',resume);};
 },[]);
 useEffect(()=>{if(earned&&alive.current){void loadTower();}},[refresh]);
 const battleFieldRef=useRef<HTMLDivElement>(null);
 const s=battle?.state,d=s?.dungeon,definition=bossById(d?.id),vi=locale==='vi',active=s?.outcome==='active',now=(s?.now??0)+(active?elapsed:0),w=weaponProfiles[s?.weapon??weapon];
 useEffect(()=>{if(onExit&&active)battleFieldRef.current?.focus({preventScroll:true});},[battle?.id,active]);
 function send(command:SpatialCommand){if(!active||busy||!synced)return;void run({path:'/action',command});}
 function move(p:Point){send({kind:'move',x:Math.round(Math.min(ARENA.width,Math.max(0,p.x))),y:Math.round(Math.min(ARENA.height,Math.max(0,p.y)))});}
 function step(dx:number,dy:number){if(!s)return;move({x:s.player.x+dx*115,y:s.player.y+dy*115});}
 const fresh=!!s&&freshBattleSnapshot(s.now,s.deadline,lastSync.current,lastSync.current+elapsed);
 const attackReady=!!s&&!!active&&fresh&&now>=s.nextActionAt&&!busy&&synced;
 const dodgeRemaining=Math.max(0,(s?.dodgeReadyAt??0)-now);
 const dodgeReady=!!s&&!!active&&fresh&&dodgeRemaining===0&&!busy&&synced;
 function dodge(){
  if(!s||!dodgeReady)return;
  const moving=Math.hypot(s.target.x-s.player.x,s.target.y-s.player.y)>8;
  const dx=moving?s.target.x-s.player.x:s.player.x-s.foe.x;
  const dy=moving?s.target.y-s.player.y:s.player.y-s.foe.y;
  const length=Math.hypot(dx,dy)||1;
  const x=Math.min(ARENA.width,Math.max(0,s.player.x+(dx||(!dy?1:0))/length*180));
  const y=Math.min(ARENA.height,Math.max(0,s.player.y+dy/length*180));
  send({kind:'dodge',x,y});
 }
 const skillReady=attackReady&&!!s&&now>=s.skillReadyAt&&s.mana>=w.manaCost;
 function attack(kind:'attack'|'skill'){if(!s||(kind==='skill'?!skillReady:!attackReady))return;send({kind,x:s.foe.x,y:s.foe.y});}
 function key(e:KeyboardEvent<HTMLDivElement>){if(e.target!==e.currentTarget||e.repeat)return;const k=e.key.toLowerCase();const map:Record<string,[number,number]>={w:[0,-1],arrowup:[0,-1],s:[0,1],arrowdown:[0,1],a:[-1,0],arrowleft:[-1,0],d:[1,0],arrowright:[1,0]};if(map[k]){e.preventDefault();step(...map[k]);}else if(k==='4'||k===' '){e.preventDefault();dodge();}else if(k==='1'||k==='2'||k==='3'){e.preventDefault();if(k==='3'&&attackReady)send({kind:'guard'});else if(k==='1'||k==='2')attack(k==='1'?'attack':'skill');}}
 return <>{onExit&&<button className="ugwBattleExit" disabled={!synced||!!active||busy} onClick={onExit}>{vi?'Về thánh địa':'Return to Sanctuary'}</button>}<div className={onExit?'ugwBattleSetup':'legacyBattleSetup'}><p>{earned?(locale==='vi'?'Chiến đấu nhận EXP, Gold, thông thạo và vật phẩm. Thắng từng quái để mở vùng Idle; Dungeon có ba phòng.':'Earn EXP, Gold, mastery and loot. Unlock idle zones by winning hunts; dungeons have three rooms.'):t.desc}</p>{earned&&<><label className="economySelect">{vi?'Chế độ săn':'Hunt mode'}<select aria-label={vi?'Chế độ săn':'Hunt mode'} disabled={!!active||busy} value={active?s?.tower?'tower':d?'dungeon':'hunt':mode} onChange={e=>setMode(e.target.value as 'hunt'|'dungeon'|'tower')}><option value="hunt">{vi?'Săn quái':'Monster hunt'}</option><option value="dungeon">{vi?'Boss & Dungeon':'Boss & Dungeon'}</option><option value="tower">{vi?'Tháp Vô Tận':'Infinity Tower'}</option></select></label>{(mode==='tower'||!!s?.tower)&&<div className="battleStats" data-testid="tower-record"><strong>{vi?'Kỷ lục':'Record'} {tower?.highest??0}/{TOWER_CAP}</strong><span>{vi?'Tổng thời gian':'Total clear time'} {((tower?.totalMs??0)/1000).toFixed(1)}s</span>{tower?.next&&<span>{vi?'Tầng kế':'Next floor'} {tower.next.floor} · Lv {tower.next.level}{tower.next.unlocked?'':vi?' · Khóa':' · Locked'}</span>}{tower&&tower.next===null&&<span>{vi?'Đã chinh phục 100 tầng':'100 floors conquered'}</span>}</div>}{(mode==='dungeon'||!!d&&!s?.tower)&&<div className="masteryRows">{bosses.map(b=>{const c=clears.find(x=>x.id===b.id);return <div key={b.id}><span>{b[locale]} · Lv {b.level}</span><span>{c?.unlocked?(vi?'Đã mở':'Unlocked'):(vi?'Khóa':'Locked')} · {vi?'Lượt thắng':'Clears'} {c?.clears??0}</span></div>;})}</div>}</>}<div className="combatSetup"><label>{t.weapon}<select aria-label={t.weapon} disabled={!!active||busy} value={active&&s?s.weapon:weapon} onChange={e=>setWeapon(e.target.value as WeaponId)}>{weapons.map(w=><option key={w.id} value={w.id}>{w[locale]}</option>)}</select></label>{earned&&(active?!!s?.tower:mode==='tower')?<span>{vi?'Thử thách tầng':'Floor challenge'} {active?s?.tower?.floor:tower?.next?.floor??'—'}{towerFloor(active?s?.tower?.floor:tower?.next?.floor)?.boss?' · Boss':''}</span>:earned&&(active?!!d:mode==='dungeon')?<label>{vi?'Phó bản':'Dungeon'}<select aria-label={vi?'Phó bản':'Dungeon'} disabled={!!active||busy} value={active&&d?d.id:boss} onChange={e=>setBoss(e.target.value as BossId)}>{bosses.map(b=><option key={b.id} value={b.id}>{vi?b.dungeonVi:b.dungeonEn} · {b[locale]}</option>)}</select></label>:<label>{t.enemy}<select aria-label={t.enemy} disabled={!!active||busy} value={active&&s?s.enemy:enemy} onChange={e=>setEnemy(e.target.value as EnemyId)}>{Object.keys(trainingEnemies).map(k=><option key={k} value={k}>{t[k as EnemyId]}</option>)}</select></label>}<button disabled={!synced||!!active||busy||earned&&mode==='tower'&&!tower?.next?.unlocked} onClick={()=>void run({path:'/start',body:earned?mode==='tower'?{weapon,floor:tower?.next?.floor}:mode==='dungeon'?{weapon,boss}:{weapon,enemy,loot:true}:{weapon,enemy}})}>{t.start}</button></div></div>
 {s&&battle&&<div className="battleField" ref={battleFieldRef} data-active={String(!!active)} role="region" aria-label={t.field} tabIndex={0} onKeyDown={key} onPointerDown={e=>{if((e.target as HTMLElement).tagName==='CANVAS')e.currentTarget.focus({preventScroll:true});}}>
 <div className="battleVitals"><div><Meter name={t.hp} value={s.hp} max={s.maxHp} kind="hp"/><Meter name={t.mana} value={s.mana} max={s.maxMana} kind="mana"/></div><div><Meter name={t.foe} value={s.enemyHp} max={s.enemyMaxHp} kind="enemy"/><p className="combatHint">{d?.room===3&&definition?definition[locale]:t[s.enemy]} · {t.range} {spatialWeapons[s.weapon].range}</p></div></div>
 {s.tower&&<div className="battleStats" data-testid="tower-floor"><strong>{vi?'Tầng':'Floor'} {s.tower.floor}/{TOWER_CAP}</strong>{d&&<span>{definition?.[locale]} · {vi?'Pha':'Phase'} {d.phase}/3</span>}</div>}{d&&<div className="battleStats" data-testid="dungeon-room">{!s.tower&&<strong>{vi?'Phòng':'Room'} {d.room}/3 · {definition?.[locale]}</strong>}{d.room===3&&<span>{vi?'Pha':'Phase'} {d.phase}/3</span>}{d.hazard&&<span className="dangerWarning" data-testid="boss-warning">{dangerGuide[locale][d.hazard.pattern]} · {Math.max(0,(d.hazard.at-now)/1000).toFixed(1)}s</span>}</div>}<MapCanvas key={battle.id} battle={battle} move={move} t={t}/>
 <div className="battleStats"><span data-testid="spatial-outcome">{t[s.outcome]}</span><span>{t.time}: {Math.ceil(Math.max(0,s.deadline-now)/1000)}s</span><span>{t.cooldown}: {now>=s.skillReadyAt?t.ready:((s.skillReadyAt-now)/1000).toFixed(1)+'s'}</span><span className="dodgeStatus" data-testid="dodge-status">{t.dodgeCooldown} {dodgeRemaining===0?t.ready:(dodgeRemaining/1000).toFixed(1)+'s'} <progress aria-label={t.dodgeCooldown} value={Math.max(0,DODGE.cooldown-dodgeRemaining)} max={DODGE.cooldown}/></span></div>
 <BattleGuide s={s} locale={locale} elapsed={synced?elapsed:Infinity} busy={busy}/><BattleRecap s={s} locale={locale}/>
 <div className="spatialControls"><div className="dpad">{([{k:'up',d:[0,-1],a:'↑'},{k:'left',d:[-1,0],a:'←'},{k:'down',d:[0,1],a:'↓'},{k:'right',d:[1,0],a:'→'}] as const).map(v=><button key={v.k} className={'direction '+v.k} aria-label={t[v.k]} disabled={!synced||!active||busy} onClick={()=>step(v.d[0],v.d[1])}>{v.a}</button>)}</div><div className="spatialAttacks"><button disabled={!attackReady} onClick={()=>attack('attack')}>1 · {t.attack}</button><button disabled={!skillReady} onClick={()=>attack('skill')}>2 · {t.skill}</button><button disabled={!attackReady} onClick={()=>send({kind:'guard'})}>3 · {t.guard}</button><button className="dodgeAction" disabled={!dodgeReady} onClick={dodge}>4 · {t.dodge}</button></div></div>
 {battle.reward&&<div className="rewardNotice" data-testid="hunt-reward" role="status">+{battle.reward.exp} EXP · +{battle.reward.gold} Gold{battle.reward.loot&&<div>{vi?'Quặng':'Ore'} +{battle.reward.loot.material.ore??0} · {vi?'Tinh thể':'Crystal'} +{battle.reward.loot.material.crystal??0}{battle.reward.loot.gear&&<p style={{color:rarities[battle.reward.loot.gear.rarity].color}}>{itemById(battle.reward.loot.gear.itemId)?.[locale]} · {rarities[battle.reward.loot.gear.rarity][locale]}</p>}{(battle.reward.loot.skippedGear||Object.values(battle.reward.loot.overflow).some(n=>n>0))&&<p>{vi?'Kho đầy: phần vượt giới hạn không được nhận.':'Inventory full: overflow was not credited.'}</p>}</div>}</div>}<p className="combatHint">{t.guide}</p><button disabled={!synced||!active||busy} onClick={()=>void run({path:'/abandon',body:{id:battle.id}})}>{t.leave}</button>
 </div>}
 <div className="battleFooter">{!synced&&<p className="combatHint" data-testid="u6-sync-status">{vi?'Đang cần xác minh trạng thái máy chủ. Lệnh mới tạm khóa; lệnh cũ không tự gửi lại.':'Server state needs verification. New commands are paused; previous commands are not replayed.'}</p>}<button disabled={busy} onClick={()=>void run({path:''})}>{t.sync}</button>{error&&<p role="alert" className="accountError">{Object.hasOwn(t.errors,error)?t.errors[error as keyof typeof t.errors]:error==='IDLE_ACTIVE'?(locale==='vi'?'Hãy nhận thưởng Idle trước.':'Claim idle rewards first.'):error==='TOWER_LOCKED'?(vi?'Chưa đủ cấp hoặc chưa vượt tầng trước.':'Required level or previous floor missing.'):error==='BOSS_LOCKED'?(vi?'Chưa đủ cấp hoặc chưa thắng Boss trước.':'Required level or previous boss clear missing.'):error==='ZONE_LOCKED'?(locale==='vi'?'Hãy thắng đối thủ trước đó.':'Defeat the previous opponent first.'):t.error}</p>}</div></>;
}
export function SpatialPanel({locale}:{locale:Locale}){const t=labels[locale],[open,setOpen]=useState(false);return <section className="combatPanel" aria-label={t.title}><header><div><span className="eyebrow">03 / SPATIAL TRAINING</span><h2>{t.title}</h2></div><button aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?t.close:t.open}</button></header>{open&&<Arena locale={locale}/>}</section>;}

export function RewardArena({locale,onReward,refresh=0}:{locale:Locale;onReward:()=>void;refresh?:number}){const [open,setOpen]=useState(false),vi=locale==='vi',title=vi?'Săn quái nhận thưởng':'Rewarded hunt';return <section className="combatPanel" aria-label={title}><header><div><span className="eyebrow">04 / REWARDED HUNT</span><h2>{title}</h2></div><button aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?(vi?'Đóng săn quái':'Close hunt'):(vi?'Mở săn quái':'Open hunt')}</button></header>{open&&<Arena locale={locale} earned onReward={onReward} refresh={refresh}/>}</section>;}

// Zone transition uses the existing authoritative progression session; never runs a second exploration canvas.
export function WorldBattle({locale,refresh,onReward,onExit,initialMode='hunt'}:{locale:Locale;refresh:number;onReward:()=>void;onExit:()=>void;initialMode?:'hunt'|'dungeon'|'tower'}){return <section className="ugwBattle" aria-label={locale==='vi'?'Vùng chiến đấu':'Combat zone'}><Arena locale={locale} earned refresh={refresh} onReward={onReward} onExit={onExit} initialMode={initialMode}/></section>;}
