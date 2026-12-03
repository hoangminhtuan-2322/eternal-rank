import type {Tx} from './db.ts';
import {seasonFor,seasonWindow,activityPoints,type Activity} from '../../../packages/game-core/src/season.ts';
// Same transaction lock for receipts, community damage and season closure.
// Always acquired AFTER progression row lock, never acquire a progression lock from season routes.
export async function seasonClock(tx:Tx){
 await tx.query('SELECT pg_advisory_xact_lock(874311)');
 const row=(await tx.query('SELECT anchor_ms,floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS ms FROM er.season_clock WHERE id=1')).rows[0];
 const anchor=Number(row.anchor_ms),now=Math.max(anchor,Number(row.ms));
 return {anchor,now,...seasonWindow(anchor,seasonFor(anchor,now))};
}
export async function addSeasonScore(tx:Tx,id:string,season:number,points:number,eventWins:number,damage=0){
 await tx.query('INSERT INTO er.season_scores(season,character_id,points,event_wins,damage) VALUES($1,$2,$3,$4,$5) ON CONFLICT(season,character_id) DO UPDATE SET points=LEAST(9007199254740991,er.season_scores.points+EXCLUDED.points),event_wins=LEAST(9007199254740991,er.season_scores.event_wins+EXCLUDED.event_wins),damage=er.season_scores.damage+EXCLUDED.damage',[season,id,points,eventWins,damage]);
}
export async function recordSeasonActivity(tx:Tx,id:string,kind:Activity){
 const c=await seasonClock(tx),v=activityPoints(kind,c.now>=c.eventStart);
 await addSeasonScore(tx,id,c.id,v.points,v.eventWins);
}
