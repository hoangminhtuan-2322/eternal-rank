CREATE TABLE er.progression (
 character_id uuid PRIMARY KEY REFERENCES er.characters(id),
 exp bigint NOT NULL DEFAULT 0 CHECK(exp BETWEEN 0 AND 980100),
 gold bigint NOT NULL DEFAULT 0 CHECK(gold BETWEEN 0 AND 1000000000000),
 attrs jsonb NOT NULL DEFAULT '{"strength":0,"vitality":0,"intellect":0,"agility":0}',
 class_xp integer NOT NULL DEFAULT 0 CHECK(class_xp BETWEEN 0 AND 100000000),
 weapon_xp jsonb NOT NULL DEFAULT '{}',
 skill_xp jsonb NOT NULL DEFAULT '{}',
 realm integer NOT NULL DEFAULT 0 CHECK(realm BETWEEN 0 AND 4),
 rebirth integer NOT NULL DEFAULT 0 CHECK(rebirth BETWEEN 0 AND 100),
 unlocked integer NOT NULL DEFAULT 0 CHECK(unlocked BETWEEN 0 AND 3),
 revision integer NOT NULL DEFAULT 0 CHECK(revision>=0),
 CHECK(jsonb_typeof(attrs)='object' AND jsonb_typeof(weapon_xp)='object' AND jsonb_typeof(skill_xp)='object')
);
-- @split
INSERT INTO er.progression(character_id,exp,gold) SELECT id,exp,gold FROM er.characters;
-- @split
CREATE TABLE er.progress_battles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 character_id uuid NOT NULL REFERENCES er.characters(id),
 state jsonb NOT NULL,
 last_command text,
 active boolean NOT NULL DEFAULT true,
 started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 completed_at timestamptz,
 CHECK(active=(completed_at IS NULL))
);
-- @split
CREATE UNIQUE INDEX progress_one_battle ON er.progress_battles(character_id) WHERE active;
-- @split
CREATE INDEX progress_battle_latest ON er.progress_battles(character_id,started_at DESC);
-- @split
CREATE TABLE er.idle_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 character_id uuid NOT NULL REFERENCES er.characters(id),
 zone integer NOT NULL CHECK(zone BETWEEN 0 AND 2),
 started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 claimed_at timestamptz,
 minutes integer CHECK(minutes BETWEEN 0 AND 720),
 CHECK((claimed_at IS NULL)=(minutes IS NULL))
);
-- @split
CREATE UNIQUE INDEX progress_one_idle ON er.idle_runs(character_id) WHERE claimed_at IS NULL;
-- @split
CREATE TABLE er.reward_ledger (
 character_id uuid NOT NULL REFERENCES er.characters(id),
 source text NOT NULL CHECK(source IN ('battle','idle')),
 source_id uuid NOT NULL,
 reward jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(source,source_id)
);
-- @split
CREATE INDEX reward_history ON er.reward_ledger(character_id,created_at DESC);
-- @split
GRANT SELECT,INSERT,UPDATE ON er.progression TO eternal_app;
-- @split
GRANT SELECT,INSERT,UPDATE ON er.progress_battles,er.idle_runs TO eternal_app;
-- @split
GRANT SELECT,INSERT ON er.reward_ledger TO eternal_app;
-- @split
INSERT INTO er.schema_migrations(version) VALUES(2);
