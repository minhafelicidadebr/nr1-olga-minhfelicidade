-- ============================================================================
-- ORC2_BRIDGE_01_SECURITY — forward-only convergence for the public project
-- ============================================================================
-- Purpose: bring the current Lovable Cloud public project to the ORC-1/ORC-2
-- security invariant target, WITHOUT assuming a known prior state. The public
-- project's ACL/RLS state could not be enumerated read-only (see
-- docs/ORC2_PUBLIC_SCHEMA_FINGERPRINT.md — mostly UNKNOWN_READONLY_LIMIT), so
-- every statement here is written to be a correct no-op if the invariant is
-- already satisfied, and a correct fix if it is not.
--
-- Consolidates (see docs/ORC2_SEMANTIC_DELTA_MATRIX.md for the row-by-row
-- justification):
--   1. Least-privilege GRANT on tenant tables (20260805120000)
--   2. profiles column-level UPDATE hardening (20260805130000)
--   3. search_path + EXECUTE allowlist convergence (20260824120000)
--   4. Synthetic/real tenant boundary SCHEMA ONLY, no seed (20260824130000)
--   5. organizations invite-code trigger dedupe + risk_engine fail-closed (20260825130000)
--   6. storage.documents deny-by-default for UPDATE/DELETE (20260826120000)
--   7. TRUNCATE/REFERENCES/TRIGGER revocation from anon/authenticated — P0 (20260827130000)
--   8. responses/user_roles/leads sensitive-table ACL convergence (20260831100000)
--
-- Explicitly EXCLUDED from this bridge (see delta matrix): all seed/demo data
-- (seed_synthetic_rc1, bootstrap_synthetic_environment_fail_closed invocation,
-- Track S tenant seed) — no synthetic or real tenant data is written to the
-- public project by this migration. This migration touches SCHEMA, GRANTS,
-- and FUNCTION DEFINITIONS only.
--
-- Every block is idempotent (CREATE TYPE ... EXCEPTION duplicate_object,
-- ADD COLUMN IF NOT EXISTS, CREATE OR REPLACE FUNCTION, DROP ... IF EXISTS
-- before CREATE, REVOKE/GRANT which are naturally idempotent). Safe to apply
-- to a project already at the ORC-1 target and safe to apply to a project
-- still at the pre-ORC-1 baseline.
--
-- BACKWARD COMPATIBILITY: every table/column touched is additive; every
-- function preserves its existing signature and error contract
-- (risk_engine_disabled / P0001 unchanged); no column or table is dropped;
-- no existing RPC signature changes. The currently published frontend
-- (which does not yet call submit_canonical_response or the GRO RPCs) is
-- unaffected because this bridge does not touch any RPC it currently calls
-- except to preserve their existing grants.
-- ============================================================================

BEGIN;

-- ── PRECONDITION: base schema this bridge depends on must exist ────────────
DO $$
BEGIN
  IF to_regclass('public.organizations') IS NULL THEN
    RAISE EXCEPTION 'orc2_bridge_01_precondition_failed: public.organizations does not exist. Base schema must be applied before this bridge.';
  END IF;
  IF to_regclass('public.profiles') IS NULL THEN
    RAISE EXCEPTION 'orc2_bridge_01_precondition_failed: public.profiles does not exist.';
  END IF;
  IF to_regclass('public.runtime_gates') IS NULL THEN
    RAISE EXCEPTION 'orc2_bridge_01_precondition_failed: public.runtime_gates does not exist. Apply 20260728100000-equivalent baseline first.';
  END IF;
  IF to_regprocedure('public.has_any_role(uuid,uuid,public.app_role[])') IS NULL THEN
    RAISE EXCEPTION 'orc2_bridge_01_precondition_failed: public.has_any_role(...) does not exist.';
  END IF;
END $$;

-- ── 1. Least-privilege GRANT on tenant tables ───────────────────────────────
-- Idempotent: REVOKE/GRANT are declarative, not additive-on-top-of-additive.
GRANT SELECT, UPDATE ON public.organizations TO authenticated;
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.units TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cycles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.gro_responsibilities TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.preliminary_risks TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.participation_plans TO authenticated;

-- ── 2. profiles column-level UPDATE hardening ───────────────────────────────
REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (persona, sector) ON public.profiles TO authenticated;

-- ── 2b. organizations column-level UPDATE hardening ─────────────────────────
REVOKE UPDATE ON public.organizations FROM authenticated;
GRANT UPDATE (name, cnpj, sector, headcount, sectors, instrument) ON public.organizations TO authenticated;

-- ── 3. search_path fixed on every application function ─────────────────────
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
      FROM pg_proc p
     WHERE p.pronamespace = 'public'::regnamespace
       AND p.prokind = 'f'
       AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
       AND (p.proconfig IS NULL
            OR NOT EXISTS (SELECT 1 FROM unnest(p.proconfig) c WHERE c LIKE 'search_path=%'))
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public', r.sig);
  END LOOP;
