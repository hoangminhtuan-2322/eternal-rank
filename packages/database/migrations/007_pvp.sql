CREATE TABLE er.pvp_profiles (
 character_id uuid NOT NULL REFERENCES er.characters(id),
 mode text NOT NULL CHECK(mode IN ('power','balanced')),
 enabled boolean NOT NULL DEFAULT false,
 weapon text NOT NULL CHECK(weapon IN ('sword','greatsword','dagger','spear','bow','crossbow','staff','spellblade')),
 tactic text NOT NULL CHECK(tactic IN ('attack','skill','guard')),
 rating integer NOT NULL DEFAULT 1000 CHECK(rating BETWEEN 0 AND 1000000),
 PRIMARY KEY(character_id,mode)
);
-- @split
CREATE TABLE er.pvp_matches (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 request_id uuid NOT NULL,
 challenger uuid NOT NULL REFERENCES er.characters(id),
 defender uuid NOT NULL REFERENCES er.characters(id),
 mode text NOT NULL CHECK(mode IN ('power','balanced')),
 weapon text NOT NULL,
 day bigint NOT NULL CHECK(day>=0),
 state jsonb NOT NULL CHECK(jsonb_typeof(state)='object'),
 defense_tactic text NOT NULL CHECK(defense_tactic IN ('attack','skill','guard')),
 challenger_rating integer NOT NULL CHECK(challenger_rating BETWEEN 0 AND 1000000),
 defender_rating integer NOT NULL CHECK(defender_rating BETWEEN 0 AND 1000000),
 active boolean NOT NULL DEFAULT true,
 deadline timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 completed_at timestamptz,
 receipt jsonb,
 CHECK(challenger<>defender),
 CHECK(active=(completed_at IS NULL)),
 CHECK(active=(receipt IS NULL)),
 UNIQUE(challenger,request_id)
);
-- @split
CREATE UNIQUE INDEX pvp_pair_day ON er.pvp_matches(mode,day,LEAST(challenger,defender),GREATEST(challenger,defender));
-- @split
CREATE INDEX pvp_challenger_history ON er.pvp_matches(challenger,created_at DESC);
-- @split
CREATE INDEX pvp_defender_history ON er.pvp_matches(defender,created_at DESC);
-- @split
CREATE INDEX pvp_active ON er.pvp_matches(deadline) WHERE active;
-- @split
GRANT SELECT,INSERT,UPDATE ON er.pvp_profiles TO eternal_app;
-- @split
GRANT SELECT,INSERT,UPDATE(state,active,completed_at,receipt) ON er.pvp_matches TO eternal_app;
-- @split
INSERT INTO er.schema_migrations(version) VALUES(7);
