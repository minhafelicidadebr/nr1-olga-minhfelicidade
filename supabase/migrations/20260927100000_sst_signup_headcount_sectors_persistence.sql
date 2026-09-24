-- FIX: SST signup collects "Nº de colaboradores" (headcount) and multiple
-- "Setores de atuação" (sectors) in step 2 of /signup/sst, but
-- create_sst_organization(text,text,text,cycle_instrument) never accepted
-- either value. headcount silently stayed at its column default (0), and
-- the multi-select sectors were joined into a single comma string written
-- only to organizations.sector (singular text) — never to organizations.
-- sectors (text[]), which is the column /company's sector-tag UI actually
-- reads and edits. Root cause: signup form -> src/lib/signup.ts's
-- PendingProvision/createOrgForSST -> this RPC never carried the two values
-- through at all, in either direction.
--
-- Fix: extend the RPC to accept _headcount and _sectors, and persist them
-- verbatim into the existing columns. Argument list changes require drop +
-- create (CREATE OR REPLACE cannot add parameters without ambiguity risk
-- across overloads), matching the established pattern in migration
-- 20260917120000. No RLS, grant boundary, table, or authorization change.
BEGIN;

DO $$
BEGIN
  IF to_regprocedure('public.create_sst_organization(text,text,text,cycle_instrument)') IS NULL THEN
    RAISE EXCEPTION 'sst_signup_persistence_precondition_failed: create_sst_organization missing';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema='public' AND table_name='organizations' AND column_name='headcount'
  ) THEN
    RAISE EXCEPTION 'sst_signup_persistence_precondition_failed: organizations.headcount missing';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema='public' AND table_name='organizations' AND column_name='sectors'
  ) THEN
    RAISE EXCEPTION 'sst_signup_persistence_precondition_failed: organizations.sectors missing';
  END IF;
END $$;

DROP FUNCTION IF EXISTS public.create_sst_organization(text, text, text, public.cycle_instrument);

CREATE FUNCTION public.create_sst_organization(
  _name text,
  _cnpj text DEFAULT NULL,
  _sector text DEFAULT NULL,
  _instrument public.cycle_instrument DEFAULT 'copsoq_short'::public.cycle_instrument,
  _headcount integer DEFAULT NULL,
  _sectors text[] DEFAULT NULL
)
RETURNS TABLE(id uuid, invite_code text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_org_id uuid;
  v_invite_code text;
  v_headcount integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'auth_required';
  END IF;

  IF NULLIF(trim(_name), '') IS NULL THEN
    RAISE EXCEPTION 'organization_name_required';
  END IF;

  -- Defensive bound: headcount is a display/context field, never used in any
  -- security or governance decision. Clamp instead of rejecting so a typo
  -- never blocks onboarding.
  v_headcount := GREATEST(COALESCE(_headcount, 0), 0);

  INSERT INTO public.organizations (name, cnpj, sector, instrument, headcount, sectors)
  VALUES (
    trim(_name),
    NULLIF(regexp_replace(COALESCE(_cnpj, ''), '[^0-9]', '', 'g'), ''),
    NULLIF(trim(COALESCE(_sector, '')), ''),
    _instrument,
    v_headcount,
    COALESCE(_sectors, ARRAY[]::text[])
  )
  RETURNING organizations.id, organizations.invite_code
  INTO v_org_id, v_invite_code;

  UPDATE public.profiles
     SET organization_id = v_org_id,
         persona = 'sst',
         sector = NULLIF(trim(COALESCE(_sector, '')), ''),
         updated_at = now()
   WHERE profiles.id = v_uid;

  IF NOT FOUND THEN
    INSERT INTO public.profiles (id, full_name, organization_id, persona, sector)
    VALUES (v_uid, NULL, v_org_id, 'sst', NULLIF(trim(COALESCE(_sector, '')), ''));
  END IF;

  INSERT INTO public.user_roles (user_id, organization_id, role)
  VALUES (v_uid, v_org_id, 'owner')
  ON CONFLICT (user_id, organization_id, role) DO NOTHING;

  RETURN QUERY SELECT v_org_id, v_invite_code;
END;
$$;

-- A fresh CREATE FUNCTION reinstates Postgres's default PUBLIC-EXECUTE ACL;
-- close that explicitly before regranting only the original intended roles.
-- service_role is included deliberately: it inherited EXECUTE from PUBLIC's
-- default grant before this DROP+CREATE (see test 10_execute_allowlist's
-- explicit "service_role keeps EXECUTE on every application function"
-- invariant — service_role already bypasses RLS, so restricting its
-- function ACL would only break backend paths without reducing its reach).
REVOKE ALL ON FUNCTION public.create_sst_organization(text, text, text, public.cycle_instrument, integer, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_sst_organization(text, text, text, public.cycle_instrument, integer, text[]) TO authenticated, service_role;

DO $$
BEGIN
  IF to_regprocedure('public.create_sst_organization(text,text,text,cycle_instrument,integer,text[])') IS NULL THEN
    RAISE EXCEPTION 'sst_signup_persistence_postcondition_failed: function missing after redefinition';
  END IF;
  IF has_function_privilege('anon', 'public.create_sst_organization(text,text,text,cycle_instrument,integer,text[])', 'EXECUTE') THEN
    RAISE EXCEPTION 'sst_signup_persistence_postcondition_failed: anon can execute';
  END IF;
  IF has_function_privilege('public', 'public.create_sst_organization(text,text,text,cycle_instrument,integer,text[])', 'EXECUTE') THEN
    RAISE EXCEPTION 'sst_signup_persistence_postcondition_failed: PUBLIC gained default EXECUTE after DROP+CREATE';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.create_sst_organization(text,text,text,cycle_instrument,integer,text[])', 'EXECUTE') THEN
    RAISE EXCEPTION 'sst_signup_persistence_postcondition_failed: authenticated cannot execute';
  END IF;
  IF NOT has_function_privilege('service_role', 'public.create_sst_organization(text,text,text,cycle_instrument,integer,text[])', 'EXECUTE') THEN
    RAISE EXCEPTION 'sst_signup_persistence_postcondition_failed: service_role lost EXECUTE (must keep it per the explicit decision in 10_execute_allowlist.test.sql)';
  END IF;
END $$;

COMMIT;
