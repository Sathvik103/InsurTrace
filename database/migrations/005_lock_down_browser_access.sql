-- 005: browsers may not write to the database. Idempotent. Apply after 004.
--
-- The website uses Supabase only for sign-in; every read and write goes through
-- the API, which uses the service role and checks access itself. Yet the public
-- key could still write to these tables directly, and "profile_update_self" let
-- any signed-in user set their own role to ADMIN. This removes that path.

-- 1. Remove every rule that let a browser write.
DROP POLICY IF EXISTS "profile_update_self" ON public.profiles;
DROP POLICY IF EXISTS "org_admin" ON public.organizations;  -- admins still read through org_select
DROP POLICY IF EXISTS "policy_insert" ON public.policies;
DROP POLICY IF EXISTS "claim_insert" ON public.claims;
DROP POLICY IF EXISTS "claim_update" ON public.claims;

-- 2. Remove the permissions too, so a future rule can't reopen it by accident.
--    Signed-out visitors get nothing. Signed-in users keep read access, limited by RLS.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN
  ON ALL TABLES IN SCHEMA public FROM authenticated;

-- Tables added later start closed to browsers. (Functions do not: revoke each one.)
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;

-- 3. Move the RLS helpers out of the public API. The rules refer to them by
--    identity, not name, so they keep working. Signed-in users still need
--    EXECUTE because their reads run these rules.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;
DO $$
BEGIN
  IF to_regprocedure('public.get_user_role()') IS NOT NULL THEN
    ALTER FUNCTION public.get_user_role() SET SCHEMA private;
  END IF;
  IF to_regprocedure('public.get_user_org_id()') IS NOT NULL THEN
    ALTER FUNCTION public.get_user_org_id() SET SCHEMA private;
  END IF;
END $$;
REVOKE EXECUTE ON FUNCTION private.get_user_role(), private.get_user_org_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.get_user_role(), private.get_user_org_id() TO authenticated, service_role;

-- 4. Trigger functions are run by the database, never called directly.
REVOKE EXECUTE ON FUNCTION public.handle_new_user(), public.sync_organization_type(),
  public.integrity_log_is_append_only() FROM PUBLIC, anon, authenticated;