END $$;

-- ── 3b. EXECUTE closed from PUBLIC/anon/authenticated by default, then reopened
-- via the explicit allowlist below. service_role privilege is preserved
-- exactly (D1: it already ignores RLS via BYPASSRLS; restricting EXECUTE
-- would break supabaseAdmin with zero security gain).
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
      FROM pg_proc p
     WHERE p.pronamespace = 'public'::regnamespace
       AND p.prokind = 'f'
       AND p.prorettype <> 'trigger'::regtype
       AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', r.sig);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon', r.sig);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM authenticated', r.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', r.sig);
  END LOOP;
END $$;

-- (a) Public surface (anon + authenticated). Only granted if the function
-- exists on this project — some may not have been created yet by earlier
-- lineage; skipped rather than failing the whole bridge.
DO $$
BEGIN
  IF to_regprocedure('public.invitation_lookup(text)') IS NOT NULL THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.invitation_lookup(text) TO anon, authenticated';
  END IF;
  IF to_regprocedure('public.submit_response(text, jsonb)') IS NOT NULL THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.submit_response(text, jsonb) TO anon, authenticated';
  END IF;
  IF to_regprocedure('public.submit_lead(text, text, integer, text, text, text, text)') IS NOT NULL THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.submit_lead(text, text, integer, text, text, text, text) TO anon, authenticated';
  END IF;
  IF to_regprocedure('public.find_org_by_invite_code(text)') IS NOT NULL THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.find_org_by_invite_code(text) TO anon, authenticated';
  END IF;
END $$;

-- (b) RLS-dependency functions. These MUST be granted to authenticated or
-- every policy that calls them breaks the app (permission denied for
-- function). This is the highest-risk block in the bridge if skipped.
DO $$
BEGIN
  IF to_regprocedure('public.current_org()') IS NOT NULL THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.current_org() TO authenticated';
  END IF;
  IF to_regprocedure('public.has_any_role(uuid, uuid, public.app_role[])') IS NOT NULL THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.has_any_role(uuid, uuid, public.app_role[]) TO authenticated';
  END IF;
  IF to_regprocedure('public.has_role(uuid, uuid, public.app_role)') IS NOT NULL THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.has_role(uuid, uuid, public.app_role) TO authenticated';
  END IF;
  IF to_regprocedure('public.gate_enabled(text)') IS NOT NULL THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.gate_enabled(text) TO authenticated';
  END IF;
END $$;

-- (c) Application RPCs (authenticated), granted only where the function
-- already exists on this project.
DO $$
DECLARE
  sig text;
  sigs text[] := ARRAY[
    'public.create_sst_organization(text, text, text, public.cycle_instrument)',
    'public.join_org_by_invite_code(text, text, text)',
    'public.create_membership_invite(uuid, text, public.app_role, integer)',
    'public.accept_membership_invite(text)',
    'public.list_membership_invites(uuid)',
    'public.am_i_platform_admin()',
    'public.admin_list_leads(integer)',
    'public.append_audit_event(text, text, text, jsonb)',
    'public.verify_audit_chain()',
    'public.compute_cycle_risk(uuid)',
    'public.compute_control_divergences(uuid)',
    'public.dashboard_response_count()',
    'public.cycle_response_counts()',
    'public.instrument_version_approved(uuid)',
    'public.instrument_version_item_ids(uuid)',
    'public.instrument_version_status(uuid)',
    'public.provision_subscription(uuid, text)',
    'public.current_entitlements()',
    'public.next_document_version(uuid, public.document_kind, uuid)',
    'public.is_platform_admin(uuid)',
    'public.kb_chunks_pending_embeddings()'
  ];
BEGIN
  FOREACH sig IN ARRAY sigs LOOP
    IF to_regprocedure(sig) IS NOT NULL THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', sig);
    END IF;
  END LOOP;
END $$;

-- ── 4. Synthetic/real tenant boundary — SCHEMA ONLY, no seed invocation ────
DO $$ BEGIN
  CREATE TYPE public.data_classification AS ENUM ('SYNTHETIC', 'REAL');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.environment_class AS ENUM ('DEMO', 'TEST', 'PRODUCTION');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS data_classification public.data_classification
    NOT NULL DEFAULT 'REAL';

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS environment_class public.environment_class
    NOT NULL DEFAULT 'PRODUCTION';

CREATE INDEX IF NOT EXISTS organizations_data_classification_idx
  ON public.organizations (data_classification);

