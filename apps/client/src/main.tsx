import brandLogo from './art/eternal-rank-logo.webp?no-inline';
import React, { lazy, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { project, messages, type Locale } from '../../../packages/shared/src/config.ts';
import './style.css';
import './game-layout.css';
import { AccountPanel } from './account.tsx';
import { ExplorationPanel, type Avatar } from './exploration-panel.tsx';
import {UnifiedGame} from './unified-game.tsx';
import {DeferredPanel} from './deferred-panel.tsx';
const CombatPanel=lazy(()=>import('./combat-panel.tsx').then(module=>({default:module.CombatPanel})));
const SpatialPanel=lazy(()=>import('./spatial-panel.tsx').then(module=>({default:module.SpatialPanel})));
const RewardArena=lazy(()=>import('./spatial-panel.tsx').then(module=>({default:module.RewardArena})));
const ProgressionPanel=lazy(()=>import('./progression-panel.tsx').then(module=>({default:module.ProgressionPanel})));
const SeasonPanel=lazy(()=>import('./season-panel.tsx').then(module=>({default:module.SeasonPanel})));
const LeaderboardPanel=lazy(()=>import('./leaderboard-panel.tsx').then(module=>({default:module.LeaderboardPanel})));
const MarketplacePanel=lazy(()=>import('./marketplace-panel.tsx').then(module=>({default:module.MarketplacePanel})));
const PvpPanel=lazy(()=>import('./pvp-panel.tsx').then(module=>({default:module.PvpPanel})));
const QuestPanel=lazy(()=>import('./quest-panel.tsx').then(module=>({default:module.QuestPanel})));
const EconomyPanel=lazy(()=>import('./economy-panel.tsx').then(module=>({default:module.EconomyPanel})));

const layout = {
 vi: {
  navigation: 'Điều hướng game', account: 'Tài khoản', enter: 'Vào cổng mạo hiểm',
  explore: 'Khám phá', continue: 'Tiếp tục', welcome: 'Chào mừng trở lại', level: 'Cấp',
  intro: 'Khám phá Thánh địa Khởi Nguyên, xây dựng nhân vật và tranh hạng cùng hội chơi.',
  invite: 'Đăng ký bằng mã mời', activity: 'Hoạt động', adventure: 'Phiêu lưu', growth: 'Tiến trình',
  trade: 'Giao dịch', compete: 'Tranh hạng', language: 'Ngôn ngữ',
 },
 en: {
  navigation: 'Game navigation', account: 'Account', enter: 'Open the adventure gate',
  explore: 'Explore', continue: 'Continue', welcome: 'Welcome back', level: 'Level',
  intro: 'Explore the Origin Sanctuary, build your character and compete with your party.',
  invite: 'Registration by invitation', activity: 'Activities', adventure: 'Adventure', growth: 'Progression',
  trade: 'Trading', compete: 'Competition', language: 'Language',
 },
} as const;

function App() {
 const [locale, setLocale] = useState<Locale>('vi');
 const [status, setStatus] = useState<'checking' | 'online' | 'offline'>('checking');
 const [attempt, setAttempt] = useState(0);
 const [avatar, setAvatar] = useState<Avatar | null>(null);
 const [progressRefresh, setProgressRefresh] = useState(0);
 const [accountRefresh, setAccountRefresh] = useState(0);
 const t = messages[locale];
 const copy = layout[locale];

 const syncAccount = useCallback(() => {
  setAccountRefresh(value => value + 1);
  setProgressRefresh(value => value + 1);
 }, []);

 useEffect(() => { document.documentElement.lang = locale; }, [locale]);
 useEffect(() => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  let active = true;
  const base = (import.meta.env.VITE_API_URL || 'http://localhost:3001').replace(/\/$/, '');
  setStatus('checking');
  fetch(base + '/health', {signal: controller.signal})
   .then(async response => {
    if (!response.ok) throw Error('HTTP');
    const data = await response.json();
    if (data.status !== 'ok' || data.service !== 'eternal-rank') throw Error('Unexpected API');
    if (active) setStatus('online');
   })
   .catch(() => { if (active) setStatus('offline'); })
   .finally(() => clearTimeout(timeout));
  return () => { active = false; clearTimeout(timeout); controller.abort(); };
 }, [attempt]);

 return (
  <main id="top" className="gameShell">
   <header className="gameMasthead">
    <a className="brand gameBrand" href="#top">
     <img className="brandLogo" src={brandLogo} width={44} height={44} alt="" />
     <span>{project.name}<small>MTUNZ · INFINITY PROJECT</small></span>
    </a>
    <nav className="mastheadLinks" aria-label={copy.navigation}>
     <a href="#world">{copy.explore}</a>
     <a href="#account">{copy.account}</a>
    </nav>
    <div className="mastheadTools">
     <div className="gameStatus">
      <span className={'dot ' + status} aria-hidden="true" />
      <span role="status" title={t.status}>{t[status]}</span>
      <button type="button" aria-label={t.retry} title={t.retry} onClick={() => setAttempt(value => value + 1)}>
       {status === 'offline' ? t.retry : <span aria-hidden="true">↻</span>}
      </button>
     </div>
     <div className="lang gameLanguages" role="group" aria-label={copy.language}>
      <button type="button" aria-pressed={locale === 'vi'} onClick={() => setLocale('vi')}>VI</button>
      <button type="button" aria-pressed={locale === 'en'} onClick={() => setLocale('en')}>EN</button>
     </div>
    </div>
   </header>

   <div className={avatar ? 'gameEntry hasAvatar' : 'gameEntry'}>
    <section className="gameCover" aria-labelledby="game-heading">
     <div className="gameCoverCopy">
      <p className="gameCoverLabel">{avatar ? copy.welcome : copy.invite}</p>
      <h1 id="game-heading">{avatar?.name ?? t.heading}</h1>
      <p>{avatar ? copy.level + ' ' + avatar.level : copy.intro}</p>
      <div className="gameCoverActions">
       <a className="gamePrimary" href={avatar ? '#world' : '#account'}>{avatar ? copy.continue : copy.enter}</a>
       {!avatar && <a className="gameSecondary" href="#world">{copy.explore} <span aria-hidden="true">↓</span></a>}
      </div>
     </div>
    </section>
    <div className="gameAccount" id="account" tabIndex={-1}>
     <AccountPanel locale={locale} onCharacter={setAvatar} onSync={syncAccount} refresh={accountRefresh} />
    </div>
   </div>

   {avatar && <nav className="gameActivityNav" aria-label={copy.activity}>
    <a href="#world">{copy.adventure}</a>
    <a href="#progress">{copy.growth}</a>
    <a href="#trade">{copy.trade}</a>
    <a href="#competition">{copy.compete}</a>
   </nav>}

   <div className="gameGroup" id="world" tabIndex={-1}>
    <ExplorationPanel locale={locale} avatar={avatar} />
    {avatar && <>
     <DeferredPanel key={avatar.id} locale={locale}><CombatPanel locale={locale} characterName={avatar.name} /></DeferredPanel>
     <DeferredPanel key={'map-' + avatar.id} locale={locale}><SpatialPanel locale={locale} /></DeferredPanel>
     <DeferredPanel key={'hunt-' + avatar.id} locale={locale}><RewardArena locale={locale} refresh={accountRefresh} onReward={syncAccount} /></DeferredPanel>
    </>}
   </div>
   {avatar && <>
    <section className="gameGroup" id="progress" aria-labelledby="progress-heading" tabIndex={-1}>
     <h2 id="progress-heading" className="gameGroupTitle">{copy.growth}</h2>
     <DeferredPanel key={'progress-' + avatar.id} locale={locale}><ProgressionPanel locale={locale} refresh={progressRefresh} onChange={() => setAccountRefresh(value => value + 1)} /></DeferredPanel>
     <DeferredPanel key={'quests-' + avatar.id} locale={locale}><QuestPanel locale={locale} refresh={accountRefresh} onChange={syncAccount} /></DeferredPanel>
    </section>
    <section className="gameGroup" id="trade" aria-labelledby="trade-heading" tabIndex={-1}>
     <h2 id="trade-heading" className="gameGroupTitle">{copy.trade}</h2>
     <DeferredPanel key={'economy-' + avatar.id} locale={locale}><EconomyPanel characterId={avatar.id} locale={locale} refresh={accountRefresh} onChange={syncAccount} /></DeferredPanel>
     <DeferredPanel key={'market-' + avatar.id} locale={locale}><MarketplacePanel locale={locale} characterId={avatar.id} refresh={accountRefresh} onChange={syncAccount} /></DeferredPanel>
    </section>
    <section className="gameGroup" id="competition" aria-labelledby="competition-heading" tabIndex={-1}>
     <h2 id="competition-heading" className="gameGroupTitle">{copy.compete}</h2>
     <DeferredPanel key={'pvp-' + avatar.id} locale={locale}><PvpPanel locale={locale} characterId={avatar.id} /></DeferredPanel>
     <DeferredPanel key={'ranking-' + avatar.id} locale={locale}><LeaderboardPanel locale={locale} characterId={avatar.id} /></DeferredPanel>
     <DeferredPanel key={'season-' + avatar.id} locale={locale}><SeasonPanel locale={locale} characterId={avatar.id} name={avatar.name} /></DeferredPanel>
    </section>
   </>}
   <footer className="gameFooter">{project.name} <span>{t.release} · v{project.version}</span></footer>
  </main>
 );
}

// Keep the legacy regression surface available only in an explicitly local browser.
const legacy=['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&new URLSearchParams(location.search).get('er-legacy')==='1';
createRoot(document.getElementById('root')!).render(legacy?<App />:<UnifiedGame />);
