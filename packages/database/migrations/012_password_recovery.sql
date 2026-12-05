CREATE TABLE er.password_recovery (
 user_id uuid PRIMARY KEY REFERENCES er.users(id) ON DELETE CASCADE,
 token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[a-f0-9]{64}$')
);
-- @split
CREATE FUNCTION er.issue_password_recovery(session_hash text, expected_password_hash text, recovery_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE account_id uuid;
BEGIN
 PERFORM pg_advisory_xact_lock(874312);
 SELECT u.id INTO account_id
 FROM er.sessions s JOIN er.users u ON u.id=s.user_id
 WHERE s.token_hash=session_hash AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp()
 AND u.status='active' AND u.password_hash=expected_password_hash;
 IF account_id IS NULL THEN RETURN false; END IF;
 INSERT INTO er.password_recovery (user_id,token_hash) VALUES (account_id,recovery_hash)
 ON CONFLICT (user_id) DO UPDATE SET token_hash=EXCLUDED.token_hash;
 RETURN true;
END;
$fn$;
-- @split
CREATE FUNCTION er.reset_account_password(account_name text, recovery_hash text, new_password_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE account_id uuid;
BEGIN
 PERFORM pg_advisory_xact_lock(874312);
 SELECT u.id INTO account_id
 FROM er.password_recovery r JOIN er.users u ON u.id=r.user_id
 WHERE u.username=account_name AND u.status='active' AND r.token_hash=recovery_hash;
 IF account_id IS NULL THEN RETURN false; END IF;
 UPDATE er.users SET password_hash=new_password_hash WHERE id=account_id;
 DELETE FROM er.password_recovery WHERE user_id=account_id;
 UPDATE er.sessions SET revoked_at=clock_timestamp()
 WHERE user_id=account_id AND revoked_at IS NULL AND expires_at>clock_timestamp();
 RETURN true;
END;
$fn$;
-- @split
REVOKE ALL ON FUNCTION er.issue_password_recovery(text,text,text), er.reset_account_password(text,text,text) FROM PUBLIC;
-- @split
GRANT EXECUTE ON FUNCTION er.issue_password_recovery(text,text,text), er.reset_account_password(text,text,text) TO eternal_app;
-- @split
INSERT INTO er.schema_migrations(version) VALUES(12);
