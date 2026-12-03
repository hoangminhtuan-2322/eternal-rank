CREATE TABLE er.boss_clears (
 character_id uuid NOT NULL REFERENCES er.characters(id),
 boss_id text NOT NULL CHECK(boss_id IN ('moss_king','moonfang','obsidian_guardian','storm_wyrm','void_emperor')),
 battle_id uuid PRIMARY KEY REFERENCES er.progress_battles(id),
 cleared_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
-- @split
CREATE INDEX boss_clears_owner ON er.boss_clears(character_id,boss_id);
-- @split
GRANT SELECT,INSERT ON er.boss_clears TO eternal_app;
-- @split
INSERT INTO er.schema_migrations(version) VALUES(4);
