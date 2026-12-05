import brandLogo from './art/eternal-rank-logo.webp?no-inline';
import React, { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { project, messages, type Locale } from '../../../packages/shared/src/config.ts';
import './style.css';
import { AccountPanel } from './account.tsx';
import { ExplorationPanel, type Avatar } from './exploration-panel.tsx';
import {CombatPanel} from './combat-panel.tsx';
import {SpatialPanel,RewardArena} from './spatial-panel.tsx';
import {ProgressionPanel} from './progression-panel.tsx';
import {SeasonPanel} from './season-panel.tsx';
import {LeaderboardPanel} from './leaderboard-panel.tsx';
import {MarketplacePanel} from './marketplace-panel.tsx';
import {PvpPanel} from './pvp-panel.tsx';
import {QuestPanel} from './quest-panel.tsx';
import {EconomyPanel} from './economy-panel.tsx';
function App(){
 const [locale,setLocale]=useState<Locale>('vi'); const [status,setStatus]=useState<'checking'|'online'|'offline'>('checking'); const [attempt,setAttempt]=useState(0);
 const t=messages[locale];const [avatar,setAvatar]=useState<Avatar|null>(null);const [progressRefresh,setProgressRefresh]=useState(0),[accountRefresh,setAccountRefresh]=useState(0);
 const syncAccount=useCallback(()=>{setAccountRefresh(v=>v+1);setProgressRefresh(v=>v+1);},[]);
 useEffect(()=>{document.documentElement.lang=locale;},[locale]);
 useEffect(()=>{const controller=new AbortController(); setStatus('checking'); const timeout=setTimeout(()=>controller.abort(),5000); let active=true; const base=(import.meta.env.VITE_API_URL || 'http://localhost:3001').replace(/\/$/,''); fetch(base+'/health',{signal:controller.signal}).then(async r=>{if(!r.ok)throw Error('HTTP');const data=await r.json(); if(data.status!=='ok'||data.service!=='eternal-rank')throw Error('Unexpected API'); if(active)setStatus('online');}).catch(()=>{if(active)setStatus('offline');}).finally(()=>clearTimeout(timeout));return()=>{active=false;clearTimeout(timeout);controller.abort();};},[attempt]);
 return <main><header><div className="brand"><img className="brandLogo" src={brandLogo} width={44} height={44} alt=""/><div>{project.name}<small>MTUNZ · INFINITY PROJECT</small></div></div><div className="lang"><button aria-pressed={locale==='vi'} onClick={()=>setLocale('vi')}>VI</button><button aria-pressed={locale==='en'} onClick={()=>setLocale('en')}>EN</button></div></header><section className="hero introHero"><div className="heroText"><p>{t.release} · v{project.version}</p><h1>{t.heading}</h1><p>{t.sub}</p></div></section><p className="notice">{t.preview}</p><section className="panel"><div><h2>{t.phase}</h2><p>{t.invite}</p></div><div className="health"><span className={'dot '+status}/><span role="status">{t.status}: {t[status]}</span><button onClick={()=>setAttempt(x=>x+1)}>{t.retry}</button></div></section><ExplorationPanel locale={locale} avatar={avatar}/><AccountPanel locale={locale} onCharacter={setAvatar} onSync={syncAccount} refresh={accountRefresh}/>{avatar&&<><CombatPanel key={avatar.id} locale={locale} characterName={avatar.name}/><SpatialPanel key={'map-'+avatar.id} locale={locale}/><RewardArena key={'hunt-'+avatar.id} locale={locale} refresh={accountRefresh} onReward={()=>{setProgressRefresh(v=>v+1);setAccountRefresh(v=>v+1);}}/><ProgressionPanel key={'progress-'+avatar.id} locale={locale} refresh={progressRefresh} onChange={()=>setAccountRefresh(v=>v+1)}/><EconomyPanel key={'economy-'+avatar.id} characterId={avatar.id} locale={locale} refresh={accountRefresh} onChange={()=>{setProgressRefresh(v=>v+1);setAccountRefresh(v=>v+1);}}/><QuestPanel key={'quests-'+avatar.id} locale={locale} refresh={accountRefresh} onChange={()=>{setProgressRefresh(v=>v+1);setAccountRefresh(v=>v+1);}}/><PvpPanel key={'pvp-'+avatar.id} locale={locale} characterId={avatar.id}/><MarketplacePanel key={'market-'+avatar.id} locale={locale} characterId={avatar.id} refresh={accountRefresh} onChange={()=>{setProgressRefresh(v=>v+1);setAccountRefresh(v=>v+1);}}/><LeaderboardPanel key={'ranking-'+avatar.id} locale={locale} characterId={avatar.id}/><SeasonPanel key={'season-'+avatar.id} locale={locale} characterId={avatar.id} name={avatar.name}/></>}<h2>{t.next}</h2><div className="modules">{t.modules.map((m,i)=><div key={i}><span>{['✦','⚔','◇','◈','♜','◎','♛','▤'][i]}</span>{m}</div>)}</div><footer>{project.name} · v{project.version} · Anime Fantasy</footer></main>;
}
createRoot(document.getElementById('root')!).render(<App/>);
