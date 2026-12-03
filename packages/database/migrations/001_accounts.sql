CREATE SCHEMA er;
-- @split
CREATE TABLE er.schema_migrations (version integer PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
-- @split
CREATE TABLE er.account_capacity (
 id integer PRIMARY KEY CHECK (id=1), used integer NOT NULL CHECK (used BETWEEN 0 AND 50)
);
-- @split
INSERT INTO er.account_capacity VALUES (1,0);
-- @split
CREATE TABLE er.users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 username text NOT NULL UNIQUE CHECK(username ~ '^[a-z0-9_]{3,24}$'),
 password_hash text NOT NULL,
 role text NOT NULL DEFAULT 'player' CHECK(role IN ('player','admin')),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended')),
 slot integer NOT NULL UNIQUE CHECK(slot BETWEEN 1 AND 50),
 created_at timestamptz NOT NULL DEFAULT now()
);
-- @split
CREATE TABLE er.invites (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 token_hash text NOT NULL UNIQUE CHECK(length(token_hash)=64),
 issued_by uuid NOT NULL REFERENCES er.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 revoked_at timestamptz,
 redeemed_at timestamptz,
 redeemed_by uuid UNIQUE REFERENCES er.users(id),
 CHECK((redeemed_at IS NULL)=(redeemed_by IS NULL))
);
-- @split
CREATE TABLE er.sessions (
 token_hash text PRIMARY KEY CHECK(length(token_hash)=64),
 user_id uuid NOT NULL REFERENCES er.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 revoked_at timestamptz
);
-- @split
CREATE INDEX sessions_user_expiry ON er.sessions(user_id,expires_at);
-- @split
CREATE TABLE er.characters (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL UNIQUE REFERENCES er.users(id),
 name text NOT NULL CHECK(char_length(name) BETWEEN 3 AND 24),
 name_key text NOT NULL UNIQUE,
 class_id text NOT NULL CHECK(class_id IN ('berserker','ranger','elementalist')),
 level integer NOT NULL DEFAULT 1 CHECK(level>=1),
 exp bigint NOT NULL DEFAULT 0 CHECK(exp>=0),
 gold bigint NOT NULL DEFAULT 0 CHECK(gold>=0),
 created_at timestamptz NOT NULL DEFAULT now()
);
-- @split
CREATE TABLE er.audit_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 actor_id uuid NOT NULL REFERENCES er.users(id),
 action text NOT NULL CHECK(action IN ('bootstrap','invite_issued','invite_revoked')),
 target_id uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
-- @split
DO $role$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='eternal_app') THEN
   CREATE ROLE eternal_app NOLOGIN;
 END IF;
END $role$;
-- @split
REVOKE ALL ON SCHEMA er FROM PUBLIC;
-- @split
GRANT USAGE ON SCHEMA er TO eternal_app;
-- @split
GRANT SELECT ON er.schema_migrations,er.users,er.account_capacity,er.invites,er.sessions,er.characters TO eternal_app;
-- @split
GRANT INSERT(username,password_hash,slot) ON er.users TO eternal_app;
-- @split
GRANT UPDATE(used) ON er.account_capacity TO eternal_app;
-- @split
GRANT INSERT(token_hash,issued_by,expires_at),UPDATE(revoked_at,redeemed_at,redeemed_by) ON er.invites TO eternal_app;
-- @split
GRANT INSERT(token_hash,user_id,expires_at),UPDATE(revoked_at),DELETE ON er.sessions TO eternal_app;
-- @split
GRANT INSERT(owner_id,name,name_key,class_id) ON er.characters TO eternal_app;
-- @split
GRANT INSERT(actor_id,action,target_id) ON er.audit_events TO eternal_app;
-- @split
GRANT USAGE ON ALL SEQUENCES IN SCHEMA er TO eternal_app;
-- @split
INSERT INTO er.schema_migrations(version) VALUES(1);
