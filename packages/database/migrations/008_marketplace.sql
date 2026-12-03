CREATE TABLE er.market_assets (
 id uuid PRIMARY KEY,
 character_id uuid NOT NULL REFERENCES er.characters(id),
 item_id text NOT NULL,
 slot text NOT NULL CHECK(slot IN ('weapon','armor','relic','material')),
 quantity integer NOT NULL DEFAULT 1 CHECK(quantity BETWEEN 1 AND 99),
 upgrade integer NOT NULL CHECK(upgrade BETWEEN 0 AND 10),
 ready boolean NOT NULL DEFAULT false,
 CHECK((slot='material' AND item_id IN ('ore','crystal') AND upgrade=0) OR (slot<>'material' AND item_id NOT IN ('ore','crystal') AND quantity=1)),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
-- @split
CREATE INDEX market_asset_owner ON er.market_assets(character_id,ready);
-- @split
CREATE TABLE er.market_orders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES er.characters(id),
 kind text NOT NULL CHECK(kind IN ('sell','buy','auction','direct')),
 item_id text NOT NULL,
 upgrade integer NOT NULL CHECK(upgrade BETWEEN 0 AND 10),
 quantity integer NOT NULL DEFAULT 1 CHECK(quantity BETWEEN 1 AND 99),
 CHECK((item_id IN ('ore','crystal') AND upgrade=0 AND kind IN ('sell','buy')) OR (item_id NOT IN ('ore','crystal') AND quantity=1)),
 asset_id uuid,
 target_id uuid REFERENCES er.characters(id),
 bidder_id uuid REFERENCES er.characters(id),
 price bigint NOT NULL CHECK(price BETWEEN 20 AND 1000000000000),
 status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','filled','cancelled')),
 end_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK((kind='buy')=(asset_id IS NULL)),
 CHECK((kind='direct')=(target_id IS NOT NULL)),
 CHECK(target_id IS NULL OR target_id<>owner_id),
 CHECK(bidder_id IS NULL OR (kind='auction' AND bidder_id<>owner_id)),
 CHECK((kind='auction')=(end_at IS NOT NULL))
);
-- @split
CREATE UNIQUE INDEX market_one_listing ON er.market_orders(asset_id) WHERE status='open' AND asset_id IS NOT NULL;
-- @split
CREATE INDEX market_open ON er.market_orders(kind,created_at) WHERE status='open';
-- @split
CREATE TABLE er.market_trades (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 order_id uuid NOT NULL UNIQUE REFERENCES er.market_orders(id),
 seller_id uuid NOT NULL REFERENCES er.characters(id),
 buyer_id uuid NOT NULL REFERENCES er.characters(id),
 asset_id uuid NOT NULL,
 item_id text NOT NULL,
 upgrade integer NOT NULL CHECK(upgrade BETWEEN 0 AND 10),
 quantity integer NOT NULL DEFAULT 1 CHECK(quantity BETWEEN 1 AND 99),
 CHECK((item_id IN ('ore','crystal') AND upgrade=0 AND kind IN ('sell','buy')) OR (item_id NOT IN ('ore','crystal') AND quantity=1)),
 price bigint NOT NULL CHECK(price BETWEEN 20 AND 1000000000000),
 tax bigint NOT NULL CHECK(tax>0 AND tax<price),
 kind text NOT NULL CHECK(kind IN ('sell','buy','auction','direct')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK(seller_id<>buyer_id)
);
-- @split
CREATE INDEX market_trade_item ON er.market_trades(item_id,created_at DESC);
-- @split
CREATE TABLE er.market_gold (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 character_id uuid NOT NULL REFERENCES er.characters(id),
 order_id uuid NOT NULL REFERENCES er.market_orders(id),
 amount bigint NOT NULL CHECK(amount BETWEEN 1 AND 1000000000000),
 reason text NOT NULL CHECK(reason IN ('sale','refund')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 claimed_at timestamptz
);
-- @split
CREATE INDEX market_gold_owner ON er.market_gold(character_id,created_at) WHERE claimed_at IS NULL;
-- @split
CREATE TABLE er.market_commands (
 character_id uuid NOT NULL REFERENCES er.characters(id),
 request_id uuid NOT NULL,
 command text NOT NULL,
 receipt jsonb NOT NULL CHECK(jsonb_typeof(receipt)='object'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(character_id,request_id)
);
-- @split
GRANT SELECT,INSERT,UPDATE(character_id,ready),DELETE ON er.market_assets TO eternal_app;
-- @split
GRANT SELECT,INSERT,UPDATE(status,bidder_id,price) ON er.market_orders TO eternal_app;
-- @split
GRANT SELECT,INSERT ON er.market_trades,er.market_commands TO eternal_app;
-- @split
GRANT SELECT,INSERT,UPDATE(claimed_at) ON er.market_gold TO eternal_app;
-- @split
INSERT INTO er.schema_migrations(version) VALUES(8);
