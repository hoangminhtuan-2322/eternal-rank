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
CREATE FUNCTION er.admin_change(actor uuid,target uuid,operation text,value text,reason text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE actor_role text; actor_status text; actor_scope text; target_role text; target_status text; target_scope text;
BEGIN
 PERFORM pg_advisory_xact_lock(874312);
 SELECT u.role,u.status,s.scope INTO actor_role,actor_status,actor_scope FROM er.users u LEFT JOIN er.admin_staff s ON s.user_id=u.id WHERE u.id=actor;
 IF actor_status IS DISTINCT FROM 'active' OR NOT (actor_role='admin' OR COALESCE(actor_scope,'')='moderator') THEN RETURN 'FORBIDDEN'; END IF;
 SELECT u.role,u.status,s.scope INTO target_role,target_status,target_scope FROM er.users u LEFT JOIN er.admin_staff s ON s.user_id=u.id WHERE u.id=target;
 IF target_role IS NULL THEN RETURN 'NOT_FOUND'; END IF;
 IF target=actor OR target_role='admin' THEN RETURN 'PROTECTED_ACCOUNT'; END IF;
 IF operation='status' THEN
  IF actor_role<>'admin' AND target_scope IS NOT NULL THEN RETURN 'PROTECTED_ACCOUNT'; END IF;
  IF NOT ((value='suspended' AND reason IN ('rule_violation','security_review')) OR (value='active' AND reason='appeal_resolved')) THEN RETURN 'INVALID_INPUT'; END IF;
  IF target_status=value THEN RETURN 'UNCHANGED'; END IF;
  UPDATE er.users SET status=value WHERE id=target;
  IF value='suspended' THEN UPDATE er.sessions SET revoked_at=clock_timestamp() WHERE user_id=target AND revoked_at IS NULL; END IF;
  INSERT INTO er.audit_events(actor_id,action,target_id,detail) VALUES(actor,CASE WHEN value='suspended' THEN 'account_suspended' ELSE 'account_restored' END,target,jsonb_build_object('before',target_status,'after',value,'reason',reason));
 ELSIF operation='staff' THEN
  IF actor_role<>'admin' THEN RETURN 'FORBIDDEN'; END IF;
  IF NOT ((value IN ('moderator','auditor') AND reason='staff_assignment' AND target_status='active') OR (value='none' AND reason='staff_removal')) THEN RETURN 'INVALID_INPUT'; END IF;
  IF COALESCE(target_scope,'none')=value THEN RETURN 'UNCHANGED'; END IF;
  IF value='none' THEN DELETE FROM er.admin_staff WHERE user_id=target; ELSE INSERT INTO er.admin_staff(user_id,scope) VALUES(target,value) ON CONFLICT(user_id) DO UPDATE SET scope=EXCLUDED.scope; END IF;
  UPDATE er.sessions SET revoked_at=clock_timestamp() WHERE user_id=target AND revoked_at IS NULL;
  INSERT INTO er.audit_events(actor_id,action,target_id,detail) VALUES(actor,'staff_changed',target,jsonb_build_object('before',COALESCE(target_scope,'none'),'after',value,'reason',reason));
 ELSE RETURN 'INVALID_INPUT'; END IF;
 RETURN 'OK';
END $fn$;
-- @split
REVOKE ALL ON FUNCTION er.admin_change(uuid,uuid,text,text,text) FROM PUBLIC;
-- @split
GRANT EXECUTE ON FUNCTION er.admin_change(uuid,uuid,text,text,text) TO eternal_app;
-- @split
INSERT INTO er.schema_migrations(version) VALUES(11);
