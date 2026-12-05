import {ARENA,stepSpatialPlayer,type SpatialState} from '../../../packages/game-core/src/spatial-combat.ts';

// Bridge one ordinary poll interval with the last server-accepted movement target.
const PLAYER_PREVIEW_MS=650;
type PlayerSnapshot=Pick<SpatialState,'player'|'target'|'now'|'simAt'|'deadline'|'outcome'>;
export function arenaPlayerPose(snapshot:PlayerSnapshot,age:number){
 let {player}=snapshot;
 if(snapshot.outcome!=='active'||!Number.isFinite(age))return player;
 const limit=Math.min(snapshot.deadline-snapshot.simAt,PLAYER_PREVIEW_MS);
 let elapsed=Math.max(0,Math.min(limit,snapshot.now-snapshot.simAt+Math.max(0,age)));
 while(elapsed>0){
  const next=stepSpatialPlayer(player,snapshot.target);
  if(next.x===player.x&&next.y===player.y)return player;
  if(elapsed<ARENA.step){
   const t=elapsed/ARENA.step;
   return {x:player.x+(next.x-player.x)*t,y:player.y+(next.y-player.y)*t};
  }
  player=next;
  elapsed-=ARENA.step;
 }
 return player;
}
