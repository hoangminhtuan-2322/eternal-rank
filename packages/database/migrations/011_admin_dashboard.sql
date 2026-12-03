CREATE TABLE er.admin_staff (
 user_id uuid PRIMARY KEY REFERENCES er.users(id),
 scope text NOT NULL CHECK(scope IN ('moderator','auditor'))
);
-- @split
ALTER TABLE er.audit_events DROP CONSTRAINT audit_events_action_check;
-- @split
ALTER TABLE er.audit_events ADD COLUMN detail jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(detail)='object');
-- @split
ALTER TABLE er.audit_events ADD CONSTRAINT audit_events_action_check CHECK(action IN ('bootstrap','invite_issued','invite_revoked','account_suspended','account_restored','staff_changed'));
-- @split
GRANT SELECT ON er.admin_staff,er.audit_events TO eternal_app;
-- @split
CREATE FUNCTION er.admin_change(session_hash text,target uuid,operation text,value text,reason text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE actor uuid; actor_role text; actor_status text; actor_scope text; target_role text; target_status text; target_scope text;
BEGIN
 PERFORM pg_advisory_xact_lock(874312);
 SELECT u.id,u.role,u.status,s.scope INTO actor,actor_role,actor_status,actor_scope FROM er.sessions ses JOIN er.users u ON u.id=ses.user_id LEFT JOIN er.admin_staff s ON s.user_id=u.id WHERE ses.token_hash=session_hash AND ses.revoked_at IS NULL AND ses.expires_at>clock_timestamp();
 IF actor_status IS DISTINCT FROM 'active' OR NOT (actor_role='admin' OR COALESCE(actor_scope,'')='moderator') THEN RETURN 'FORBIDDEN'; END IF;
 SELECT u.role,u.status,s.scope INTO target_role,target_status,target_scope FROM er.users u LEFT JOIN er.admin_staff s ON s.user_id=u.id WHERE u.id=target;
 IF target_role IS NULL THEN RETURN 'NOT_FOUND'; END IF;
 IF target=actor OR target_role='admin' THEN RETURN 'PROTECTED_ACCOUNT'; END IF;
 IF operation='status' THEN
  IF actor_role<>'admin' AND target_scope IS NOT NULL THEN RETURN 'PROTECTED_ACCOUNT'; END IF;
  IF ((value='suspended' AND reason IN ('rule_violation','security_review')) OR (value='active' AND reason='appeal_resolved')) IS NOT TRUE THEN RETURN 'INVALID_INPUT'; END IF;
  IF target_status=value THEN RETURN 'UNCHANGED'; END IF;
  UPDATE er.users SET status=value WHERE id=target;
  IF value='suspended' THEN UPDATE er.sessions SET revoked_at=clock_timestamp() WHERE user_id=target AND revoked_at IS NULL; END IF;
  INSERT INTO er.audit_events(actor_id,action,target_id,detail) VALUES(actor,CASE WHEN value='suspended' THEN 'account_suspended' ELSE 'account_restored' END,target,jsonb_build_object('before',target_status,'after',value,'reason',reason));
 ELSIF operation='staff' THEN
  IF actor_role<>'admin' THEN RETURN 'FORBIDDEN'; END IF;
  IF ((value IN ('moderator','auditor') AND reason='staff_assignment' AND target_status='active') OR (value='none' AND reason='staff_removal')) IS NOT TRUE THEN RETURN 'INVALID_INPUT'; END IF;
  IF COALESCE(target_scope,'none')=value THEN RETURN 'UNCHANGED'; END IF;
  IF value='none' THEN DELETE FROM er.admin_staff WHERE user_id=target; ELSE INSERT INTO er.admin_staff(user_id,scope) VALUES(target,value) ON CONFLICT(user_id) DO UPDATE SET scope=EXCLUDED.scope; END IF;
  UPDATE er.sessions SET revoked_at=clock_timestamp() WHERE user_id=target AND revoked_at IS NULL;
  INSERT INTO er.audit_events(actor_id,action,target_id,detail) VALUES(actor,'staff_changed',target,jsonb_build_object('before',COALESCE(target_scope,'none'),'after',value,'reason',reason));
 ELSE RETURN 'INVALID_INPUT'; END IF;
 RETURN 'OK';
END $fn$;
-- @split
REVOKE ALL ON FUNCTION er.admin_change(text,uuid,text,text,text) FROM PUBLIC;
-- @split
GRANT EXECUTE ON FUNCTION er.admin_change(text,uuid,text,text,text) TO eternal_app;
-- @split
REVOKE INSERT(actor_id,action,target_id) ON er.audit_events FROM eternal_app;
-- @split
REVOKE INSERT(token_hash,issued_by,expires_at),UPDATE(revoked_at) ON er.invites FROM eternal_app;
-- @split
CREATE FUNCTION er.admin_invite(session_hash text,operation text,target uuid,new_hash text) RETURNS TABLE(code text,invite_id uuid,expiry timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE actor uuid; iid uuid; exp_at timestamptz;
BEGIN
 PERFORM pg_advisory_xact_lock(874312);
 SELECT u.id INTO actor FROM er.sessions s JOIN er.users u ON u.id=s.user_id WHERE s.token_hash=session_hash AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp() AND u.status='active' AND u.role='admin';
 IF actor IS NULL THEN RETURN QUERY SELECT 'FORBIDDEN'::text,NULL::uuid,NULL::timestamptz; RETURN; END IF;
 IF operation='issue' AND target IS NULL AND new_hash IS NOT NULL AND length(new_hash)=64 AND new_hash !~ '[^0-9a-f]' THEN
  INSERT INTO er.invites AS i(token_hash,issued_by,expires_at) VALUES(new_hash,actor,clock_timestamp()+interval '7 days') RETURNING i.id,i.expires_at INTO iid,exp_at;
  INSERT INTO er.audit_events(actor_id,action,target_id) VALUES(actor,'invite_issued',iid);
 ELSIF operation='revoke' AND target IS NOT NULL AND new_hash IS NULL THEN
  UPDATE er.invites AS i SET revoked_at=clock_timestamp() WHERE i.id=target AND i.revoked_at IS NULL AND i.redeemed_at IS NULL RETURNING i.id,i.expires_at INTO iid,exp_at;
  IF iid IS NULL THEN RETURN QUERY SELECT 'NOT_FOUND'::text,NULL::uuid,NULL::timestamptz; RETURN; END IF;
  INSERT INTO er.audit_events(actor_id,action,target_id) VALUES(actor,'invite_revoked',iid);
 ELSE RETURN QUERY SELECT 'INVALID_INPUT'::text,NULL::uuid,NULL::timestamptz; RETURN;
 END IF;
 RETURN QUERY SELECT 'OK'::text,iid,exp_at;
END $fn$;
-- @split
REVOKE ALL ON FUNCTION er.admin_invite(text,text,uuid,text) FROM PUBLIC;
-- @split
GRANT EXECUTE ON FUNCTION er.admin_invite(text,text,uuid,text) TO eternal_app;
-- @split
INSERT INTO er.schema_migrations(version) VALUES(11);
