import {useEffect,useRef,useState,type PointerEvent} from 'react';
import {WORLD,VIEW,keyDirection,type Direction,type Point,type HeroClass,type GraphicsSettings} from '../../../packages/game-core/src/exploration.ts';
import type {Locale} from '../../../packages/shared/src/config.ts';
import type {Telemetry} from './genesis.ts';
import {connectWorld,type WorldConnection} from './world-connection.ts';
import type {WorldSnapshot} from '../../../packages/game-core/src/world-sync.ts';
import type {CombatView,OpenAction} from '../../../packages/game-core/src/open-world-combat.ts';
import {cycleCombatTarget,type RenderTarget} from './combat-presentation.ts';
import {InputFacing} from './input-facing.ts';
import {landmarks,nearestLandmark,type WorldWindow} from './world-landmarks.ts';
export type PositionRef={current:Point};
type Props={locale:Locale;kind:HeroClass;settings:GraphicsSettings;position:PositionRef;blocked:boolean;onInteract:(panel:WorldWindow)=>void};
const labels={vi:{loading:'Đang vào thế giới…',failed:'Không tải được thế giới',retry:'Thử lại',interact:'Tương tác',hint:'WASD · Shift chạy · E tương tác',local:'Khu an toàn · tọa độ cục bộ',map:'Bản đồ nhỏ'},en:{loading:'Entering the world…',failed:'World unavailable',retry:'Retry',interact:'Interact',hint:'WASD · Shift sprint · E interact',local:'Sanctuary · local position',map:'Minimap'}} as const;
export function UnifiedWorldSurface({locale,kind,settings,position,blocked,onInteract}:Props){
 const t=labels[locale],host=useRef<HTMLDivElement>(null),stage=useRef<HTMLDivElement>(null);
 const [status,setStatus]=useState<'loading'|'ready'|'failed'>('loading'),[generation,setGeneration]=useState(0);
 const [frame,setFrame]=useState<Telemetry|null>(null);
 const networkEnabled=import.meta.env.VITE_ER_UNIFIED_WORLD==='1';
 const combatEnabled=networkEnabled&&import.meta.env.VITE_ER_OPEN_WORLD_COMBAT==='1';
 const [combat,setCombat]=useState<CombatView>(),[selected,setSelected]=useState('');
 const renderTargets=useRef<RenderTarget[]>([]);
 const combatRef=useRef<CombatView|undefined>(undefined),targetRef=useRef('');
 const [connection,setConnection]=useState<WorldConnection>('connecting'),[snapshot,setSnapshot]=useState<WorldSnapshot|null>(null);
 const connectionRef=useRef<WorldConnection>('connecting'),transport=useRef<ReturnType<typeof connectWorld>|null>(null),authoritative=useRef<WorldSnapshot|null>(null);
 const input=useRef(new Set<Direction>()),keys=useRef(new Map<string,Direction>()),pointers=useRef(new Map<number,Direction>()),shifts=useRef(new Set<string>());
 const facing=useRef(new InputFacing()),reset=useRef(0),locked=useRef(blocked),callback=useRef(onInteract),readyRef=useRef(false);
 locked.current=blocked;callback.current=onInteract;
 function sync(pressed=false){const next=new Set([...keys.current.values(),...pointers.current.values()]);input.current=next;facing.current.change(next,pressed);}
 function clear(){transport.current?.cancelAction();keys.current.clear();pointers.current.clear();shifts.current.clear();sync();facing.current.reset();reset.current++;}
 function selectTarget(id:string){targetRef.current=id;setSelected(id);}
 function cycleTarget(reverse:boolean){const p=authoritative.current?.self,c=combatRef.current;if(!p||!c||!c.hp)return;selectTarget(cycleCombatTarget(p,c.mobs,renderTargets.current,targetRef.current,reverse));}
 function action(kind:OpenAction['kind'],target?:string){
  if(!combatEnabled||locked.current||!readyRef.current||connectionRef.current!=='online'||!combatRef.current?.hp)return;
  const c=combatRef.current,p=authoritative.current?.self;if(!p)return;
  const candidates=kind==='pickup'?c.drops:c.mobs.filter(m=>m.hp>0);
  const picked=target??(kind!=='pickup'&&candidates.some(m=>m.id===targetRef.current)?targetRef.current:[...candidates].sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))[0]?.id);
  if(!picked||!candidates.some(m=>m.id===picked))return;
  if(kind!=='pickup')selectTarget(picked);
  transport.current?.action({kind,target:picked});
 }
 function interact(){if(locked.current||!readyRef.current||(networkEnabled&&connectionRef.current!=='online'))return;const target=nearestLandmark(networkEnabled?(authoritative.current?.self??position.current):position.current);if(target){clear();callback.current(target.window);}}
 useEffect(()=>{
  const down=(e:KeyboardEvent)=>{
   if(locked.current||!readyRef.current||(networkEnabled&&connectionRef.current!=='online')||document.hidden||e.ctrlKey||e.metaKey||e.altKey||e.defaultPrevented)return;
   if(e.target instanceof Element&&e.target.closest('input,textarea,select,button,[contenteditable=true],dialog'))return;
   if(combatEnabled&&e.key==='Tab'&&e.target===stage.current){e.preventDefault();if(!e.repeat)cycleTarget(e.shiftKey);return;}
   if(combatEnabled&&['1','2','f'].includes(e.key.toLowerCase())){e.preventDefault();if(!e.repeat)action(e.key==='1'?'attack':e.key==='2'?'skill':'pickup');return;}
   if(e.key.toLowerCase()==='e'){e.preventDefault();if(!e.repeat)interact();return;}
   if(e.key==='Shift'){shifts.current.add(e.code);return;}
   const d=keyDirection(e.key);if(!d)return;e.preventDefault();
   if(keys.current.get(e.code)!==d){keys.current.set(e.code,d);sync(true);}
  };
  const up=(e:KeyboardEvent)=>{shifts.current.delete(e.code);if(keys.current.delete(e.code))sync();};
  const hidden=()=>{if(document.hidden)clear();};
  window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',clear);document.addEventListener('visibilitychange',hidden);
  return()=>{window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',clear);document.removeEventListener('visibilitychange',hidden);clear();};
 },[]);
 useEffect(()=>{if(!networkEnabled)return;
  const client=connectWorld({expectCombat:combatEnabled,combat:value=>{combatRef.current=value;setCombat(value);if(!value||!value.mobs.some(m=>m.id===targetRef.current&&m.hp>0))selectTarget('');if(value?.hp===0)clear();},input:()=>locked.current||!readyRef.current?new Set<Direction>():input.current,running:()=>!locked.current&&readyRef.current&&shifts.current.size>0,clearInput:clear,status:value=>{connectionRef.current=value;setConnection(value);},snapshot:value=>{authoritative.current=value;setSnapshot(value);}});
  transport.current=client;return()=>{transport.current=null;client.dispose();};
 },[networkEnabled]);
 useEffect(()=>{if(blocked){clear();return;}const id=requestAnimationFrame(()=>stage.current?.focus({preventScroll:true}));return()=>cancelAnimationFrame(id);},[blocked]);
 useEffect(()=>{
  const parent=host.current;if(!parent)return;
  clear();readyRef.current=false;setStatus('loading');
  const mount=document.createElement('div');mount.className='worldMount';parent.appendChild(mount);
  let disposed=false,game:{destroy(removeCanvas:boolean):void}|undefined;
  const timeout=window.setTimeout(()=>{if(!disposed&&!readyRef.current)setStatus('failed');},15000);
  import('./genesis.ts').then(({mountGenesis})=>{
   if(disposed)return;
   game=mountGenesis(mount,{position:{...position.current},kind,settings,usePainted:true,combatEnabled,selectedTarget:()=>targetRef.current,combatAction:a=>action(a.kind,a.target),sharedWorld:networkEnabled?()=>transport.current?.sample(performance.now()):undefined,landmarks:landmarks.map(p=>({...p,label:p[locale]})),input:()=>locked.current?new Set<Direction>():input.current,facing:(dx,dy)=>facing.current.sample(dx,dy),motionReset:()=>reset.current,running:()=>!locked.current&&shifts.current.size>0,decorationsVisible:()=>!document.hidden,onReady:()=>{if(!disposed){readyRef.current=true;clearTimeout(timeout);setStatus('ready');if(!locked.current)stage.current?.focus({preventScroll:true});}},onFrame:value=>{if(!disposed){position.current={x:value.x,y:value.y};renderTargets.current=value.combatTargets??[];setFrame(value);}}});
  }).catch(()=>{if(!disposed){clearTimeout(timeout);setStatus('failed');}});
  return()=>{disposed=true;readyRef.current=false;clearTimeout(timeout);game?.destroy(true);mount.remove();};
 },[kind,settings,locale,generation,networkEnabled,combatEnabled]);
 const nearby=frame&&status==='ready'&&(!networkEnabled||connection==='online')?nearestLandmark(networkEnabled?(snapshot?.self??frame):frame):undefined;
 const onlineText=locale==='vi'?{connecting:'Đang kết nối thế giới',online:'Trực tuyến',reconnecting:'Đang kết nối lại · di chuyển tạm dừng','in-use':'Nhân vật đang chơi ở phiên khác',unauthorized:'Phiên đăng nhập hết hạn'}:{connecting:'Connecting world',online:'Online',reconnecting:'Reconnecting · movement paused','in-use':'Character active in another session',unauthorized:'Session expired'};
 function touch(e:PointerEvent<HTMLButtonElement>,direction:Direction){if(blocked||!readyRef.current||(networkEnabled&&connectionRef.current!=='online')||(e.pointerType==='mouse'&&e.button!==0))return;e.preventDefault();stage.current?.focus({preventScroll:true});e.currentTarget.setPointerCapture(e.pointerId);pointers.current.set(e.pointerId,direction);sync(true);}
 function release(e:PointerEvent<HTMLButtonElement>){if(pointers.current.delete(e.pointerId))sync();}
 return <div className="ugwSurface" data-world="sanctuary" data-combat-mode={combatEnabled}>
  <div className="ugwStage" ref={stage} tabIndex={0} role="region" aria-label={locale==='vi'?'Thế giới tương tác':'Interactive world'} onPointerDown={()=>{if(!blocked)stage.current?.focus({preventScroll:true});}}>
   <div className="ugwCanvas" ref={host} data-scene={status} data-x={frame?.x} data-y={frame?.y} data-camera-x={frame?.cameraX} data-camera-y={frame?.cameraY} data-renderer={frame?.renderer} data-world-connection={networkEnabled?connection:'local'} data-world-peers={connection==='online'?(snapshot?.peers.length??0):0} data-rendered-peers={frame?.peersRendered??0} data-world-tick={snapshot?.tick} data-combat-enabled={combatEnabled&&!!combat} data-selected-target={selected} data-combat-targets={combatEnabled?JSON.stringify(frame?.combatTargets??[]):undefined} data-combat-strikes={frame?.combatStrikes} data-combat-skill-effects={frame?.combatSkillEffects} data-combat-weapon={combat?.weapon} data-combat-hp={combat?.hp} data-combat-ore={combat?.ore} data-combat-result={combat?.result} data-combat-mobs={combat?.mobs.filter(m=>m.hp>0).length} data-authoritative-x={snapshot?.self.x} data-authoritative-y={snapshot?.self.y} data-authoritative-speed={snapshot?Math.hypot(snapshot.self.vx,snapshot.self.vy):undefined}/>
   {status!=='ready'&&<div className="worldOverlay">{status==='loading'?t.loading:t.failed}{status==='failed'&&<button onClick={()=>setGeneration(n=>n+1)}>{t.retry}</button>}</div>}
  </div>
  <div className="ugwMinimap" aria-label={t.map}><svg viewBox={'0 0 '+WORLD.width+' '+WORLD.height} role="img" aria-label={t.map}><rect width={WORLD.width} height={WORLD.height} fill="#18382f"/><path d="M800 0V1100" stroke="#978a66" strokeWidth="84"/>{landmarks.map(p=><circle key={p.id} cx={p.x} cy={p.y} r="26" fill={p.kind==='gate'?'#9fd6f7':'#e6bf75'}/>)}{networkEnabled&&connection==='online'&&snapshot?.peers.map(p=><circle key={p.id} cx={p.x} cy={p.y} r="20" fill="#a8ddff"/>)}{frame&&<><rect x={frame.cameraX} y={frame.cameraY} width={VIEW.width} height={VIEW.height} stroke="#c7b491" strokeWidth="12" fill="none"/><circle cx={frame.x} cy={frame.y} r="28" fill="#fff7c0" stroke="#182a32" strokeWidth="8"/></>}</svg><span>{frame?.fps||'—'} FPS · {frame?.renderer.toUpperCase()||'—'}</span></div>
  {!blocked&&nearby&&<button className="ugwInteract" onClick={interact}><kbd>E</kbd> {t.interact} · {nearby[locale]}</button>}
  {combatEnabled&&combat&&<>
   <div className="ugwCombatHud" aria-label={locale==='vi'?'Trạng thái chiến đấu':'Combat status'}>
    <small>{(snapshot?.self.y??0)>=900?(locale==='vi'?'Hoang dã · PvE':'Wilds · PvE'):(locale==='vi'?'Vùng an toàn':'Safe zone')} · {combat.weapon}</small>
    <div className="ugwVitals"><label>HP {combat.hp}/{combat.maxHp}<progress max={combat.maxHp} value={combat.hp}/></label><label>MP {combat.mana}/{combat.maxMana}<progress max={combat.maxMana} value={combat.mana}/></label></div>
    <small>{locale==='vi'?'Quặng thử nghiệm':'Trial ore'}: {combat.ore} · {locale==='vi'?'Không lưu':'Not saved'}</small>
    {selected&&<small>{locale==='vi'?'Mục tiêu':'Target'}: {combat.mobs.find(m=>m.id===selected)?.kind.replace('training_','')??selected}</small>}
    <small role="status">{!combat.hp?(locale==='vi'?'Hồi sinh sau ':'Respawn in ')+(combat.deadMs/1000).toFixed(1)+'s':(locale==='vi'?({HIT:'Đã đánh trúng',KILLED:'Hạ quái',PICKED_UP:'Đã nhặt quặng',OUT_OF_RANGE:'Ngoài tầm',COOLDOWN:'Đang hồi chiêu',NO_MANA:'Thiếu Mana',SAFE_ZONE:'Vùng an toàn',TARGET_UNAVAILABLE:'Mục tiêu không còn',DROP_UNAVAILABLE:'Vật phẩm không còn',RESPAWN:'Đã hồi sinh',POUCH_FULL:'Túi đầy'} as Record<string,string>)[combat.result]:combat.result)??''}</small>
   </div>
   <div className="ugwCombatKeys" aria-label={locale==='vi'?'Thanh kỹ năng':'Skill hotbar'}>
    <button disabled={blocked||connection!=='online'||!combat.hp||combat.attackMs>0} onClick={()=>{action('attack');stage.current?.focus();}}><kbd>1</kbd> {locale==='vi'?'Đánh':'Attack'}</button>
    <button disabled={blocked||connection!=='online'||!combat.hp||combat.attackMs>0||combat.skillMs>0} onClick={()=>{action('skill');stage.current?.focus();}}><kbd>2</kbd> {locale==='vi'?'Kỹ năng':'Skill'} {combat.skillMs>0?(combat.skillMs/1000).toFixed(1)+'s':''}</button>
    <button disabled={blocked||connection!=='online'||!combat.hp||!combat.drops.length} onClick={()=>{action('pickup');stage.current?.focus();}}><kbd>F</kbd> {locale==='vi'?'Nhặt':'Loot'}</button>
    <button disabled={blocked||connection!=='online'||!combat.hp} onClick={()=>{cycleTarget(false);stage.current?.focus();}}><kbd>Tab</kbd> {locale==='vi'?'Chọn':'Target'}</button>
   </div>
  </>}
  <div className="ugwMovement"><small role="status">{networkEnabled?onlineText[connection]+(connection==='online'?' · '+(snapshot?.online??0)+'/50':''):t.local}</small><small>{t.hint}</small></div>
  <div className="ugwTouch dpad">{(['up','left','down','right'] as const).map((d,i)=><button key={d} className={'direction '+d} aria-label={d} onPointerDown={e=>touch(e,d)} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>{['↑','←','↓','→'][i]}</button>)}</div>
 </div>;
}
