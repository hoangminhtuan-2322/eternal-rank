import type {Dispatch,SetStateAction} from 'react';
import type {Locale} from '../../../packages/shared/src/config.ts';
import type {Avatar} from './exploration-panel.tsx';
import {CombatPanel} from './combat-panel.tsx';
import {SpatialPanel,RewardArena} from './spatial-panel.tsx';
import {ProgressionPanel} from './progression-panel.tsx';
import {SeasonPanel} from './season-panel.tsx';
import {LeaderboardPanel} from './leaderboard-panel.tsx';
import {MarketplacePanel} from './marketplace-panel.tsx';
import {PvpPanel} from './pvp-panel.tsx';
import {QuestPanel} from './quest-panel.tsx';
import {EconomyPanel} from './economy-panel.tsx';

type Props={locale:Locale;avatar:Avatar;progressRefresh:number;accountRefresh:number;setProgressRefresh:Dispatch<SetStateAction<number>>;setAccountRefresh:Dispatch<SetStateAction<number>>};

export default function AuthenticatedPanels({locale,avatar,progressRefresh,accountRefresh,setProgressRefresh,setAccountRefresh}:Props){
 return <><CombatPanel key={avatar.id} locale={locale} characterName={avatar.name}/><SpatialPanel key={'map-'+avatar.id} locale={locale}/><RewardArena key={'hunt-'+avatar.id} locale={locale} refresh={accountRefresh} onReward={()=>{setProgressRefresh(v=>v+1);setAccountRefresh(v=>v+1);}}/><ProgressionPanel key={'progress-'+avatar.id} locale={locale} refresh={progressRefresh} onChange={()=>setAccountRefresh(v=>v+1)}/><EconomyPanel key={'economy-'+avatar.id} characterId={avatar.id} locale={locale} refresh={accountRefresh} onChange={()=>{setProgressRefresh(v=>v+1);setAccountRefresh(v=>v+1);}}/><QuestPanel key={'quests-'+avatar.id} locale={locale} refresh={accountRefresh} onChange={()=>{setProgressRefresh(v=>v+1);setAccountRefresh(v=>v+1);}}/><PvpPanel key={'pvp-'+avatar.id} locale={locale} characterId={avatar.id}/><MarketplacePanel key={'market-'+avatar.id} locale={locale} characterId={avatar.id} refresh={accountRefresh} onChange={()=>{setProgressRefresh(v=>v+1);setAccountRefresh(v=>v+1);}}/><LeaderboardPanel key={'ranking-'+avatar.id} locale={locale} characterId={avatar.id}/><SeasonPanel key={'season-'+avatar.id} locale={locale} characterId={avatar.id} name={avatar.name}/></>;
}
