-- ============================================================================
-- P2.1 fix — can_write_gro_actions(): no-arg capability probe for the UI
-- ----------------------------------------------------------------------------
-- The UI must tell "no evidence exists" apart from "evidence not visible to
-- this role" so an RLS-filtered empty read is never shown as "ação sem
-- evidência". It needs to know whether the caller holds `action_write` in
-- their own organization.
--
-- `user_roles` has NO table-level GRANT to `authenticated` (deliberate
-- least-privilege; only RLS-bearing tenant tables were granted), so the client
-- cannot read it directly. Rather than widen that grant, this thin wrapper
-- reuses the existing SECURITY DEFINER predicate `operational_role_allowed`
-- against `current_org()`. It exposes a single boolean and nothing else; it
-- grants no new access and no row visibility, and every write still goes
-- through the governed RPCs under their own checks.
--
-- Local/CI only. No remote apply.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.can_write_gro_actions()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.operational_role_allowed(public.current_org(), 'action_write');
$$;

REVOKE ALL ON FUNCTION public.can_write_gro_actions() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_write_gro_actions() TO authenticated;
-- service_role keeps EXECUTE (BYPASSRLS backend; see test 10 bloco 4b). The
-- REVOKE ALL above dropped the inherited grant, so re-grant it explicitly.
GRANT EXECUTE ON FUNCTION public.can_write_gro_actions() TO service_role;

COMMENT ON FUNCTION public.can_write_gro_actions() IS
  'P2.1 UI capability probe: true when the caller holds action_write (owner/admin/manager) in current_org(). Reuses operational_role_allowed; exposes only a boolean. Lets the UI distinguish "no evidence" from "evidence not visible to this role".';
