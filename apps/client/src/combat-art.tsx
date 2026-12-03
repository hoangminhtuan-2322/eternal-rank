import type {ActiveState,ActiveEvent} from '../../../packages/game-core/src/active-combat.ts';
import type {WeaponId} from '../../../packages/game-core/src/combat.ts';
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
function Hero({kind,weapon}:{kind:ActiveState['kind'];weapon:WeaponId}){
 const coat=kind==='berserker'?'#a64654':kind==='ranger'?'#287f79':'#6552a2';
 const hair=kind==='berserker'?'#263b58':kind==='ranger'?'#a36e3d':'#a99cdb';
 return <g transform="translate(80 155)" stroke="#192a35" strokeWidth="2">
 <ellipse cy="5" rx="27" ry="8" fill="#101b28" opacity=".55" stroke="none"/>
 <path d="M-15 -53 L-26 -4 L23 -8 L13 -53Z" fill={coat}/>
 <rect x="-13" y="-22" width="10" height="23" rx="4" fill="#7e8f9c"/><rect x="3" y="-22" width="10" height="23" rx="4" fill="#7e8f9c"/>
 <rect x="-16" y="-54" width="32" height="33" rx="7" fill={coat}/><path d="M-13 -30 H13" stroke="#ecd19b" strokeWidth="5"/>
 <circle cy="-68" r="23" fill="#ffd8b5"/><path d="M-23 -68 L-24 -87 L-8 -97 L17 -87 L23 -66 L12 -77 L0 -63 L-8 -81Z" fill={hair}/>
 <ellipse cx="-7" cy="-67" rx="4" ry="6" fill="#354862" stroke="none"/><ellipse cx="9" cy="-67" rx="4" ry="6" fill="#354862" stroke="none"/>
 <circle cx="-8" cy="-69" r="1.5" fill="white" stroke="none"/><circle cx="8" cy="-69" r="1.5" fill="white" stroke="none"/>
 <circle cx="20" cy="-36" r="6" fill="#ffd8b5"/>
 {weapon==='bow'?<g fill="none"><path d="M22 -71 Q54 -43 22 -15" stroke="#dab477" strokeWidth="5"/><path d="M22 -71 V-15" stroke="#f4ead3"/></g>:weapon==='crossbow'?<g stroke="#d7ad77" strokeWidth="5"><path d="M15 -40 H52 M39 -54 L48 -40 L39 -26"/></g>:weapon==='staff'?<g><path d="M25 -5 L35 -78" stroke="#d8bf92" strokeWidth="5"/><circle cx="35" cy="-82" r="9" fill="#94e6fc"/></g>:<g><path d={weapon==='spear'?'M20 -5 L48 -97':weapon==='dagger'?'M20 -31 L35 -49':weapon==='greatsword'?'M20 -22 L49 -88':'M20 -24 L43 -74'} stroke={colors[weapon]} strokeWidth={weapon==='greatsword'?10:weapon==='dagger'?5:4} strokeLinecap="round"/><path d="M15 -36 L32 -29" stroke="#d9bc82" strokeWidth="4"/></g>}
 </g>;
}
export function CombatArt({state,event,playerEffect,reduced}:{state:ActiveState;event:ActiveEvent|undefined;playerEffect:ActiveEvent|undefined;reduced:boolean}){
 const x=125+state.distance*29;
 const attack=playerEffect?.kind==='attack'||playerEffect?.kind==='skill';
 return <svg className={'combatArt'+(reduced?' reduced':'')} viewBox="0 0 400 200" aria-hidden="true" data-effect={attack?weaponEffects[state.weapon]:event?.kind||'idle'}>
 <rect width="400" height="200" fill="#1c3441"/><path d="M0 105 L65 49 L122 106 L195 39 L260 99 L333 45 L400 103 V200 H0Z" fill="#36545a"/><path d="M0 126 Q200 85 400 126 V200 H0Z" fill="#536c5e"/><ellipse cx="200" cy="157" rx="180" ry="35" fill="#6f806a"/>
 <path d="M0 177 H400 M0 190 H400" stroke="#a0b19a" opacity=".35"/>
 <Hero kind={state.kind} weapon={state.weapon}/>
 <g transform={`translate(${x} 154)`} opacity={state.enemyHp?1:.28}><ellipse cy="6" rx="27" ry="8" fill="#172532" opacity=".5"/>
 {state.enemy==='training_slime'?<g stroke="#27454a" strokeWidth="2"><path d="M-29 0 Q-39 -29 0 -40 Q39 -29 29 0Z" fill="#82c7ab"/><ellipse cx="-9" cy="-20" rx="4" ry="6" fill="#243b47"/><ellipse cx="9" cy="-20" rx="4" ry="6" fill="#243b47"/></g>:state.enemy==='training_wolf'?<g stroke="#263743" strokeWidth="2"><path d="M-28 -7 L-33 -29 L-14 -42 L-11 -59 L5 -44 L21 -57 L19 -36 L33 -24 L28 -6Z" fill="#9ca7bc"/><path d="M-15 -15 L-10 3 M19 -15 L22 3" strokeWidth="7"/><path d="M-22 -31 l11 3 M14 -32 l-10 4" stroke="#f6d69d" strokeWidth="3"/></g>:<g stroke="#243445" strokeWidth="3"><rect x="-23" y="-61" width="46" height="54" rx="6" fill="#80978d"/><rect x="-15" y="-83" width="30" height="24" rx="4" fill="#a0b7aa"/><path d="M-8 -70 H8" stroke="#8af4e0" strokeWidth="6"/><path d="M-26 -50 L-37 -24 M26 -50 L37 -24 M-13 -8 V3 M13 -8 V3" stroke="#91a99c" strokeWidth="10"/><path d="M0 -47 L12 -30 L0 -14 L-12 -30Z" fill="#a1f2dc"/></g>}
 </g>
 {state.guardUntil>state.now&&state.outcome==='active'&&<circle cx="80" cy="115" r="42" stroke="#b9e3ee" fill="#b9e3ee" fillOpacity=".1" strokeWidth="3"/>}
 {playerEffect&&attack&&<g key={'player-'+playerEffect.id}><Effect weapon={state.weapon} x={x} skill={playerEffect.kind==='skill'}/></g>}
 {event&&<g key={'event-'+event.id}>{event.amount!==undefined&&<text className="combatDamage" x={event.kind==='enemy_attack'?80:x} y="75" textAnchor="middle" fill={event.kind==='enemy_attack'?'#ff9393':'#fff2ae'} stroke="#1a2735" strokeWidth="3" paintOrder="stroke" fontSize="20" fontWeight="bold">-{event.amount}</text>}</g>}
 </svg>;
}
