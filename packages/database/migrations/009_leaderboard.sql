CREATE TABLE er.leaderboard_peaks (
 character_id uuid NOT NULL REFERENCES er.characters(id),
 metric text NOT NULL CHECK(metric='power'),
 period bigint NOT NULL CHECK(period>=0 AND mod(period+259200000,604800000)=0),
 score bigint NOT NULL CHECK(score BETWEEN 0 AND 9007199254740991),
 PRIMARY KEY(character_id,metric,period)
);
-- @split
CREATE INDEX leaderboard_peak_period ON er.leaderboard_peaks(metric,period,score DESC);
-- @split
CREATE INDEX leaderboard_reward_week ON er.reward_ledger(created_at,character_id);
-- @split
CREATE INDEX leaderboard_tower_week ON er.tower_clears(cleared_at,character_id);
-- @split
CREATE INDEX leaderboard_boss_week ON er.boss_clears(cleared_at,character_id);
-- @split
CREATE INDEX leaderboard_pvp_week ON er.pvp_matches(completed_at,mode) WHERE NOT active;
-- @split
GRANT SELECT,INSERT,UPDATE(score) ON er.leaderboard_peaks TO eternal_app;
-- @split
INSERT INTO er.schema_migrations(version) VALUES(9);
