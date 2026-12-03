import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import Phaser from 'phaser';
import { project, messages, type Locale } from '../../../packages/shared/src/config.ts';
import './style.css';
class GenesisScene extends Phaser.Scene {
  create() {
    const g = this.add.graphics();
    g.fillGradientStyle(0x111a35,0x24244e,0x4c5e86,0x344b70,1).fillRect(0,0,800,360);
    g.fillStyle(0xffe2b1,1).fillCircle(603,93,43);
    g.fillStyle(0x686d9f,1).fillTriangle(0,282,180,72,345,282).fillTriangle(255,282,480,92,699,282);
    g.fillStyle(0x394a70,1).fillTriangle(0,330,140,180,340,330).fillTriangle(400,330,660,140,800,330);
    g.fillStyle(0x1c334a,1).fillRect(0,305,800,55);
    g.fillStyle(0x243e53,1).fillEllipse(400,318,700,80);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    for(let i=0;i<16;i++) {
      const x=(i*137+31)%800, y=(i*67+22)%280;
      const star=this.add.circle(x,y, i%3===0?2:1,0xfbe1bb,.7);
      if(!reduced) this.tweens.add({targets:star,y:y-12,alpha:.2,duration:1800+i*110,yoyo:true,repeat:-1});
    }
  }
}
function App(){
 const [locale,setLocale]=useState<Locale>('vi'); const [status,setStatus]=useState<'checking'|'online'|'offline'>('checking'); const [attempt,setAttempt]=useState(0);
 const host=useRef<HTMLDivElement>(null); const t=messages[locale];
 useEffect(()=>{document.documentElement.lang=locale;},[locale]);
 useEffect(()=>{if(!host.current)return; const game=new Phaser.Game({type:Phaser.AUTO,parent:host.current,width:800,height:360,backgroundColor:'#11182b',scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},scene:GenesisScene});return()=>game.destroy(true);},[]);
 useEffect(()=>{const controller=new AbortController(); setStatus('checking'); const timeout=setTimeout(()=>controller.abort(),5000); let active=true; const base=(import.meta.env.VITE_API_URL || 'http://localhost:3001').replace(/\/$/,''); fetch(base+'/health',{signal:controller.signal}).then(async r=>{if(!r.ok)throw Error('HTTP');const data=await r.json(); if(data.status!=='ok'||data.service!=='eternal-rank')throw Error('Unexpected API'); if(active)setStatus('online');}).catch(()=>{if(active)setStatus('offline');}).finally(()=>clearTimeout(timeout));return()=>{active=false;clearTimeout(timeout);controller.abort();};},[attempt]);
 return <main><header><div className="brand"><span className="mark">✦</span><div>ETERNAL RANK<small>MTUNZ · INFINITY PROJECT</small></div></div><div className="lang"><button aria-pressed={locale==='vi'} onClick={()=>setLocale('vi')}>VI</button><button aria-pressed={locale==='en'} onClick={()=>setLocale('en')}>EN</button></div></header><section className="hero"><div className="scene" ref={host} aria-hidden="true"/><div className="heroText"><p>GENESIS / v{project.version}</p><h1>{t.heading}</h1><p>{t.sub}</p></div></section><p className="notice">{t.preview}</p><section className="panel"><div><h2>{t.phase}</h2><p>{t.invite}</p></div><div className="health"><span className={'dot '+status}/><span role="status">{t.status}: {t[status]}</span><button onClick={()=>setAttempt(x=>x+1)}>{t.retry}</button></div></section><h2>{t.next}</h2><div className="modules">{t.modules.map((m,i)=><div key={i}><span>{['✦','⚔','◇','◈','♜','◎','♛','▤'][i]}</span>{m}</div>)}</div><footer>ETERNAL RANK · v{project.version} · Anime Fantasy</footer></main>;
}
createRoot(document.getElementById('root')!).render(<App/>);
