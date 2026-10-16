-- FIX: "Não foi possível gerar o convite. Verifique sua permissão e tente
-- novamente." reproduced directly with a real org owner: table
-- public.invitations was created (migration 20260512201741) with RLS
-- policies (invitations_select_org, invitations_write_managers) but NEVER
-- received a GRANT to authenticated at all — neither at creation nor in the
-- later least-privilege grant sweep (20260805120000_grants_least_privilege_
-- tenant_tables.sql), which covered organizations/cycles/etc. but omitted
-- invitations. RLS policies do not substitute for table grants in Postgres;
-- without GRANT, INSERT is rejected before RLS is ever evaluated, regardless
-- of role. Confirmed with a direct repro: an authenticated owner inserting a
-- row that satisfies invitations_write_managers still gets
-- "permission denied for table invitations" (42501).
--
-- Fix: grant exactly what the existing RLS policies already gate and what
-- the product's own client code performs — SELECT (list invitations) and
-- INSERT (create invitation). No UPDATE/DELETE grant is added: no shipped
-- client code performs either, so granting them now would be unused surface
-- area, not a proven need. RLS remains the sole authorization boundary
-- (owner/admin/manager only, tenant-scoped) — this migration does not
-- change, weaken, or bypass any policy; it only unblocks the grant layer
-- that RLS depends on.
BEGIN;

DO $$
BEGIN
  IF to_regclass('public.invitations') IS NULL THEN
    RAISE EXCEPTION 'invitations_grant_fix_precondition_failed: invitations missing';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='invitations'
      AND policyname='invitations_write_managers'
  ) THEN
    RAISE EXCEPTION 'invitations_grant_fix_precondition_failed: invitations_write_managers policy missing';
  END IF;
END $$;

-- Reconcile any pre-existing direct ACL before granting the required DML.
-- This keeps the migration safe when applied over a database whose ACL drifted
-- from the migration history; UPDATE/DELETE are not part of the client contract.
REVOKE UPDATE, DELETE ON TABLE public.invitations FROM authenticated;

GRANT SELECT, INSERT ON public.invitations TO authenticated;

DO $$
BEGIN
  IF NOT has_table_privilege('authenticated', 'public.invitations', 'SELECT') THEN
    RAISE EXCEPTION 'invitations_grant_fix_postcondition_failed: authenticated cannot SELECT';
  END IF;
  IF NOT has_table_privilege('authenticated', 'public.invitations', 'INSERT') THEN
    RAISE EXCEPTION 'invitations_grant_fix_postcondition_failed: authenticated cannot INSERT';
  END IF;
  IF has_table_privilege('authenticated', 'public.invitations', 'UPDATE') THEN
    RAISE EXCEPTION 'invitations_grant_fix_postcondition_failed: authenticated unexpectedly gained UPDATE';
  END IF;
  IF has_table_privilege('authenticated', 'public.invitations', 'DELETE') THEN
    RAISE EXCEPTION 'invitations_grant_fix_postcondition_failed: authenticated unexpectedly gained DELETE';
  END IF;
  IF has_table_privilege('anon', 'public.invitations', 'SELECT,INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'invitations_grant_fix_postcondition_failed: anon gained direct table access';
  END IF;
END $$;

COMMIT;
