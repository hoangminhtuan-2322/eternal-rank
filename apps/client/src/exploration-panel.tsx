import {useEffect,useRef,useState,type KeyboardEvent,type PointerEvent} from 'react';
import type {Locale} from '../../../packages/shared/src/config.ts';
import {WORLD,VIEW,obstacles,keyDirection,parseSettings,type GraphicsSettings,type Direction,type HeroClass,type Point} from '../../../packages/game-core/src/exploration.ts';
import type {Telemetry,Atmosphere} from './genesis.ts';
import {loadGraphicsSettings,saveGraphicsSettings} from './graphics-settings.ts';
import {InputFacing} from './input-facing.ts';
import {sameMembers} from './adaptive-render.ts';
import {heroArtwork} from './scene-materials.ts';
import {ExplorationTrialPanel,TrialMapRoute,useExplorationTrial} from './exploration-trial-panel.tsx';
export type Avatar={id:string;name:string;class_id:string;level:number;exp:string;gold:string};
const strings={
 vi:{title:'Thánh địa Khởi Nguyên',subtitle:'Khám phá tự do · không tính tiến trình',guest:'Nhân vật khám phá',guide:'WASD hoặc phím mũi tên để di chuyển. Giữ Shift hoặc bật Chạy nhanh để chạy.',run:'Chạy nhanh',stage:'Khu vực điều khiển nhân vật',settings:'Đồ họa & hiệu năng',fps:'Giới hạn FPS',auto:'Theo màn hình',quality:'Chất lượng',high:'Cao · hiệu ứng',low:'Tiết kiệm · Canvas',reduced:'Giảm chuyển động',reset:'Về điểm xuất phát',map:'Bản đồ',health:'HP',mana:'Mana',preview:'HP / Mana minh họa trong khu khám phá; chỉ số thật ở đấu trường',level:'Cấp',gold:'Gold',exp:'EXP',weapon:'Vũ khí hiển thị',sword:'Đại kiếm',bow:'Cung',staff:'Trượng phép',skills:'Kỹ năng — sử dụng trong đấu trường',slots:'Vị trí trang bị',main:'Tay chính',off:'Tay phụ',armor:'Giáp',empty:'Chưa mở',up:'Lên',down:'Xuống',left:'Trái',right:'Phải',loading:'Đang tải thế giới',failed:'Không thể tải thế giới. Hãy thử lại.',retry:'Tải lại thế giới',fpsReading:'FPS đo tại thiết bị',local:'Vị trí chỉ lưu trong phiên khám phá cục bộ; không gửi lên máy chủ.',classPreview:'Chọn mẫu nhân vật',berserker:'Cuồng chiến binh',ranger:'Cung thủ',elementalist:'Pháp sư nguyên tố'},
 en:{title:'Origin Sanctuary',subtitle:'Free exploration · no progression rewards',guest:'Explorer',guide:'Use WASD, arrow keys, or the direction buttons. Hold Shift or toggle Run to sprint.',run:'Run',stage:'Character playfield',settings:'Graphics & performance',fps:'FPS limit',auto:'Display rate',quality:'Quality',high:'High · effects',low:'Economy · Canvas',reduced:'Reduced motion',reset:'Return to spawn',map:'Map',health:'HP',mana:'Mana',preview:'Illustrative exploration HP / Mana; actual stats in the arena',level:'Level',gold:'Gold',exp:'EXP',weapon:'Visual weapon',sword:'Greatsword',bow:'Bow',staff:'Staff',skills:'Skills — use in training arena',slots:'Equipment slots',main:'Main hand',off:'Off hand',armor:'Armor',empty:'Not unlocked',up:'Up',down:'Down',left:'Left',right:'Right',loading:'Loading world',failed:'World could not start. Try again.',retry:'Reload world',fpsReading:'Measured device FPS',local:'Position stays in the local exploration session; it is not sent to the server.',classPreview:'Explorer class',berserker:'Berserker',ranger:'Ranger',elementalist:'Elementalist'}
} as const;
const initial:Telemetry={x:WORLD.spawn.x,y:WORLD.spawn.y,cameraX:400,cameraY:410,fps:0,moving:false,particles:0,renderer:'canvas',rain:0,lighting:'cycle',weather:'clear'};
const arrows:Record<Direction,string>={up:'↑',down:'↓',left:'←',right:'→'};
const validClass=(v:string):HeroClass=>v==='ranger'||v==='elementalist'?v:'berserker';
export function ExplorationPanel({locale,avatar}:{locale:Locale;avatar:Avatar|null}){
 const t=strings[locale];
 const [settings,setSettings]=useState(loadGraphicsSettings);
 const settingsRef=useRef(settings);
 function changeSettings(update:(previous:GraphicsSettings)=>GraphicsSettings){
  const previous=settingsRef.current,next=update(previous);
  if(next.fps===previous.fps&&next.quality===previous.quality&&next.reduced===previous.reduced)return;
  settingsRef.current=next;
  // Publish immediately, before the exploration scene is rebuilt by the effect.
  saveGraphicsSettings(next);
  setSettings(next);
 }
 const [atmosphere,setAtmosphere]=useState<Atmosphere>({light:'cycle',weather:'clear'});
 const atmosphereRef=useRef(atmosphere);atmosphereRef.current=atmosphere;
 const audioRef=useRef<AudioContext|null>(null);
 const [sound,setSound]=useState(false),[audioFailed,setAudioFailed]=useState(false);
 const vi=locale==='vi';
 function stopAmbience(){
  const ctx=audioRef.current;audioRef.current=null;
  if(ctx&&ctx.state!=='closed')void ctx.close().catch(()=>{});
 }
 async function toggleAmbience(){
  if(audioRef.current){stopAmbience();setSound(false);return;}
  setAudioFailed(false);
  let ctx:AudioContext|undefined;
  try{
   // Only a direct user gesture can start sound. Original quiet synthesized ambient chord.
   ctx=new AudioContext();audioRef.current=ctx;
   const master=ctx.createGain();master.gain.value=0.035;
   const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=440;
   master.connect(filter);filter.connect(ctx.destination);
   for(const [frequency,volume] of [[110,.6],[164.81,.22],[220,.12]]){
    const voice=ctx.createOscillator(),gain=ctx.createGain();
    voice.type='sine';voice.frequency.value=frequency;gain.gain.value=volume;
    voice.connect(gain);gain.connect(master);voice.start();
   }
   await ctx.resume();
   if(audioRef.current===ctx)setSound(true);
  }catch{
   if(ctx&&audioRef.current===ctx){stopAmbience();setSound(false);setAudioFailed(true);}
   else if(!ctx){setSound(false);setAudioFailed(true);}
  }
 }
 useEffect(()=>{
  const hidden=()=>{if(document.hidden){stopAmbience();setSound(false);}};
  document.addEventListener('visibilitychange',hidden);
  return()=>{document.removeEventListener('visibilitychange',hidden);stopAmbience();};
 },[]);
 const [previewClass,setPreviewClass]=useState<HeroClass>('berserker');
 const kind=avatar?validClass(avatar.class_id):previewClass;
 const [generation,setGeneration]=useState(0);
 const worldEpoch=useRef(0);
 const [status,setStatus]=useState<'loading'|'ready'|'unavailable'>('loading');
 const [telemetry,setTelemetry]=useState<Telemetry>(initial);
 const previousFrame=useRef(initial);
 const [active,setActive]=useState<Direction[]>([]);
 const host=useRef<HTMLDivElement>(null),stage=useRef<HTMLDivElement>(null);
 const position=useRef<Point>({...WORLD.spawn});
 const trial=useExplorationTrial();
 const visible=useRef(true);
 useEffect(()=>{
  const el=host.current;
  if(!el||typeof IntersectionObserver==='undefined')return;
  const observer=new IntersectionObserver(entries=>{visible.current=entries[0]?.isIntersecting??true;},{rootMargin:'100px'});
  observer.observe(el);return()=>observer.disconnect();
 },[]);
 const keys=useRef(new Map<string,Direction>()),pointers=useRef(new Map<number,Direction>());
 const input=useRef(new Set<Direction>());
 const facing=useRef(new InputFacing());
 const motionReset=useRef(0);
 const runToggle=useRef(false);
 const shiftKeys=useRef(new Set<string>());
 const [runSelected,setRunSelected]=useState(false);
 function sync(pressed=false){const next=new Set([...keys.current.values(),...pointers.current.values()]);if(sameMembers(input.current,next))return;input.current=next;facing.current.change(next,pressed);setActive([...next]);}
 function clear(){keys.current.clear();pointers.current.clear();shiftKeys.current.clear();motionReset.current++;sync();facing.current.reset();}
 function returnToSpawn(){
  clear();
  worldEpoch.current++;
  position.current={...WORLD.spawn};
  setStatus('loading');
  setGeneration(x=>x+1);
 }
 useEffect(()=>{saveGraphicsSettings(settingsRef.current);},[]);
 useEffect(()=>{
  const release=(e:globalThis.KeyboardEvent)=>{shiftKeys.current.delete(e.code);if(keys.current.delete(e.code))sync();};
  const hidden=()=>{if(document.hidden)clear();};
  window.addEventListener('keyup',release);window.addEventListener('blur',clear);document.addEventListener('visibilitychange',hidden);
  return()=>{window.removeEventListener('keyup',release);window.removeEventListener('blur',clear);document.removeEventListener('visibilitychange',hidden);};
 },[]);
 useEffect(()=>{
  const parent=host.current;if(!parent)return;
  clear();setStatus('loading');
  const epoch=worldEpoch.current;
  let disposed=false;let game:{destroy(removeCanvas:boolean):void}|undefined;
  // Isolate canvas nodes so asynchronous Phaser destruction cannot remove a replacement.
  const mount=document.createElement('div');mount.className='worldMount';parent.appendChild(mount);
  const timeout=window.setTimeout(()=>{if(!disposed)setStatus('unavailable');},12000);
  import('./genesis.ts').then(({mountGenesis})=>{
   if(disposed)return;
   game=mountGenesis(mount,{position:position.current,kind,settings,input:()=>input.current,facing:(dx,dy)=>facing.current.sample(dx,dy),motionReset:()=>motionReset.current,running:()=>runToggle.current||shiftKeys.current.size>0,atmosphere:()=>atmosphereRef.current,decorationsVisible:()=>visible.current&&!document.hidden,trialCheckpoint:(point,moving)=>disposed||epoch!==worldEpoch.current?undefined:trial.checkpoint(point,moving),onFrame:value=>{
    if(disposed||epoch!==worldEpoch.current)return;
    trial.tick();
    const previous=previousFrame.current;
    position.current={x:value.x,y:value.y};
    if(value.x===previous.x&&value.y===previous.y&&value.cameraX===previous.cameraX&&value.cameraY===previous.cameraY&&value.fps===previous.fps&&value.moving===previous.moving&&value.particles===previous.particles&&value.renderer===previous.renderer&&value.rain===previous.rain&&value.lighting===previous.lighting&&value.weather===previous.weather)return;
    previousFrame.current=value;
    setTelemetry(value);
   },onReady:()=>{if(!disposed){clearTimeout(timeout);setStatus('ready');}}});
  }).catch(()=>{if(!disposed){clearTimeout(timeout);setStatus('unavailable');}});
  return()=>{disposed=true;clearTimeout(timeout);game?.destroy(true);mount.remove();};
 },[kind,settings,generation]);
 function keyDown(e:KeyboardEvent<HTMLDivElement>){
  if(e.target!==stage.current)return;
  if(e.key==='Shift'){e.preventDefault();shiftKeys.current.add(e.code);return;}
  const direction=keyDirection(e.key);if(!direction)return;e.preventDefault();if(keys.current.get(e.code)===direction)return;keys.current.set(e.code,direction);sync(true);
 }
 function touchDown(e:PointerEvent<HTMLButtonElement>,direction:Direction){
  if(e.button!==0&&e.pointerType==='mouse')return;
  e.preventDefault();stage.current?.focus({preventScroll:true});e.currentTarget.setPointerCapture(e.pointerId);pointers.current.set(e.pointerId,direction);sync(true);
 }
 function touchEnd(e:PointerEvent<HTMLButtonElement>){if(pointers.current.delete(e.pointerId))sync();}
 const visualWeapon=kind==='berserker'?t.sword:kind==='ranger'?t.bow:t.staff;
 return <section className="exploration" aria-label={t.title}>
  <div className="worldHeader"><div><span className="eyebrow">01 / ORIGIN REALM</span><h2>{t.title}</h2><p>{t.subtitle}</p></div><span className="worldTag">EXPLORATION · LOCAL</span></div>
  <div className="worldLayout">
   <div className="playArea">
    <div className="worldStage" ref={stage} tabIndex={0} role="region" aria-label={t.stage} onKeyDown={keyDown} onBlur={clear} onPointerDown={()=>stage.current?.focus({preventScroll:true})}>
     <div className="scene" ref={host} data-scene={status} data-x={telemetry.x} data-y={telemetry.y} data-camera-x={telemetry.cameraX} data-camera-y={telemetry.cameraY} data-moving={String(telemetry.moving)} data-particles={telemetry.particles} data-renderer={telemetry.renderer} data-fps-limit={settings.fps} data-rain={telemetry.rain} data-lighting={telemetry.lighting} data-weather={telemetry.weather} aria-hidden="true"/>
     {status!=='ready'&&<div className="worldOverlay">{status==='loading'?t.loading:t.failed}{status==='unavailable'&&<button onClick={()=>setGeneration(x=>x+1)}>{t.retry}</button>}</div>}
     <div className="worldCompass" aria-hidden="true">✦ N</div>
    </div>
    <div className="controlDeck"><div className="dpad" role="group" aria-label={locale==='vi'?'Nút điều hướng':'Direction controls'}>{(['up','left','down','right'] as Direction[]).map(d=><button key={d} className={'direction '+d} aria-label={t[d]} aria-pressed={active.includes(d)} onPointerDown={e=>touchDown(e,d)} onPointerUp={touchEnd} onPointerCancel={touchEnd} onLostPointerCapture={touchEnd} onKeyDown={e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();keys.current.set(e.code,d);sync(true);}}} onBlur={clear}>{arrows[d]}</button>)}</div><div className="controlText"><p>{t.guide}</p><button type="button" className="runToggle" aria-pressed={runSelected} onClick={()=>{runToggle.current=!runToggle.current;setRunSelected(runToggle.current);}}>{t.run}</button><button type="button" onClick={()=>{trial.cancel();returnToSpawn();}}>{t.reset}</button></div></div>
    <ExplorationTrialPanel controls={trial} locale={locale} ready={status==='ready'} onStart={()=>{
     trial.start();
     returnToSpawn();
     stage.current?.scrollIntoView({block:'nearest',behavior:'instant'});
     stage.current?.focus({preventScroll:true});
    }}/>
   </div>
   <aside className="worldSide">
    <div className="heroHud"><img className="heroPortrait" src={heroArtwork[kind]} alt="" decoding="async"/><span className="eyebrow">HERO / STATUS</span><strong>{avatar?.name||t.guest}</strong><span>{t[kind]} · {t.level} {avatar?.level??1}</span>
     <div className="hudBar hp" aria-label={t.health+' 100/100'}><span>{t.health} 100 / 100</span></div>
     <div className="hudBar mana" aria-label={t.mana+' 50/50'}><span>{t.mana} 50 / 50</span></div>
     <small>{t.preview}</small><div className="hudNumbers"><span>{t.exp} <b>{avatar?.exp??'0'}</b></span><span>{t.gold} <b>{avatar?.gold??'0'}</b></span></div>
    </div>
    <div className="mapCard"><strong>{t.map}</strong><svg viewBox="0 0 1600 1100" role="img" aria-label={t.map}><rect width="1600" height="1100" rx="40" fill="#254d49"/><path d="M800 0 V1100" stroke="#a9a88a" strokeWidth="80"/><ellipse cx="800" cy="330" rx="185" ry="140" fill="#7d9381"/>{obstacles.map((o,i)=><circle key={i} cx={o.x} cy={o.y} r={o.r} fill={o.kind==='tree'?'#173f38':'#a3d2cd'}/>)}<rect x={telemetry.cameraX} y={telemetry.cameraY} width={VIEW.width} height={VIEW.height} stroke="#f6dba3" strokeWidth="10" fill="none"/><TrialMapRoute trial={trial.trial}/><circle cx={telemetry.x} cy={telemetry.y} r="27" fill="#fff4bd" stroke="#172233" strokeWidth="8"/></svg><small data-testid="world-fps">{t.fpsReading}: {telemetry.fps||'—'} · {telemetry.renderer.toUpperCase()}</small></div>
    {!avatar&&<label className="worldField">{t.classPreview}<select aria-label={t.classPreview} value={previewClass} onChange={e=>setPreviewClass(validClass(e.target.value))}>{(['berserker','ranger','elementalist'] as const).map(c=><option key={c} value={c}>{t[c]}</option>)}</select></label>}
   </aside>
  </div>
  <div className="worldBottom"><div className="slotPanel"><span className="eyebrow">{t.skills}</span><div className="slotRow">{['1','2','3','4','R'].map(n=><span key={n} aria-label={t.empty+' '+n}>{n}<small>◇</small></span>)}</div></div><div className="slotPanel"><span className="eyebrow">{t.slots}</span><div className="slotRow gear"><span>{t.main}<small>{visualWeapon}</small></span><span>{t.off}<small>{t.empty}</small></span><span>{t.armor}<small>{t.empty}</small></span></div></div></div>
  <details className="worldSettings"><summary>{t.settings}</summary><div className="settingGrid"><label className="worldField">{t.fps}<select aria-label={t.fps} value={settings.fps} onChange={e=>changeSettings(s=>parseSettings({...s,fps:Number(e.target.value)}))}><option value="30">30 FPS</option><option value="60">60 FPS</option><option value="120">120 FPS</option><option value="0">{t.auto}</option></select></label><label className="worldField">{t.quality}<select aria-label={t.quality} value={settings.quality} onChange={e=>changeSettings(s=>parseSettings({...s,quality:e.target.value}))}><option value="high">{t.high}</option><option value="low">{t.low}</option></select></label><label className="motionToggle"><input type="checkbox" checked={settings.reduced} onChange={e=>changeSettings(s=>({...s,reduced:e.target.checked}))}/>{t.reduced}</label></div></details>
  <details className="worldSettings"><summary>{vi?'Không khí thế giới':'World atmosphere'}</summary>
   <div className="settingGrid">
    <label className="worldField">{vi?'Ánh sáng':'Lighting'}<select aria-label={vi?'Ánh sáng':'Lighting'} value={atmosphere.light} onChange={e=>{const value=e.target.value;setAtmosphere(a=>({...a,light:value==='day'||value==='night'?value:'cycle'}));}}>
     <option value="cycle">{vi?'Chu kỳ ngày đêm':'Day/night cycle'}</option><option value="day">{vi?'Ban ngày':'Day'}</option><option value="night">{vi?'Ban đêm':'Night'}</option>
    </select></label>
    <label className="worldField">{vi?'Thời tiết':'Weather'}<select aria-label={vi?'Thời tiết':'Weather'} value={atmosphere.weather} onChange={e=>{const value=e.target.value;setAtmosphere(a=>({...a,weather:value==='mist'||value==='rain'?value:'clear'}));}}>
     <option value="clear">{vi?'Quang đãng':'Clear'}</option><option value="mist">{vi?'Sương mù':'Mist'}</option><option value="rain">{vi?'Mưa':'Rain'}</option>
    </select></label>
    <button type="button" aria-pressed={sound} onClick={()=>void toggleAmbience()}>{sound?(vi?'Tắt âm nền':'Mute ambience'):(vi?'Bật âm nền':'Enable ambience')}</button>
   </div>
   <p className="localNotice">{vi?'Hiệu ứng cục bộ, không ảnh hưởng chiến đấu. Chế độ tiết kiệm và giảm chuyển động bỏ hạt mưa động. Âm nền mặc định tắt.':'Local visual effects only. Economy and reduced-motion modes omit animated rain. Ambience is off by default.'}</p>
   {audioFailed&&<p className="accountError" role="status">{vi?'Thiết bị không hỗ trợ âm nền.':'Ambience is unavailable on this device.'}</p>}
  </details>
  <p className="localNotice">{t.local}</p>
 </section>;
}
