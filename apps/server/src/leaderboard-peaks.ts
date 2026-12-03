import type {Tx} from './db.ts';
import {publicPower,progressFromRow} from '../../../packages/game-core/src/leaderboard.ts';
import {periodFor} from '../../../packages/game-core/src/quest-tower.ts';
export const gearSelect="COALESCE((SELECT jsonb_agg(jsonb_build_object('id',g.id,'item_id',g.item_id,'slot',g.slot,'upgrade',g.upgrade,'equipped',g.equipped) ORDER BY g.id) FROM er.inventory_gear g WHERE g.character_id=c.id AND g.equipped),'[]'::jsonb)";
export async function recordPowerPeak(tx:Tx,id:string){
 const r=(await tx.query('SELECT p.*, '+gearSelect+' AS gear, floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS ms FROM er.characters c JOIN er.progression p ON p.character_id=c.id WHERE c.id=$1',[id])).rows[0];
 if(!r)throw Error('Missing progression for power snapshot');
 const score=publicPower(progressFromRow(r),r.gear);
 await tx.query("INSERT INTO er.leaderboard_peaks(character_id,metric,period,score) VALUES($1,'power',$2,$3) ON CONFLICT(character_id,metric,period) DO UPDATE SET score=GREATEST(er.leaderboard_peaks.score,EXCLUDED.score)",[id,periodFor('week',Number(r.ms)),score]);
}