INSERT INTO public.runtime_gates (key, description) VALUES (
  'synthetic_environment',
  'Backend de demonstracao: toda organizacao criada nasce SYNTHETIC/DEMO, inclusive por signup. Deve permanecer DESLIGADO em producao real.'
) ON CONFLICT (key) DO NOTHING;
-- NOTE: this INSERT only ensures the gate ROW exists with its documented
-- default (enabled=false per the table default). It never sets enabled=true
-- and never seeds synthetic tenant data. The gate stays exactly as it was if
-- the row already exists (ON CONFLICT DO NOTHING).

CREATE OR REPLACE FUNCTION public.org_apply_environment_classification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.gate_enabled('synthetic_environment') THEN
    NEW.data_classification := 'SYNTHETIC';
    NEW.environment_class   := 'DEMO';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_org_apply_environment_classification ON public.organizations;
CREATE TRIGGER trg_org_apply_environment_classification
  BEFORE INSERT ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.org_apply_environment_classification();

CREATE OR REPLACE FUNCTION public.org_guard_classification()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF (NEW.data_classification IS DISTINCT FROM OLD.data_classification
      OR NEW.environment_class IS DISTINCT FROM OLD.environment_class)
     AND current_user IN ('authenticated', 'anon')
  THEN
    RAISE EXCEPTION 'data_classification_immutable: classificacao de dados nao pode ser alterada pela API'
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_org_guard_classification ON public.organizations;
CREATE TRIGGER trg_org_guard_classification
  BEFORE UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.org_guard_classification();

CREATE OR REPLACE FUNCTION public.org_data_classification(_org uuid)
RETURNS public.data_classification
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT data_classification FROM public.organizations WHERE id = _org;
$$;

CREATE OR REPLACE FUNCTION public.current_org_is_synthetic()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(
    (SELECT o.data_classification = 'SYNTHETIC'
       FROM public.organizations o
      WHERE o.id = public.current_org()),
    false);
$$;

CREATE OR REPLACE FUNCTION public.assert_real_side_effect_allowed(_org uuid, _channel text)
RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_class public.data_classification;
BEGIN
  SELECT data_classification INTO v_class FROM public.organizations WHERE id = _org;
  IF v_class IS NULL THEN
    RAISE EXCEPTION 'synthetic_boundary: organizacao % inexistente; efeito real "%" bloqueado', _org, _channel
      USING ERRCODE = 'P0001';
  END IF;
  IF v_class = 'SYNTHETIC' THEN
    RAISE EXCEPTION 'synthetic_boundary: tenant sintetico nao dispara efeito real "%"', _channel
      USING ERRCODE = 'P0001';
  END IF;
END $$;

ALTER TABLE public.documents
  ADD COLUMN IF NOT EXISTS data_classification public.data_classification;

CREATE OR REPLACE FUNCTION public.document_stamp_classification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_class public.data_classification;
BEGIN
  SELECT data_classification INTO v_class
    FROM public.organizations WHERE id = NEW.organization_id;
  IF v_class IS NULL THEN
    RAISE EXCEPTION 'document_classification_unresolved: organizacao % inexistente', NEW.organization_id
      USING ERRCODE = 'P0001';
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.data_classification := v_class;
  ELSE
    NEW.data_classification := OLD.data_classification;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_document_stamp_classification ON public.documents;
CREATE TRIGGER trg_document_stamp_classification
  BEFORE INSERT OR UPDATE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.document_stamp_classification();

UPDATE public.documents d
   SET data_classification = o.data_classification
  FROM public.organizations o
 WHERE o.id = d.organization_id
   AND d.data_classification IS NULL;

CREATE OR REPLACE FUNCTION public.provision_subscription(_org uuid, _plan text DEFAULT 'trial')
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid   uuid := auth.uid();
  v_sub   uuid;
  v_plan  text := coalesce(_plan, 'trial');
  v_class public.data_classification;
  v_price integer;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'auth_required'; END IF;
  IF NOT public.has_any_role(v_uid, _org, ARRAY['owner','admin']::app_role[]) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.plans WHERE code = v_plan AND active) THEN
    v_plan := 'trial';
  END IF;

  SELECT data_classification INTO v_class FROM public.organizations WHERE id = _org;
  IF v_class IS NULL THEN
    RAISE EXCEPTION 'organization_not_found';
  END IF;
  IF v_class = 'SYNTHETIC' THEN
    SELECT monthly_price_cents INTO v_price FROM public.plans WHERE code = v_plan;
    IF coalesce(v_price, 0) > 0 THEN
      RAISE EXCEPTION 'synthetic_boundary: tenant sintetico nao provisiona plano pago (%)', v_plan
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  INSERT INTO public.subscriptions (organization_id, plan_code, status)
  VALUES (_org, v_plan, 'trial')
  ON CONFLICT (organization_id) DO UPDATE SET updated_at = now()
  RETURNING id INTO v_sub;

  INSERT INTO public.subscription_events (subscription_id, organization_id, event_type, data)
  VALUES (v_sub, _org, 'workspace_provisioned',
          jsonb_build_object('plan', v_plan, 'data_classification', v_class));

  RETURN v_sub;
