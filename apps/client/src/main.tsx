import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { project, messages, type Locale } from '../../../packages/shared/src/config.ts';
import './style.css';
import { AccountPanel } from './account.tsx';
function App(){
 const [locale,setLocale]=useState<Locale>('vi'); const [status,setStatus]=useState<'checking'|'online'|'offline'>('checking'); const [attempt,setAttempt]=useState(0);
 const host=useRef<HTMLDivElement>(null); const t=messages[locale];
 const [sceneStatus,setSceneStatus]=useState<'loading'|'ready'|'unavailable'>('loading');
 useEffect(()=>{document.documentElement.lang=locale;},[locale]);
 useEffect(()=>{
   const parent=host.current; if(!parent)return;
   let disposed=false; let game: {destroy(removeCanvas:boolean):void}|undefined;
   import('./genesis.ts').then(({mountGenesis})=>{
     if(disposed)return;
     game=mountGenesis(parent,()=>{if(!disposed)setSceneStatus('ready');});
   }).catch(()=>{if(!disposed)setSceneStatus('unavailable');});
   return()=>{disposed=true;game?.destroy(true);};
 },[]);
 useEffect(()=>{const controller=new AbortController(); setStatus('checking'); const timeout=setTimeout(()=>controller.abort(),5000); let active=true; const base=(import.meta.env.VITE_API_URL || 'http://localhost:3001').replace(/\/$/,''); fetch(base+'/health',{signal:controller.signal}).then(async r=>{if(!r.ok)throw Error('HTTP');const data=await r.json(); if(data.status!=='ok'||data.service!=='eternal-rank')throw Error('Unexpected API'); if(active)setStatus('online');}).catch(()=>{if(active)setStatus('offline');}).finally(()=>clearTimeout(timeout));return()=>{active=false;clearTimeout(timeout);controller.abort();};},[attempt]);
 return <main><header><div className="brand"><span className="mark">✦</span><div>ETERNAL RANK<small>MTUNZ · INFINITY PROJECT</small></div></div><div className="lang"><button aria-pressed={locale==='vi'} onClick={()=>setLocale('vi')}>VI</button><button aria-pressed={locale==='en'} onClick={()=>setLocale('en')}>EN</button></div></header><section className="hero"><div className="scene" ref={host} data-scene={sceneStatus} aria-hidden="true"/><div className="heroText"><p>GENESIS / v{project.version}</p><h1>{t.heading}</h1><p>{t.sub}</p></div></section>{sceneStatus==='unavailable'&&<p role="alert">{t.sceneUnavailable}</p>}<p className="notice">{t.preview}</p><section className="panel"><div><h2>{t.phase}</h2><p>{t.invite}</p></div><div className="health"><span className={'dot '+status}/><span role="status">{t.status}: {t[status]}</span><button onClick={()=>setAttempt(x=>x+1)}>{t.retry}</button></div></section><AccountPanel locale={locale}/><h2>{t.next}</h2><div className="modules">{t.modules.map((m,i)=><div key={i}><span>{['✦','⚔','◇','◈','♜','◎','♛','▤'][i]}</span>{m}</div>)}</div><footer>ETERNAL RANK · v{project.version} · Anime Fantasy</footer></main>;
}
createRoot(document.getElementById('root')!).render(<App/>);
