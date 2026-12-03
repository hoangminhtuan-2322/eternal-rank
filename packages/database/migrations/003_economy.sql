CREATE TABLE er.inventory_gear (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 character_id uuid NOT NULL REFERENCES er.characters(id),
 item_id text NOT NULL CHECK(length(item_id) BETWEEN 1 AND 80),
 slot text NOT NULL CHECK(slot IN ('weapon','armor','relic')),
 upgrade integer NOT NULL DEFAULT 0 CHECK(upgrade BETWEEN 0 AND 10),
 equipped boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
-- @split
CREATE INDEX inventory_owner ON er.inventory_gear(character_id);
-- @split
CREATE UNIQUE INDEX inventory_equipped_slot ON er.inventory_gear(character_id,slot) WHERE equipped;
-- @split
CREATE TABLE er.inventory_materials (
 character_id uuid NOT NULL REFERENCES er.characters(id),
 item_id text NOT NULL CHECK(item_id IN ('ore','crystal')),
 quantity integer NOT NULL CHECK(quantity BETWEEN 0 AND 999),
 PRIMARY KEY(character_id,item_id)
);
-- @split
CREATE TABLE er.economy_ledger (
 character_id uuid NOT NULL REFERENCES er.characters(id),
 request_id uuid NOT NULL,
 command text NOT NULL,
 receipt jsonb NOT NULL CHECK(jsonb_typeof(receipt)='object'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(character_id,request_id)
);
-- @split
CREATE INDEX economy_history ON er.economy_ledger(character_id,created_at DESC);
-- @split
GRANT SELECT,INSERT,UPDATE,DELETE ON er.inventory_gear TO eternal_app;
-- @split
GRANT SELECT,INSERT,UPDATE ON er.inventory_materials TO eternal_app;
-- @split
GRANT SELECT,INSERT ON er.economy_ledger TO eternal_app;
-- @split
INSERT INTO er.schema_migrations(version) VALUES(3);
