CREATE TABLE er.season_clock (
 id integer PRIMARY KEY CHECK(id=1),
 anchor_ms bigint NOT NULL CHECK(anchor_ms>=0)
);
-- @split
INSERT INTO er.season_clock VALUES(1,floor(extract(epoch FROM clock_timestamp())*1000)::bigint);
-- @split
CREATE TABLE er.season_scores (
 season integer NOT NULL CHECK(season>=1),
 character_id uuid NOT NULL REFERENCES er.characters(id),
 points bigint NOT NULL DEFAULT 0 CHECK(points BETWEEN 0 AND 9007199254740991),
 event_wins bigint NOT NULL DEFAULT 0 CHECK(event_wins BETWEEN 0 AND 9007199254740991),
 damage integer NOT NULL DEFAULT 0 CHECK(damage BETWEEN 0 AND 3600),
 PRIMARY KEY(season,character_id)
);
-- @split
CREATE TABLE er.season_archives (
 season integer PRIMARY KEY CHECK(season>=1),
 boss_defeated boolean NOT NULL,
 closed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
-- @split
CREATE TABLE er.season_results (
 season integer NOT NULL REFERENCES er.season_archives(season),
 character_id uuid NOT NULL REFERENCES er.characters(id),
 name text NOT NULL,
 rank integer NOT NULL CHECK(rank BETWEEN 1 AND 50),
 points bigint NOT NULL CHECK(points>=0),
 event_wins bigint NOT NULL CHECK(event_wins>=0),
 damage integer NOT NULL CHECK(damage BETWEEN 0 AND 3600),
 PRIMARY KEY(season,character_id)
);
-- @split
CREATE TABLE er.season_boss (
 season integer PRIMARY KEY CHECK(season>=1),
 hp integer NOT NULL DEFAULT 3600 CHECK(hp BETWEEN 0 AND 3600)
);
-- @split
CREATE TABLE er.season_raids (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 character_id uuid NOT NULL REFERENCES er.characters(id),
 season integer NOT NULL CHECK(season>=1),
 request_id uuid NOT NULL,
 state jsonb NOT NULL CHECK(jsonb_typeof(state)='object'),
 active boolean NOT NULL DEFAULT true,
 deadline timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 credited integer NOT NULL DEFAULT 0 CHECK(credited BETWEEN 0 AND 3600),
 UNIQUE(character_id,request_id)
);
-- @split
CREATE UNIQUE INDEX season_one_raid ON er.season_raids(character_id,season) WHERE active;
-- @split
CREATE INDEX season_raid_attempts ON er.season_raids(character_id,season);
-- @split
CREATE TABLE er.season_cosmetics (
 character_id uuid NOT NULL REFERENCES er.characters(id),
 season integer NOT NULL REFERENCES er.season_archives(season),
 cosmetic text NOT NULL CHECK(cosmetic IN ('participant','champion','event_aura','raid_frame')),
 claimed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(character_id,season,cosmetic)
);
-- @split
CREATE TABLE er.season_style (
 character_id uuid PRIMARY KEY REFERENCES er.characters(id),
 title_season integer,
 title text,
 appearance_season integer,
 appearance text,
 CHECK((title IS NULL)=(title_season IS NULL)),
 CHECK((appearance IS NULL)=(appearance_season IS NULL)),
 CHECK(title IS NULL OR title IN ('participant','champion')),
 CHECK(appearance IS NULL OR appearance IN ('event_aura','raid_frame')),
 FOREIGN KEY(character_id,title_season,title) REFERENCES er.season_cosmetics(character_id,season,cosmetic),
 FOREIGN KEY(character_id,appearance_season,appearance) REFERENCES er.season_cosmetics(character_id,season,cosmetic)
);
-- @split
GRANT SELECT ON er.season_clock TO eternal_app;
-- @split
GRANT SELECT,INSERT,UPDATE(points,event_wins,damage) ON er.season_scores TO eternal_app;
-- @split
GRANT SELECT,INSERT ON er.season_archives,er.season_results,er.season_cosmetics TO eternal_app;
-- @split
GRANT SELECT,INSERT,UPDATE(hp) ON er.season_boss TO eternal_app;
-- @split
GRANT SELECT,INSERT,UPDATE(state,active,credited) ON er.season_raids TO eternal_app;
-- @split
GRANT SELECT,INSERT,UPDATE(title_season,title,appearance_season,appearance) ON er.season_style TO eternal_app;
-- @split
INSERT INTO er.schema_migrations(version) VALUES(10);
