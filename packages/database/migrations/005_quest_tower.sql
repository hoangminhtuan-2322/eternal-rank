ALTER TABLE er.reward_ledger DROP CONSTRAINT reward_ledger_source_check;
-- @split
ALTER TABLE er.reward_ledger ADD CONSTRAINT reward_ledger_source_check CHECK(source IN ('battle','idle','quest'));
-- @split
CREATE TABLE er.quest_counters (
 character_id uuid NOT NULL REFERENCES er.characters(id),
 scope text NOT NULL CHECK(scope IN ('life','day','week')),
 period bigint NOT NULL CHECK(period>=-1),
 metric text NOT NULL CHECK(metric IN ('hunt','boss','tower','idle','gear','ore')),
 amount bigint NOT NULL CHECK(amount BETWEEN 0 AND 1000000000),
 PRIMARY KEY(character_id,scope,period,metric),
 CHECK((scope='life')=(period=-1))
);
-- @split
CREATE INDEX quest_counter_metric ON er.quest_counters(character_id,scope,metric,period);
-- @split
CREATE TABLE er.quest_claims (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 character_id uuid NOT NULL REFERENCES er.characters(id),
 quest_id text NOT NULL CHECK(length(quest_id) BETWEEN 1 AND 32),
 period bigint NOT NULL CHECK(period>=-1),
 claimed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(character_id,quest_id,period)
);
-- @split
CREATE TABLE er.tower_clears (
 character_id uuid NOT NULL REFERENCES er.characters(id),
 floor integer NOT NULL CHECK(floor BETWEEN 1 AND 100),
 battle_id uuid NOT NULL UNIQUE REFERENCES er.progress_battles(id),
 elapsed_ms integer NOT NULL CHECK(elapsed_ms BETWEEN 0 AND 120000),
 cleared_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(character_id,floor)
);
-- @split
INSERT INTO er.quest_counters(character_id,scope,period,metric,amount)
SELECT r.character_id,p.scope,p.period,m.metric,LEAST(1000000000,SUM(m.amount))::bigint
FROM er.reward_ledger r
LEFT JOIN er.progress_battles b ON r.source='battle' AND b.id=r.source_id AND b.character_id=r.character_id
LEFT JOIN er.idle_runs i ON r.source='idle' AND i.id=r.source_id AND i.character_id=r.character_id
CROSS JOIN LATERAL (VALUES
 ('life',-1::bigint),
 ('day',(extract(epoch FROM date_trunc('day',r.created_at AT TIME ZONE 'UTC'))*1000)::bigint),
 ('week',(extract(epoch FROM date_trunc('week',r.created_at AT TIME ZONE 'UTC'))*1000)::bigint)
) p(scope,period)
CROSS JOIN LATERAL (VALUES
 ('hunt',CASE WHEN b.id IS NOT NULL AND NOT (b.state ? 'dungeon') THEN 1 ELSE 0 END::bigint),
 ('boss',CASE WHEN b.id IS NOT NULL AND b.state ? 'dungeon' THEN 1 ELSE 0 END::bigint),
 ('idle',COALESCE(i.minutes,0)::bigint),
 ('gear',CASE WHEN jsonb_typeof(r.reward->'loot'->'gear')='object' THEN 1 ELSE 0 END::bigint),
 ('ore',COALESCE((r.reward->'loot'->'material'->>'ore')::bigint,0))
) m(metric,amount)
WHERE m.amount>0 GROUP BY r.character_id,p.scope,p.period,m.metric;
-- @split
GRANT SELECT,INSERT,UPDATE ON er.quest_counters TO eternal_app;
-- @split
GRANT SELECT,INSERT ON er.quest_claims,er.tower_clears TO eternal_app;
-- @split
INSERT INTO er.schema_migrations(version) VALUES(5);
