import {lazy,Suspense,useCallback,useEffect,useRef,useState,type ReactNode} from 'react';
import {project,messages,type Locale} from '../../../packages/shared/src/config.ts';
import {WORLD,parseSettings,type HeroClass,type Point} from '../../../packages/game-core/src/exploration.ts';
import {AccountPanel} from './account.tsx';
import type {Avatar} from './exploration-panel.tsx';
import {loadGraphicsSettings,saveGraphicsSettings} from './graphics-settings.ts';
import {heroArtwork} from './scene-materials.ts';
import {UnifiedWorldSurface} from './unified-world-surface.tsx';
import type {WorldWindow} from './world-landmarks.ts';
import './unified-game.css';
const Battle=lazy(()=>import('./spatial-panel.tsx').then(m=>({default:m.WorldBattle})));
const Progress=lazy(()=>import('./progression-panel.tsx').then(m=>({default:m.ProgressionPanel})));
const Inventory=lazy(()=>import('./economy-panel.tsx').then(m=>({default:m.EconomyPanel})));
const Journal=lazy(()=>import('./quest-panel.tsx').then(m=>({default:m.QuestPanel})));
const Market=lazy(()=>import('./marketplace-panel.tsx').then(m=>({default:m.MarketplacePanel})));
const Rank=lazy(()=>import('./leaderboard-panel.tsx').then(m=>({default:m.LeaderboardPanel})));
const Pvp=lazy(()=>import('./pvp-panel.tsx').then(m=>({default:m.PvpPanel})));
const Season=lazy(()=>import('./season-panel.tsx').then(m=>({default:m.SeasonPanel})));
const copy={vi:{account:'Tài khoản',character:'Nhân vật',journal:'Nhiệm vụ',inventory:'Túi đồ & Shop',market:'Giao dịch',rank:'Xếp hạng',pvp:'PvP',season:'Mùa giải',settings:'Cài đặt',travel:'Cổng phiêu lưu',close:'Đóng',enter:'Đi vào vùng săn quái / phó bản',desc:'Chuyển tới bản đồ chiến đấu riêng. Phần thưởng do máy chủ xác nhận.',fullscreen:'Toàn màn hình',fps:'Giới hạn FPS',quality:'Chất lượng',reduced:'Giảm chuyển động',loading:'Đang tải…',sanctuary:'Thánh địa Khởi Nguyên',level:'Cấp',high:'Cao',low:'Tiết kiệm',auto:'Tự động',fullscreenError:'Không thể bật toàn màn hình trên thiết bị này.'},en:{account:'Account',character:'Character',journal:'Quests',inventory:'Inventory & Shop',market:'Trade',rank:'Rankings',pvp:'PvP',season:'Season',settings:'Settings',travel:'Adventure gate',close:'Close',enter:'Enter hunt / dungeon zone',desc:'Travel to a separate combat map. Rewards are verified by the server.',fullscreen:'Fullscreen',fps:'FPS limit',quality:'Quality',reduced:'Reduced motion',loading:'Loading…',sanctuary:'Origin Sanctuary',level:'Level',high:'High',low:'Economy',auto:'Auto',fullscreenError:'Fullscreen is unavailable on this device.'}} as const;
function Window({open,title,onClose,locked=false,children}:{open:boolean;title:string;onClose:()=>void;locked?:boolean;children:ReactNode}){
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const el=dialog.current;if(!el)return;if(open&&!el.open)el.showModal();else if(!open&&el.open)el.close();},[open]);
 return <dialog ref={dialog} className="ugwWindow" aria-label={title} onCancel={e=>{e.preventDefault();if(!locked)onClose();}}>
  <div className="ugwWindowHead"><h2>{title}</h2>{!locked&&<button type="button" aria-label={title+' · Close'} onClick={onClose}>×</button>}</div>
  <div className="ugwWindowBody">{children}</div>
 </dialog>;
}
export function UnifiedGame(){
 const [battleMode,setBattleMode]=useState<'hunt'|'dungeon'|'tower'>('hunt');
 const interactive=import.meta.env.VITE_ER_UNIFIED_WORLD==='1'&&import.meta.env.VITE_ER_OPEN_WORLD_COMBAT==='1'&&import.meta.env.VITE_ER_INTERACTIVE_WORLD==='1';
 const [locale,setLocale]=useState<Locale>('vi'),[avatar,setAvatar]=useState<Avatar|null>(null),[panel,setPanel]=useState<WorldWindow|null>('account'),[zone,setZone]=useState<'sanctuary'|'battle'>('sanctuary'),[settings,setSettings]=useState(loadGraphicsSettings),[refresh,setRefresh]=useState(0),[status,setStatus]=useState<'checking'|'online'|'offline'>('checking'),[attempt,setAttempt]=useState(0),[fullscreenError,setFullscreenError]=useState(false);
 const root=useRef<HTMLElement>(null),position=useRef<Point>({...WORLD.spawn}),identity=useRef<string|null>(null);
 const t=copy[locale],m=messages[locale];
 const sync=useCallback(()=>setRefresh(n=>n+1),[]);
 const onCharacter=useCallback((next:Avatar|null)=>{
  const id=next?.id??null;
  if(identity.current!==id){identity.current=id;position.current={...WORLD.spawn};setZone('sanctuary');setPanel(id?null:'account');}
  setAvatar(next);
 },[]);
 const close=()=>setPanel(null);
 useEffect(()=>{document.documentElement.lang=locale;},[locale]);
 useEffect(()=>{const controller=new AbortController();let live=true;setStatus('checking');const timeout=window.setTimeout(()=>controller.abort(),5000);const base=(import.meta.env.VITE_API_URL||'http://localhost:3001').replace(/\/$/,'');
  fetch(base+'/health',{signal:controller.signal}).then(async r=>{const data=await r.json();if(!r.ok||data.status!=='ok'||data.service!=='eternal-rank')throw Error('API');if(live)setStatus('online');}).catch(()=>{if(live)setStatus('offline');}).finally(()=>clearTimeout(timeout));return()=>{live=false;clearTimeout(timeout);controller.abort();};
 },[attempt]);
 const kind:HeroClass=avatar?.class_id==='ranger'||avatar?.class_id==='elementalist'?avatar.class_id:'berserker';
 function changeSettings(next:typeof settings){saveGraphicsSettings(next);setSettings(next);}
 async function fullscreen(){try{if(document.fullscreenElement)await document.exitFullscreen();else if(root.current?.requestFullscreen)await root.current.requestFullscreen();else throw Error('unsupported');setFullscreenError(false);}catch{setFullscreenError(true);}}
 const menu=['character','journal','inventory','market','rank','pvp','season','settings','account'] as const;
 return <main ref={root} className="ugwRoot" data-unified-world="true">
  {!avatar?<div className="ugwLoginBackdrop"><h1>{project.name}</h1></div>:zone==='sanctuary'?<>
   <UnifiedWorldSurface key={avatar.id} locale={locale} kind={kind} settings={settings} position={position} blocked={panel!==null} onInteract={setPanel}/>
   <div className="ugwIdentity"><img src={heroArtwork[kind]} alt=""/><div><strong>{avatar.name}</strong><span>{t.level} {avatar.level} · {avatar.gold} Gold</span><small>{avatar.exp} EXP</small></div></div>
   <div className="ugwZoneLabel"><span className="ugwSanctuaryName">{t.sanctuary}</span><span className="ugwWildsName">{locale==='vi'?'Vùng Hoang Dã':'The Wilds'}</span><span className="ugwDungeonName">{locale==='vi'?'Hang Rêu Cổ':'Moss Cavern'}</span></div>
   <nav className="ugwMenu" aria-label={locale==='vi'?'HUD trong game':'In-game HUD'}>{menu.map(id=><button key={id} type="button" onClick={()=>setPanel(id)}>{t[id]}</button>)}</nav>
  </>:<Suspense fallback={<div className="worldOverlay">{t.loading}</div>}><Battle key={avatar.id} initialMode={battleMode} locale={locale} refresh={refresh} onReward={sync} onExit={()=>setZone('sanctuary')}/></Suspense>}
  <div className="ugwSystem"><span role="status"><i className={'dot '+status}/>{m[status]}</span><button onClick={()=>setAttempt(n=>n+1)} aria-label={m.retry}>↻</button><button onClick={()=>void fullscreen()}>{t.fullscreen}</button></div>
  {fullscreenError&&<p className="ugwSystemError" role="status">{t.fullscreenError}</p>}
  <Window open={!avatar||panel==='account'} locked={!avatar} title={t.account} onClose={close}>
   <div className="ugwLanguages"><button aria-pressed={locale==='vi'} onClick={()=>setLocale('vi')}>VI</button><button aria-pressed={locale==='en'} onClick={()=>setLocale('en')}>EN</button></div>
   <AccountPanel locale={locale} onCharacter={onCharacter} onSync={sync} refresh={refresh}/>
  </Window>
  {avatar&&panel&&panel!=='account'&&<Window open title={t[panel]} onClose={close}><Suspense fallback={<p>{t.loading}</p>}>
   {panel==='character'&&<Progress locale={locale} refresh={refresh} onChange={sync}/>}
   {panel==='journal'&&<Journal locale={locale} refresh={refresh} onChange={sync} initialOpen/>}
   {panel==='inventory'&&<Inventory locale={locale} characterId={avatar.id} refresh={refresh} onChange={sync} initialOpen/>}
   {panel==='market'&&<Market locale={locale} characterId={avatar.id} refresh={refresh} onChange={sync} initialOpen/>}
   {panel==='rank'&&<Rank locale={locale} characterId={avatar.id} initialOpen/>}
   {panel==='pvp'&&<Pvp locale={locale} characterId={avatar.id} initialOpen/>}
   {panel==='season'&&<Season locale={locale} characterId={avatar.id} name={avatar.name} initialOpen/>}
   {panel==='travel'&&<div className="ugwTravel">{interactive&&<p>{locale==='vi'?'Đi bộ về phía nam để săn quái và gặp Vua Rêu thử nghiệm. Không nhận tài sản vĩnh viễn tại vùng hoang dã. Phó bản chính thức bên dưới vẫn sử dụng trận đấu riêng có thưởng.':'Walk south to hunt and challenge the trial Moss King. Wilds rewards are not permanent. The official dungeon below still uses a separate rewarded encounter.'}</p>}<p>{t.desc}</p>{interactive?<><button onClick={close}>{locale==='vi'?'Tiếp tục khám phá thế giới':'Continue exploring the world'}</button>{(['hunt','dungeon','tower'] as const).map(mode=><button key={mode} onClick={()=>{setBattleMode(mode);setPanel(null);setZone('battle');}}>{locale==='vi'?({hunt:'Săn quái có thưởng',dungeon:'Boss & Phó bản',tower:'Tháp Vô Tận'} as const)[mode]:({hunt:'Rewarded hunt',dungeon:'Boss & Dungeon',tower:'Infinity Tower'} as const)[mode]}</button>)}</>:<button onClick={()=>{setBattleMode('hunt');setPanel(null);setZone('battle');}}>{t.enter}</button>}</div>}
   {panel==='settings'&&<div className="ugwSettings"><label>{t.fps}<select value={settings.fps} onChange={e=>changeSettings(parseSettings({...settings,fps:Number(e.target.value)}))}>{[30,60,120,0].map(n=><option key={n} value={n}>{n?n+' FPS':t.auto}</option>)}</select></label><label>{t.quality}<select value={settings.quality} onChange={e=>changeSettings(parseSettings({...settings,quality:e.target.value}))}><option value="high">{t.high}</option><option value="low">{t.low}</option></select></label><label><input type="checkbox" checked={settings.reduced} onChange={e=>changeSettings({...settings,reduced:e.target.checked})}/>{t.reduced}</label><div className="ugwLanguages"><button aria-pressed={locale==='vi'} onClick={()=>setLocale('vi')}>VI</button><button aria-pressed={locale==='en'} onClick={()=>setLocale('en')}>EN</button></div></div>}
  </Suspense></Window>}
 </main>;
}
