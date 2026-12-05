import type {ActiveState,ActiveEvent} from '../../../packages/game-core/src/active-combat.ts';
import {useState,type ReactNode} from 'react';
import {heroArtwork,opponentArtwork,weaponArtwork,weaponDisplay} from './scene-materials.ts';
import {effectArtwork,techniques} from './spell-art.ts';
import arenaBackdrop from './art/training-cloister.webp';
import type {WeaponId} from '../../../packages/game-core/src/combat.ts';
import {PaintedHeroArms,paintedGrip,useStrikeAge} from './painted-hero-arms.tsx';
export const weaponEffects:Record<WeaponId,string>={sword:'arc',greatsword:'cleave',dagger:'double',spear:'thrust',bow:'arrow',crossbow:'bolt',staff:'orb',spellblade:'rune'};
const colors:Record<WeaponId,string>={sword:'#e9f2ff',greatsword:'#ffb86c',dagger:'#f9efbb',spear:'#99efe0',bow:'#c1ef9e',crossbow:'#f1c692',staff:'#9edbff',spellblade:'#e2b3ff'};
function Effect({weapon,x,skill}:{weapon:WeaponId;x:number;skill:boolean}){
 const c=colors[weapon];const strokeWidth=skill?9:5;
 switch(weapon){
 case 'sword':return <path className="combatSweep" d={`M ${x-34} 111 Q ${x+48} 52 ${x+18} 154`} fill="none" stroke={c} strokeWidth={strokeWidth} strokeLinecap="round"/>;
 case 'greatsword':return <g className="combatSweep"><path d={`M ${x-65} 155 Q ${x+25} 20 ${x+65} 120`} stroke={c} strokeWidth={strokeWidth+9} fill="none" strokeLinecap="round"/><path d={`M ${x-48} 166 H ${x+48}`} stroke="#ffdfaa" strokeWidth="3"/></g>;
 case 'dagger':return <g className="combatSweep" stroke={c} strokeWidth={strokeWidth} strokeLinecap="round"><path d={`M ${x-26} 90 l 50 55 M ${x+22} 87 l -45 61`}/></g>;
 case 'spear':return <path className="combatShot" d={`M 88 124 H ${x+28} l -22 -13 m 22 13 l -22 13`} stroke={c} strokeWidth={strokeWidth} fill="none" strokeLinecap="round"/>;
 case 'bow':return <g className="combatShot" stroke={c} strokeWidth="3"><path d={`M 96 115 Q ${(x+96)/2} 55 ${x} 116`} fill="none" strokeDasharray="5 6"/><path d={`M ${x-28} 116 h 38 l -9 -6 m 9 6 l -9 6`} fill="none"/></g>;
 case 'crossbow':return <g className="combatShot" stroke={c} strokeWidth={strokeWidth}><path d={`M 96 119 H ${x+8}`}/><path d={`M ${x-16} 108 L ${x+10} 119 L ${x-16} 130 Z`} fill={c}/></g>;
 case 'staff':return <g className="combatBurst" transform={`translate(${x} 116)`}><circle r="34" fill={c} opacity=".23"/><circle r="20" fill={c} opacity=".65"/><path d="M0 -26 L10 -8 L26 0 L10 8 L0 26 L-10 8 L-26 0 L-10 -8Z" fill="#efffff"/></g>;
 case 'spellblade':return <g className="combatSweep" transform={`translate(${x} 118)`} fill="none" stroke={c}><circle r="33" strokeWidth="3" strokeDasharray="8 4"/><path d="M-28 25 L25 -32 M-35 -13 L24 23" strokeWidth={strokeWidth}/><path d="M0 -24 L24 17 H-24Z" strokeWidth="2"/></g>;
 }
}
function TechniqueArt({weapon,x,skill}:{weapon:WeaponId;x:number;skill:boolean}){
 const profile=techniques[weapon];
 const source=effectArtwork[profile.art];
 const [failed,setFailed]=useState(false);
 const projectile=profile.art==='streak';
 const center=projectile?(92+x)*.5:x-10;
 const width=(projectile?Math.max(70,x-78):profile.width)*(skill?1.16:1);
 const height=profile.height*(skill?1.16:1);
 const y=projectile?119:110;
 if(failed)return <Effect weapon={weapon} x={x} skill={skill}/>;
 return <g className="techniqueArt" data-technique={profile.art}>
  {skill&&<image className="techniqueHalo" href={effectArtwork.sigil} x={center-height*.65} y={y-height*.65}
   width={height*1.3} height={height*1.3}/>}
  <g transform={`translate(${center} ${y}) rotate(${profile.roll*180/Math.PI})`}>
   <image className={'techniqueImage '+(projectile?'techniqueTravel':'techniqueSweep')} href={source}
    x={-width*.5} y={-height*.5} width={width} height={height} onError={()=>setFailed(true)}
    preserveAspectRatio={projectile?'none':'xMidYMid meet'}/>
  </g>
  {profile.echo&&<g transform={`translate(${center+12} ${y+8}) rotate(${-profile.roll*180/Math.PI})`}>
   <image className="techniqueImage techniqueEcho" href={source} x={-width*.45} y={-height*.45} width={width*.9} height={height*.9}/>
  </g>}
 </g>;
}
function PaintedFighter({source,width,height,children}:{source:string;width:number;height:number;children:ReactNode}){
 const [failed,setFailed]=useState<string>();
 if(failed===source)return children;
 return <image href={source} x={-width/2} y={-height} width={width} height={height}
  preserveAspectRatio="xMidYMax meet" onError={()=>setFailed(source)}/>;
}
function HeldWeapon({weapon,grip:hand,children}:{weapon:WeaponId;grip:ReturnType<typeof paintedGrip>;children:ReactNode}){
 const [failed,setFailed]=useState<WeaponId>();
 if(failed===weapon)return children;
 const {x,y,rotation}=hand;
 const {height,grip}=weaponDisplay[weapon];
 const width=weapon==='bow'||weapon==='crossbow'?40:30;
 return <g transform={`translate(${x} ${y}) rotate(${(weapon==='crossbow'?77:22)+rotation})`}>
  <image href={weaponArtwork[weapon]} x={-width/2} y={-height*grip} width={width} height={height}
   preserveAspectRatio="xMidYMid meet" onError={()=>setFailed(weapon)}/>
 </g>;
}
function FallbackHero({kind}:{kind:ActiveState['kind']}){
 const coat=kind==='berserker'?'#a64654':kind==='ranger'?'#287f79':'#6552a2';
 const hair=kind==='berserker'?'#263b58':kind==='ranger'?'#a36e3d':'#a99cdb';
 const trim=kind==='berserker'?'#e3b771':kind==='ranger'?'#a1dfc7':'#d2c4fa';
 return (
 <PaintedFighter source={heroArtwork[kind]} height={106} width={78}>
 <path d="M-15 -57 L-30 -9 L-14 -13 L-4 -7 L9 -12 L29 -9 L14 -57Z" fill={coat}/>
 <path d="M-13 -50 L-23 -16 L-14 -21 L-8 -16 L1 -42Z" fill={trim} opacity=".28" stroke="none"/>
 <path d="M-14 -25 H-3 L-2 -3 L-5 3 H-17 L-15 -6Z M4 -25 H13 L16 -6 L17 3 H5 L3 -5Z" fill="#6a788e"/>
 <path d="M-13 -3 H-4 M6 -3 H15" stroke="#b9c4cf" strokeWidth="1"/>
 <path d="M-13 -59 L-23 -52 L-16 -29 L-11 -21 H11 L16 -29 L23 -52 L13 -59Z" fill={coat}/>
 <path d="M-13 -55 L0 -46 L13 -55 L10 -35 L0 -29 L-10 -35Z" fill="#27344a"/>
 <path d="M-13 -55 L0 -46 L13 -55 M0 -46 V-34 M-11 -28 H11" stroke={trim} strokeWidth="2" fill="none"/>
 <path d="M-4 -29 L0 -33 L4 -29 L0 -25Z" fill={trim} stroke="none"/>
 <path d="M-16 -54 L-28 -48 L-24 -29 L-17 -30 L-18 -42 M16 -54 L26 -48 L24 -34 L17 -33 L18 -43" fill={coat}/>
 {kind==='berserker'?<path d="M-12 -58 L-22 -64 L-32 -50 L-19 -47Z M12 -58 L22 -64 L32 -50 L19 -47Z" fill="#a7b3c1" stroke={trim}/>:
  kind==='ranger'?<path d="M-24 -58 L-12 -62 L4 -55 L22 -59 L25 -50 L10 -48 L-1 -43 L-17 -47 L-27 -50Z" fill="#244d49" stroke={trim}/>:
  <path d="M-20 -57 L-12 -62 L0 -55 L12 -62 L20 -57 L12 -49 L0 -52 L-12 -49Z" fill={trim}/>}
 <path d="M-7 -65 H7 L9 -55 L0 -51 L-9 -55Z" fill="#c98f85"/>
 <path d="M-17 -83 L-10 -92 L12 -91 L20 -80 L17 -68 L8 -60 L-7 -61 L-16 -69Z" fill="#edbc9f"/>
 <path d="M-8 -62 L6 -61 L16 -69 L17 -76 L11 -75 L8 -65Z" fill="#c98f85" stroke="none"/>
 <path d="M-19 -73 L-22 -85 L-13 -95 L3 -99 L17 -94 L23 -84 L18 -73 L13 -84 L4 -76 L7 -89 L-4 -78 L-8 -88 L-15 -75Z" fill={hair}/>
 <path d="M-18 -85 L-10 -92 L4 -94 L17 -90" stroke={trim} opacity=".65" fill="none" strokeWidth="1"/>
 {kind==='ranger'?<path d="M-22 -76 L-28 -89 L-19 -99 L-3 -103 L14 -99 L25 -91 L22 -80 L15 -91 L4 -96 L-11 -94 L-19 -87Z" fill="#214843" stroke={trim}/>:
  kind==='elementalist'?<path d="M-12 -83 L-13 -90 L-7 -87 L0 -97 L7 -87 L13 -90 L12 -83 L0 -86Z" fill={trim}/>:null}
 <path d="M-11 -74 L-4 -73 M4 -73 L11 -74" stroke="#26394a" strokeWidth="2.4" strokeLinecap="round"/>
 <path d="M-2 -65 H4" stroke="#9c625f" strokeWidth="1" strokeLinecap="round"/>
 <circle cx="22" cy="-34" r="5" fill="#edbc9f"/>
 </PaintedFighter>
 );
}
function Hero({state,effect,reduced}:{state:ActiveState;effect:ActiveEvent|undefined;reduced:boolean}){
 const {kind,weapon}=state;
 const [failed,setFailed]=useState<ActiveState['kind']>();
 const age=useStrikeAge(effect?.id,reduced);
 const skill=effect?.kind==='skill',guard=state.outcome==='active'&&state.guardUntil>state.now;
 const grip=paintedGrip(kind,weapon,age,skill,guard,reduced);
 return <g transform="translate(80 155)" stroke="#192a35" strokeWidth="2">
 <ellipse cy="5" rx="27" ry="8" fill="#101b28" opacity=".55" stroke="none"/>
 {failed===kind?<FallbackHero kind={kind}/>:<PaintedHeroArms kind={kind} weapon={weapon} age={age} skill={skill} guard={guard} reduced={reduced} onError={()=>setFailed(kind)}/>}
 <HeldWeapon weapon={weapon} grip={grip}>
 {weapon==='bow'?<g fill="none"><path d="M22 -71 Q54 -43 22 -15" stroke="#dab477" strokeWidth="5"/><path d="M22 -71 V-15" stroke="#f4ead3"/></g>:weapon==='crossbow'?<g stroke="#d7ad77" strokeWidth="5"><path d="M15 -40 H52 M39 -54 L48 -40 L39 -26"/></g>:weapon==='staff'?<g><path d="M25 -5 L35 -78" stroke="#d8bf92" strokeWidth="5"/><circle cx="35" cy="-82" r="9" fill="#94e6fc"/></g>:<g><path d={weapon==='spear'?'M20 -5 L48 -97':weapon==='dagger'?'M20 -31 L35 -49':weapon==='greatsword'?'M20 -22 L49 -88':'M20 -24 L43 -74'} stroke={colors[weapon]} strokeWidth={weapon==='greatsword'?10:weapon==='dagger'?5:4} strokeLinecap="round"/><path d="M15 -36 L32 -29" stroke="#d9bc82" strokeWidth="4"/></g>}
 </HeldWeapon>
 </g>;
}
export function CombatArt({state,event,playerEffect,reduced}:{state:ActiveState;event:ActiveEvent|undefined;playerEffect:ActiveEvent|undefined;reduced:boolean}){
 const x=125+state.distance*29;
 const enemyHeight=state.enemy==='training_slime'?43:state.enemy==='training_wolf'?59:90;
 const attack=playerEffect?.kind==='attack'||playerEffect?.kind==='skill';
 return <svg className={'combatArt'+(reduced?' reduced':'')} viewBox="0 0 400 200" aria-hidden="true" data-effect={attack?weaponEffects[state.weapon]:event?.kind||'idle'}>
 <rect width="400" height="200" fill="#172133"/>
 <image href={arenaBackdrop} width="400" height="200" preserveAspectRatio="xMidYMid slice"/>
 <rect width="400" height="200" fill="#101929" opacity=".18"/>
 <path d="M0 154 Q200 145 400 154 V200 H0Z" fill="#111c2b" opacity=".50"/>
 <ellipse cx="202" cy="163" rx="167" ry="18" fill="none" stroke="#c3a378" strokeOpacity=".32"/>
 <ellipse cx="202" cy="163" rx="150" ry="14" fill="none" stroke="#826e61" strokeOpacity=".45"/>
 <path d="M36 163 L48 160 L60 163 L48 166Z M338 163 L350 160 L362 163 L350 166Z" fill="#c3a378" opacity=".50"/>
 <Hero state={state} effect={playerEffect} reduced={reduced}/>
 <g transform={`translate(${x} 154)`} opacity={state.enemyHp?1:.28}><ellipse cy="6" rx="27" ry="8" fill="#172532" opacity=".5"/>
 <PaintedFighter source={opponentArtwork[state.enemy]} height={enemyHeight} width={82}>
 {state.enemy==='training_slime'?<g stroke="#233940" strokeWidth="2">
  <path d="M-30 0 C-35 -8 -31 -26 -21 -31 C-13 -34 -14 -38 -2 -41 C6 -43 10 -36 18 -35 C30 -31 36 -12 30 0Z" fill="#529482"/>
  <path d="M-28 -10 C-25 -20 -17 -20 -12 -30 C-6 -38 6 -37 14 -30 C26 -23 29 -15 27 -9 C12 -3 -8 -5 -28 -10Z" fill="#8ad0b2" stroke="none"/>
  <path d="M-25 -3 Q-8 2 27 -4" stroke="#2a6b68" strokeWidth="3" fill="none"/>
  <ellipse cx="-14" cy="-25" rx="7" ry="3" fill="#d8efcf" opacity=".8" stroke="none"/>
  <path d="M-13 -18 L-6 -16 M6 -16 L13 -18" stroke="#243b47" strokeWidth="4" strokeLinecap="round"/>
  <path d="M-4 -9 Q1 -12 5 -9" fill="none" stroke="#254a4a" strokeLinecap="round"/>
  <circle cx="17" cy="-25" r="2" fill="#c7efc6" stroke="none"/>
 </g>:state.enemy==='training_wolf'?<g stroke="#253440" strokeWidth="2" strokeLinejoin="round">
  <path d="M-28 -5 L-35 -22 L-28 -39 L-20 -44 L-18 -62 L-3 -49 L9 -48 L20 -62 L23 -43 L32 -35 L38 -17 L27 -4 L17 -5 L13 -17 H-12 L-16 -4Z" fill="#697991"/>
  <path d="M-22 -46 L-17 -56 L-8 -46 L0 -45 L8 -46 L19 -56 L20 -45 L29 -31 L19 -26 L12 -34 L0 -36 L-13 -34 L-20 -26 L-30 -32Z" fill="#b2bccb" stroke="none"/>
  <path d="M-15 -35 L-7 -30 L-13 -25 L-24 -30Z M15 -35 L7 -30 L13 -25 L24 -30Z" fill="#d7a46c"/>
  <path d="M-22 -24 L-10 -27 L0 -22 L10 -27 L23 -23 L16 -12 L2 -8 L-15 -11Z" fill="#d3c6b5"/>
  <path d="M-7 -23 L0 -26 L8 -22 L1 -18Z" fill="#23313b"/>
  <path d="M-13 -3 L-16 3 H-24 M18 -3 L22 3 H29" stroke="#536273" strokeWidth="5" fill="none"/>
 </g>:<g stroke="#293747" strokeWidth="2.5" strokeLinejoin="round">
  <path d="M-24 -63 L-12 -68 H12 L24 -63 L23 -27 L14 -11 H-14 L-23 -27Z" fill="#6d8186"/>
  <path d="M-21 -60 L-10 -63 L0 -56 L10 -63 L21 -60 L18 -45 L0 -42 L-18 -45Z" fill="#a5ad9f"/>
  <path d="M-15 -83 L-8 -89 H9 L16 -82 L14 -65 L0 -61 L-14 -65Z" fill="#909e98"/>
  <path d="M-11 -73 H11" stroke="#7ed9c6" strokeWidth="4" strokeLinecap="round"/>
  <path d="M-24 -53 L-35 -45 L-42 -27 L-35 -23 L-25 -32 L-19 -45Z M24 -53 L35 -45 L42 -27 L35 -23 L25 -32 L19 -45Z" fill="#879596"/>
  <path d="M-12 -18 L-18 -10 L-17 2 H-6 L-3 -15 M12 -18 L18 -10 L17 2 H6 L3 -15" fill="#798984"/>
  <path d="M0 -48 L13 -33 L0 -17 L-13 -33Z" fill="#377f7b" stroke="#d7ba81"/>
  <path d="M0 -43 L8 -33 L0 -23 L-8 -33Z" fill="#b5f1d5" stroke="none"/>
  <path d="M-20 -38 L-16 -34 L-18 -28 M22 -44 L16 -40" stroke="#455762" fill="none"/>
 </g>}
 </PaintedFighter>
 </g>
 {state.guardUntil>state.now&&state.outcome==='active'&&<circle cx="80" cy="115" r="42" stroke="#b9e3ee" fill="#b9e3ee" fillOpacity=".1" strokeWidth="3"/>}
 {playerEffect&&attack&&<g key={'player-'+playerEffect.id} className="combatWeaponEffect"><TechniqueArt weapon={state.weapon} x={x} skill={playerEffect.kind==='skill'}/></g>}
 {event&&<g key={'event-'+event.id}>{event.amount!==undefined&&event.amount>0&&
  <g transform={`translate(${event.kind==='enemy_attack'?80:x} 117)`}>
   <image className="techniqueSpark" href={effectArtwork.spark} x="-35" y="-35" width="70" height="70"/>
   <g className="combatImpact" stroke={event.kind==='enemy_attack'?'#ef9b9f':'#e9cb8d'} fill="none">
    <circle r="13" strokeWidth="1.5"/>
    <path d="M0 -19 V-26 M19 0 H26 M0 19 V26 M-19 0 H-26 M13 -13 L18 -18 M-13 13 L-18 18" strokeWidth="2" strokeLinecap="round"/>
   </g>
  </g>}{event.amount!==undefined&&<text className="combatDamage" x={event.kind==='enemy_attack'?80:x} y="75" textAnchor="middle" fill={event.kind==='enemy_attack'?'#ff9393':'#fff2ae'} stroke="#1a2735" strokeWidth="3" paintOrder="stroke" fontSize="20" fontWeight="bold">-{event.amount}</text>}</g>}
 </svg>;
}
