-- INVITATION_LOOKUP_DATA_CLASSIFICATION — expose cycle classification to the
-- respondent-facing lookup so the client can render the correct consent flow
-- (CanonicalInstrumentFlow for synthetic, RealPilotConsentFlow for
-- real_worker) without granting any new table access. Read-only, additive
-- column on an existing SECURITY DEFINER function; does not change who can
-- call it, what it can see, or any RLS/grant boundary.
BEGIN;

DO $$
BEGIN
  IF to_regprocedure('public.invitation_lookup(text)') IS NULL THEN
    RAISE EXCEPTION 'invitation_lookup_precondition_failed: public.invitation_lookup missing';
  END IF;
END $$;

-- Adding a column changes the RETURNS TABLE shape; CREATE OR REPLACE cannot
-- alter an existing function's return type, so the old signature must be
-- dropped first. Grants are re-applied explicitly right after, so there is
-- no window where anon/authenticated lose access to an existing capability.
DROP FUNCTION IF EXISTS public.invitation_lookup(text);

-- CREATE OR REPLACE cannot change the return signature of an existing
-- function (adding a column to RETURNS TABLE requires a drop first).
DROP FUNCTION IF EXISTS public.invitation_lookup(text);

CREATE FUNCTION public.invitation_lookup(_token text)
RETURNS TABLE(
  cycle_id uuid, cycle_name text, instrument cycle_instrument, unit_id uuid, unit_name text,
  organization_name text, uses_remaining integer, expired boolean, instrument_version_id uuid,
  data_classification text
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT
    c.id, c.name, c.instrument,
    u.id, u.name, o.name,
    GREATEST(i.max_uses - i.uses, 0),
    (i.expires_at IS NOT NULL AND i.expires_at < now()),
    c.instrument_version_id,
    c.data_classification
  FROM public.invitations i
  JOIN public.cycles c ON c.id = i.cycle_id
  JOIN public.organizations o ON o.id = i.organization_id
  LEFT JOIN public.units u ON u.id = i.unit_id
  WHERE i.token = _token
  LIMIT 1;
$$;

-- A fresh CREATE FUNCTION (required by the DROP above) reinstates Postgres's
-- default ACL: EXECUTE granted to PUBLIC. Close that explicitly before
-- regranting only the intended roles, matching every other function in this
-- codebase (see 10_execute_allowlist.test.sql's own warning about this exact
-- footgun).
REVOKE ALL ON FUNCTION public.invitation_lookup(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.invitation_lookup(text) TO anon, authenticated, service_role;

DO $$
BEGIN
  IF NOT has_function_privilege('anon', 'public.invitation_lookup(text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'invitation_lookup_postcondition_failed: anon lost EXECUTE on invitation_lookup';
  END IF;
  IF has_function_privilege('public', 'public.invitation_lookup(text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'invitation_lookup_postcondition_failed: PUBLIC gained default EXECUTE after DROP+CREATE';
  END IF;
END $$;

COMMIT;