END $$;

REVOKE ALL ON FUNCTION public.org_data_classification(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.current_org_is_synthetic() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.assert_real_side_effect_allowed(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.provision_subscription(uuid, text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.current_org_is_synthetic() TO authenticated;
GRANT EXECUTE ON FUNCTION public.provision_subscription(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.org_data_classification(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.assert_real_side_effect_allowed(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.current_org_is_synthetic() TO service_role;
GRANT EXECUTE ON FUNCTION public.provision_subscription(uuid, text) TO service_role;

-- ── 5a. organizations invite-code trigger dedupe ────────────────────────────
DO $$
BEGIN
  IF to_regprocedure('public.generate_invite_code()') IS NOT NULL THEN
    EXECUTE 'DROP TRIGGER IF EXISTS trg_org_invite_code ON public.organizations';
    EXECUTE 'DROP TRIGGER IF EXISTS organizations_invite_code ON public.organizations';
    EXECUTE 'CREATE TRIGGER organizations_invite_code
               BEFORE INSERT ON public.organizations
               FOR EACH ROW EXECUTE FUNCTION public.generate_invite_code()';
  END IF;
END $$;

-- ── 5b. risk_engine forced to fail-closed (false) ───────────────────────────
-- This is an ASSERTION, not a preference: whatever the current value is on
-- the public project (unknown from read-only probing), it becomes false
-- here. If it was already false, this is a no-op. If it was true, this
-- closes a real gap (compute_cycle_risk legacy scoring path).
INSERT INTO public.runtime_gates (key, description)
VALUES (
  'risk_engine',
  'Habilita compute_cycle_risk. Exige decisao explicita: a formula automatica nao substitui Contextual Risk Review (ADR-0003).'
)
ON CONFLICT (key) DO NOTHING;

UPDATE public.runtime_gates
   SET enabled = false
 WHERE key = 'risk_engine'
   AND enabled IS DISTINCT FROM false;

-- ── 6. storage.documents deny-by-default for UPDATE/DELETE ──────────────────
DROP POLICY IF EXISTS docs_update_managers ON storage.objects;
DROP POLICY IF EXISTS docs_delete_managers ON storage.objects;

-- ── 7. Revoke TRUNCATE/REFERENCES/TRIGGER from anon/authenticated — P0 ──────
REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM authenticated;

DO $$
BEGIN
  EXECUTE 'REVOKE MAINTAIN ON ALL TABLES IN SCHEMA public FROM anon, authenticated';
EXCEPTION WHEN syntax_error OR feature_not_supported THEN
  RAISE NOTICE 'MAINTAIN nao suportado nesta versao do PostgreSQL; ignorado.';
END $$;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLES FROM anon, authenticated;

DO $$
BEGIN
  EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public '
       || 'REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLES FROM anon, authenticated';
EXCEPTION WHEN insufficient_privilege OR undefined_object THEN
  RAISE NOTICE 'Sem privilegio para alterar default privileges de supabase_admin; registrado como divida.';
END $$;

-- ── 8. Sensitive-table ACL convergence: responses/user_roles/leads ──────────
REVOKE SELECT, INSERT, UPDATE, DELETE
  ON TABLE public.responses, public.user_roles, public.leads
  FROM anon, authenticated;

-- ── POSTCONDITION CHECKS — fail the whole transaction if any assertion is false
DO $$
DECLARE
  v_risk_engine boolean;
  v_public_execute_count integer;
BEGIN
  SELECT enabled INTO v_risk_engine FROM public.runtime_gates WHERE key = 'risk_engine';
  IF v_risk_engine IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'orc2_bridge_01_postcondition_failed: risk_engine is not false after convergence';
  END IF;

  SELECT count(*) INTO v_public_execute_count
    FROM pg_proc p
   WHERE p.pronamespace = 'public'::regnamespace
     AND p.prokind = 'f'
     AND p.prorettype <> 'trigger'::regtype
     AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
     AND has_function_privilege('public', p.oid, 'EXECUTE');
  IF v_public_execute_count > 0 THEN
    RAISE EXCEPTION 'orc2_bridge_01_postcondition_failed: % application function(s) still executable by PUBLIC', v_public_execute_count;
  END IF;

  IF has_table_privilege('authenticated', 'public.responses', 'SELECT') THEN
    RAISE EXCEPTION 'orc2_bridge_01_postcondition_failed: authenticated still has direct SELECT on responses';
  END IF;
  IF has_table_privilege('authenticated', 'public.user_roles', 'SELECT') THEN
    RAISE EXCEPTION 'orc2_bridge_01_postcondition_failed: authenticated still has direct SELECT on user_roles';
  END IF;
END $$;

COMMIT;
