# ORC-2 H1 Manual SQL Editor Execution Packet

Status: **PREPARED, NOT EXECUTED.** This is a manual execution packet for the
human operator to run directly in Lovable Cloud → SQL Editor, one block at a
time, in order. No command in this document has been run against the public
project. This packet does not itself authorize execution.

Target project: `taoxjkinvloceuoqewci` (current public Lovable Cloud project).

## Baseline classification note

The counts below (`organizations=2`, `profiles=2`, `user_roles=2`, `leads=5`,
`cycles=0`, `responses=0`, `risk_scores=0`) are classified as
**EXPECTED_ADMIN_BASELINE** — a baseline confirmed through a separate,
already-authorized administrative channel, not derived from this agent's own
probing.

This is explicitly **not** the same thing as the read-only anon-key fingerprint
captured earlier in `docs/ORC2_PUBLIC_SCHEMA_FINGERPRINT.md`. That fingerprint
returned `0` for every table probed (organizations, profiles, responses,
leads, etc.) under the publishable/anon key with `Prefer: count=exact`. Per
the document's own caveat, an anon-visible row count of 0 is consistent with
either "the table is genuinely empty" or "RLS is filtering all rows from the
anon role" — it does not distinguish the two, and per this repository's own
design, anon/authenticated have zero direct table access to tenant data by
design (all access is RPC-mediated). So:

```
ANON_VISIBLE_ROWS       != ADMIN_DATABASE_ROW_COUNT
```

The precheck below runs directly in the SQL Editor, i.e. as the database
owner/postgres role, which bypasses RLS entirely (RLS does not restrict the
table owner or a superuser session in the SQL Editor). Its result is the
actual administrative row count, not an anon-filtered view. This precheck is
required to confirm the EXPECTED_ADMIN_BASELINE before any bridge runs — it
is not presumed, it is verified live, once, immediately before Bridge 01.

## A) PRECHECK — READ-ONLY (run first, in SQL Editor, before Bridge 01)

Paste and run this single query. It is read-only (`SELECT` only, no `INSERT`/
`UPDATE`/`DELETE`/DDL). It returns one row with every count in a single
result set.

```sql
SELECT
  (SELECT count(*) FROM public.organizations)            AS organizations,
  (SELECT count(*) FROM public.profiles)                 AS profiles,
  (SELECT count(*) FROM public.user_roles)               AS user_roles,
  (SELECT count(*) FROM public.leads)                    AS leads,
  (SELECT count(*) FROM public.cycles)                   AS cycles,
  (SELECT count(*) FROM public.responses)                AS responses,
  (SELECT count(*) FROM public.risk_scores)               AS risk_scores,
  (SELECT count(*) FROM public.audit_events)              AS audit_events,
  (SELECT count(*) FROM public.contextual_risk_reviews)   AS contextual_risk_reviews,
  (SELECT count(*) FROM public.action_items)              AS action_items;
```

### Expected result (EXPECTED_ADMIN_BASELINE)

```
organizations            = 2
profiles                 = 2
user_roles                = 2
leads                    = 5
cycles                   = 0
responses                = 0
risk_scores              = 0
audit_events              = (no fixed expectation registered; record actual value)
contextual_risk_reviews   = (no fixed expectation registered; record actual value)
action_items               = (no fixed expectation registered; record actual value)
```

### Mandatory abort condition

If any of the following three do **not** match exactly:

```
responses    = 0
cycles       = 0
risk_scores  = 0
```

**STOP before running Bridge 01.** Do not proceed. Do not attempt a
workaround. Report the actual values and treat this as
`HUMAN_ACTION_REQUIRED` — it means either real collection has already
happened on this project (contradicting every prior finding in this
workstream) or the target project reference is wrong. Either case requires
human investigation before any write, not an automated response.

### Non-mandatory but reportable condition

If `organizations`, `profiles`, `user_roles`, or `leads` differ from the
expected admin baseline (2, 2, 2, 5) in either direction:

- **Do not** treat this as an incident automatically.
- **Do** report the exact observed values.
- **STOP** and wait for human review before proceeding to Bridge 01. A
  difference here could be legitimate (e.g. a lead or membership added
  through normal product use since the baseline was confirmed), but the
  bridge changes GRANT/REVOKE and column-level ACL on exactly these tables,
  so proceeding without acknowledging a changed baseline is not acceptable
  under the fail-closed posture of this workstream.

Record the actual query output here before proceeding:

```
PRECHECK_RESULT (fill in from the SQL Editor output):
organizations=____  profiles=____  user_roles=____  leads=____
cycles=____  responses=____  risk_scores=____
audit_events=____  contextual_risk_reviews=____  action_items=____
```

## B) BRIDGE 01 — SECURITY

**File:** `supabase/migrations/20260915120000_orc2_bridge_01_security.sql`
**SHA-256:** `7e7520c9206730dc55eb158f520b625a60150528a4b28f88159b76d50d5984f7`

Contract confirmed by direct inspection of this file:

- **Forward-only:** yes — every `ALTER TABLE`/`CREATE TYPE`/`CREATE OR
  REPLACE FUNCTION` is additive; nothing is dropped except the two
  over-permissive storage policies it explicitly documents removing
  (`docs_update_managers`, `docs_delete_managers`), and even those use
  `DROP POLICY IF EXISTS` (safe no-op if absent).
- **Transactional:** yes — wrapped in a single `BEGIN` ... `COMMIT`.
- **Fail-closed:** yes — the postcondition block at the end raises an
  exception (which rolls back the whole transaction) if `risk_engine` is not
  `false`, if any application function is still `PUBLIC`-executable, or if
  `authenticated` still has direct `SELECT` on `responses`/`user_roles`.
- **Preconditioned:** yes — the first `DO` block after `BEGIN` verifies
  `organizations`, `profiles`, `runtime_gates`, and `has_any_role(...)`
  exist before doing anything else.
- **Postconditioned:** yes — see fail-closed above.
- **Backward-compatible with current frontend:** yes — every RPC the
  current frontend calls (`invitation_lookup`, `submit_response`,
  `submit_lead`, `find_org_by_invite_code`) is explicitly re-granted to
  `anon, authenticated` in step (a) of the allowlist block, using
  `to_regprocedure(...) IS NOT NULL` guards so it never fails even if a
  signature differs slightly on the public project.

### Expected success message

The SQL Editor will show the result of the final statement. Since the file
ends with `COMMIT;`, a successful run shows no error and the editor reports
the statement completed (Supabase SQL Editor typically shows "Success. No
rows returned" for a script ending in DDL/DML with no final `SELECT`). If any
precondition or postcondition `RAISE EXCEPTION` fires, the editor will show
the exact error message text (e.g. `orc2_bridge_01_postcondition_failed: ...`)
and the entire transaction will have been rolled back automatically — no
partial state is left behind.

### Expected postconditions (verifiable immediately after, still read-only)

```sql
-- Expect 0
SELECT count(*) FROM pg_proc p
 WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f'
   AND p.prorettype <> 'trigger'::regtype
   AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
   AND has_function_privilege('public', p.oid, 'EXECUTE');

-- Expect f (false)
SELECT enabled FROM public.runtime_gates WHERE key = 'risk_engine';

-- Expect f (false) for both
SELECT has_table_privilege('authenticated','public.responses','SELECT') AS resp_select,
       has_table_privilege('authenticated','public.user_roles','SELECT') AS ur_select;
```

### Full SQL (paste into SQL Editor exactly as-is)

```sql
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
```

## C) BRIDGE 02 — COPSOQ

**File:** `supabase/migrations/20260915130000_orc2_bridge_02_copsoq.sql`
**SHA-256:** `bcf56c531ea619d93467672b2e7bfb190847c0bf35798e0200162aa4f5b54d20`

Contract confirmed by direct inspection of this file:

- **Forward-only:** yes — every schema change is `ADD COLUMN IF NOT EXISTS`
  or `CREATE TABLE IF NOT EXISTS`; nothing existing is dropped except a
  named constraint that is immediately recreated with `DROP CONSTRAINT IF
  EXISTS` + `ADD CONSTRAINT` in the same statement group (a standard
  idempotent "replace constraint" pattern, not data loss).
- **Transactional:** yes — single `BEGIN` ... `COMMIT`.
- **Fail-closed:** yes — postcondition block verifies the two new tables
  exist, exactly 40 canonical items and 23 canonical dimensions were
  inserted, the canonical instrument is never `production_approved`, and
  `anon` cannot read `canonical_response_submissions`.
- **Preconditioned:** yes — verifies `instrument_versions`, `invitations`,
  `responses`, and `current_org()` exist before doing anything else.
- **Postconditioned:** yes — see fail-closed above.
- **Backward-compatible with current frontend:** yes — this file only adds
  new columns/tables/functions; it does not modify or revoke any grant on
  `invitation_lookup`, `submit_response`, `submit_lead`, or
  `find_org_by_invite_code`. The new RPC `submit_canonical_response` is
  additive and not called by the currently published frontend (only by the
  ORC-2 canonical flow), so its addition cannot break current behavior.

### Expected success message

Same as Bridge 01: no error output, transaction commits silently in the SQL
Editor. Any `RAISE EXCEPTION` (precondition or postcondition) rolls back the
entire file automatically.

### Expected postconditions (verifiable immediately after, still read-only)

```sql
-- Expect t, t
SELECT to_regclass('public.canonical_response_submissions') IS NOT NULL,
       to_regclass('public.instrument_sections') IS NOT NULL;

-- Expect 40
SELECT count(*) FROM public.instrument_items
 WHERE version_id = 'b2000000-0000-4000-8000-000000000002';

-- Expect 23
SELECT count(*) FROM public.instrument_dimensions
 WHERE version_id = 'b2000000-0000-4000-8000-000000000002';

-- Expect in_review, synthetic_only
SELECT status, usage_scope FROM public.instrument_versions
 WHERE id = 'b2000000-0000-4000-8000-000000000002';

-- Expect f (false)
SELECT has_table_privilege('anon','public.canonical_response_submissions','SELECT');
```

### Full SQL (paste into SQL Editor exactly as-is)

```sql
-- ============================================================================
-- ORC2_BRIDGE_02_COPSOQ — canonical COPSOQ II-Br SHORT pipeline (synthetic-only)
-- ============================================================================
-- Purpose: bring the current Lovable Cloud public project up to the ORC-1/
-- ORC-2 scientific-contract target. This is the ONE gap PROVEN absent by live
-- read-only probing (docs/ORC2_PUBLIC_SCHEMA_FINGERPRINT.md): both
-- `canonical_response_submissions` and `instrument_sections` returned
-- PGRST205 "table not found" against the public project.
--
-- Forward-only, additive. Does NOT enable risk_engine, does NOT write
-- risk_scores, does NOT approve real-worker use. The instrument version
-- created here is inserted with status='in_review' and
-- usage_scope='synthetic_only' — identical governance state to the local
-- ORC-1 target. No data is marked production_approved by this migration.
--
-- Depends on ORC2_BRIDGE_01_SECURITY having run first in this project
-- (uses public.current_org(), public.has_any_role(), public.append_audit_event()
-- which that bridge (re-)grants to authenticated).
-- ============================================================================

BEGIN;

-- ── PRECONDITION ─────────────────────────────────────────────────────────────
DO $$
BEGIN
  IF to_regclass('public.instrument_versions') IS NULL THEN
    RAISE EXCEPTION 'orc2_bridge_02_precondition_failed: public.instrument_versions does not exist. Apply the instrument registry baseline (20260718130000-equivalent) first.';
  END IF;
  IF to_regclass('public.invitations') IS NULL THEN
    RAISE EXCEPTION 'orc2_bridge_02_precondition_failed: public.invitations does not exist.';
  END IF;
  IF to_regclass('public.responses') IS NULL THEN
    RAISE EXCEPTION 'orc2_bridge_02_precondition_failed: public.responses does not exist.';
  END IF;
  IF to_regprocedure('public.current_org()') IS NULL THEN
    RAISE EXCEPTION 'orc2_bridge_02_precondition_failed: public.current_org() does not exist.';
  END IF;
END $$;

-- ── Schema extensions (additive, IF NOT EXISTS throughout) ──────────────────
ALTER TABLE public.instrument_versions
  ADD COLUMN IF NOT EXISTS variant text,
  ADD COLUMN IF NOT EXISTS locale text,
  ADD COLUMN IF NOT EXISTS usage_scope text NOT NULL DEFAULT 'real_worker_blocked'
    CHECK (usage_scope IN ('synthetic_only', 'real_worker_blocked', 'real_worker_approved'));

ALTER TABLE public.instrument_scales
  ADD COLUMN IF NOT EXISTS value_role text NOT NULL DEFAULT 'score'
    CHECK (value_role IN ('score', 'category_identifier_only'));

ALTER TABLE public.instrument_dimensions
  ADD COLUMN IF NOT EXISTS position integer,
  ADD COLUMN IF NOT EXISTS score_min numeric,
  ADD COLUMN IF NOT EXISTS score_max numeric,
  ADD COLUMN IF NOT EXISTS interpretation_bands jsonb,
  ADD COLUMN IF NOT EXISTS special_handling jsonb;

ALTER TABLE public.instrument_items
  ADD COLUMN IF NOT EXISTS position integer,
  ADD COLUMN IF NOT EXISTS section_key text,
  ADD COLUMN IF NOT EXISTS required boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS score_role text NOT NULL DEFAULT 'dimension_sum'
    CHECK (score_role IN ('dimension_sum', 'occurrence_only'));

CREATE TABLE IF NOT EXISTS public.instrument_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id uuid NOT NULL REFERENCES public.instrument_versions(id) ON DELETE CASCADE,
  section_key text NOT NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  position integer NOT NULL CHECK (position > 0),
  UNIQUE (version_id, section_key),
  UNIQUE (version_id, position)
);
ALTER TABLE public.instrument_sections ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS instrument_sections_read ON public.instrument_sections;
CREATE POLICY instrument_sections_read ON public.instrument_sections
  FOR SELECT TO authenticated USING (true);

ALTER TABLE public.cycles
  ADD COLUMN IF NOT EXISTS data_classification text NOT NULL DEFAULT 'unclassified'
    CHECK (data_classification IN ('unclassified', 'synthetic', 'real_worker'));

ALTER TABLE public.responses
  ADD COLUMN IF NOT EXISTS instrument_version_id uuid
    REFERENCES public.instrument_versions(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS consent_version text,
  ADD COLUMN IF NOT EXISTS consented_at timestamptz,
  ADD COLUMN IF NOT EXISTS privacy_notice_version text,
  ADD COLUMN IF NOT EXISTS collection_context text;

ALTER TABLE public.responses DROP CONSTRAINT IF EXISTS responses_canonical_metadata_all_or_none;
ALTER TABLE public.responses ADD CONSTRAINT responses_canonical_metadata_all_or_none CHECK (
  (instrument_version_id IS NULL AND consent_version IS NULL AND consented_at IS NULL
    AND privacy_notice_version IS NULL AND collection_context IS NULL)
  OR
  (instrument_version_id IS NOT NULL AND consent_version IS NOT NULL AND consented_at IS NOT NULL
    AND privacy_notice_version IS NOT NULL AND collection_context IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_responses_cycle_instrument
  ON public.responses(cycle_id, instrument_version_id);

CREATE TABLE IF NOT EXISTS public.canonical_response_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invitation_id uuid NOT NULL REFERENCES public.invitations(id) ON DELETE CASCADE,
  idempotency_key uuid NOT NULL,
  response_id uuid NOT NULL UNIQUE REFERENCES public.responses(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (invitation_id, idempotency_key)
);
ALTER TABLE public.canonical_response_submissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.canonical_response_submissions FROM PUBLIC, anon, authenticated;
COMMENT ON TABLE public.canonical_response_submissions IS
  'Mapa sensivel de idempotencia, sem acesso de cliente. Mantido separado de responses para preservar a superficie anti-correlacao.';

REVOKE SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON TABLE public.responses FROM anon, authenticated;

-- ── Governed registry seed: in_review + synthetic_only; never production_approved
INSERT INTO public.instrument_definitions (id, code, name, description)
VALUES (
  'b2000000-0000-4000-8000-000000000001',
  'copsoq2_br_short',
  'COPSOQ II-Br — versao curta',
  'Versao brasileira curta, 40 itens e 23 dimensoes; uso sintetico enquanto governanca estiver pendente.'
)
ON CONFLICT (id) DO UPDATE SET
  code = EXCLUDED.code, name = EXCLUDED.name, description = EXCLUDED.description;

INSERT INTO public.instrument_versions (
  id, definition_id, version, status, release_hash, license, scoring, manifest,
  variant, locale, usage_scope
)
VALUES (
  'b2000000-0000-4000-8000-000000000002',
  'b2000000-0000-4000-8000-000000000001',
  '1.0.0', 'in_review',
  '6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97',
  '{"status":"GOVERNANCE_PENDING","sourcesLicense":"CC BY 4.0","commercialUseApproved":false}'::jsonb,
  '{"method":"sum_by_dimension","missingData":{"policy":"require_complete","policyStatus":"PRODUCT_POLICY_PENDING_EXTERNAL_SCIENTIFIC_CONFIRMATION"},"finalGroRisk":false}'::jsonb,
  '{"code":"copsoq2_br_short_v1","variant":"short","locale":"pt-BR","itemCount":40,"dimensionCount":23,"sourceLock":{"wordingSha256":"6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97"},"governance":{"licenseStatus":"GOVERNANCE_PENDING","productPolicy":"PRODUCT_POLICY_PENDING_EXTERNAL_SCIENTIFIC_CONFIRMATION","usageScope":"synthetic_only","privacyNoticeVersion":"copsoq2-br-short-privacy-v1","consentVersion":"copsoq2-br-short-synthetic-consent-v1","normativeBenchmark":"none_brazil_national","automaticGroConversion":false}}'::jsonb,
  'short', 'pt-BR', 'synthetic_only'
)
ON CONFLICT (id) DO UPDATE SET
  status = EXCLUDED.status,
  release_hash = EXCLUDED.release_hash,
  license = EXCLUDED.license,
  scoring = EXCLUDED.scoring,
  manifest = EXCLUDED.manifest,
  variant = EXCLUDED.variant,
  locale = EXCLUDED.locale,
  usage_scope = EXCLUDED.usage_scope;

INSERT INTO public.instrument_sections
  (version_id, section_key, title, description, position)
VALUES
  ('b2000000-0000-4000-8000-000000000002','demandas','Demandas no trabalho','Demandas quantitativas, ritmo e demandas emocionais.',1),
  ('b2000000-0000-4000-8000-000000000002','organizacao','Organizacao e conteudo do trabalho','Influencia, desenvolvimento, significado e comprometimento.',2),
  ('b2000000-0000-4000-8000-000000000002','relacoes','Relacoes interpessoais e lideranca','Previsibilidade, reconhecimento, papel, lideranca e suporte.',3),
  ('b2000000-0000-4000-8000-000000000002','interface','Interface trabalho-individuo','Satisfacao e conflito entre trabalho e familia.',4),
  ('b2000000-0000-4000-8000-000000000002','capital_social','Capital social','Confianca na gestao e justica.',5),
  ('b2000000-0000-4000-8000-000000000002','saude','Saude e bem-estar','Saude geral, burnout e estresse.',6),
  ('b2000000-0000-4000-8000-000000000002','ofensivos','Comportamentos ofensivos','Ocorrencias sem score; qualquer ocorrencia requer suporte e canal seguro.',7)
ON CONFLICT (version_id, section_key) DO UPDATE SET
  title = EXCLUDED.title, description = EXCLUDED.description, position = EXCLUDED.position;

INSERT INTO public.instrument_scales
  (version_id, scale_id, name, type, points, value_role)
VALUES
  ('b2000000-0000-4000-8000-000000000002','br_freq_risk_4_0','Frequencia — maior valor indica maior exposicao','ordinal','[{"value":4,"label":"Sempre"},{"value":3,"label":"Frequentemente"},{"value":2,"label":"As vezes"},{"value":1,"label":"Raramente"},{"value":0,"label":"Nunca"}]','score'),
  ('b2000000-0000-4000-8000-000000000002','br_freq_reverse_0_4','Frequencia — item 1B com codificacao reversa publicada','ordinal','[{"value":0,"label":"Sempre"},{"value":1,"label":"Frequentemente"},{"value":2,"label":"As vezes"},{"value":3,"label":"Raramente"},{"value":4,"label":"Nunca"}]','score'),
  ('b2000000-0000-4000-8000-000000000002','br_freq_protective_4_0','Frequencia — maior valor indica condicao mais favoravel','ordinal','[{"value":4,"label":"Sempre"},{"value":3,"label":"Frequentemente"},{"value":2,"label":"As vezes"},{"value":1,"label":"Raramente"},{"value":0,"label":"Nunca"}]','score'),
  ('b2000000-0000-4000-8000-000000000002','br_extent_protective_4_0','Extensao — maior valor indica condicao mais favoravel','ordinal','[{"value":4,"label":"Em grande parte"},{"value":3,"label":"Em boa parte"},{"value":2,"label":"De certa forma"},{"value":1,"label":"Pouco"},{"value":0,"label":"Muito pouco"}]','score'),
  ('b2000000-0000-4000-8000-000000000002','br_satisfaction_3_0','Satisfacao no trabalho','ordinal','[{"value":3,"label":"Muito satisfeito"},{"value":2,"label":"Satisfeito"},{"value":1,"label":"Insatisfeito"},{"value":0,"label":"Muito insatisfeito"}]','score'),
  ('b2000000-0000-4000-8000-000000000002','br_conflict_3_0','Conflito trabalho-familia','ordinal','[{"value":3,"label":"Sim, com certeza"},{"value":2,"label":"Sim, ate certo ponto"},{"value":1,"label":"Sim, mas muito pouco"},{"value":0,"label":"Nao, realmente nao"}]','score'),
  ('b2000000-0000-4000-8000-000000000002','br_health_4_0','Saude geral','ordinal','[{"value":4,"label":"Excelente"},{"value":3,"label":"Muito boa"},{"value":2,"label":"Boa"},{"value":1,"label":"Razoavel"},{"value":0,"label":"Ruim"}]','score'),
  ('b2000000-0000-4000-8000-000000000002','br_offensive_category','Ocorrencia nos ultimos 12 meses','ordinal','[{"value":4,"label":"Sim, diariamente"},{"value":3,"label":"Sim, semanalmente"},{"value":2,"label":"Sim, mensalmente"},{"value":1,"label":"Sim, poucas vezes"},{"value":0,"label":"Nao"}]','category_identifier_only')
ON CONFLICT (version_id, scale_id) DO UPDATE SET
  name = EXCLUDED.name, type = EXCLUDED.type, points = EXCLUDED.points, value_role = EXCLUDED.value_role;

INSERT INTO public.instrument_dimensions
  (version_id, key, label, help, polarity, position, score_min, score_max, interpretation_bands, special_handling)
VALUES
  ('b2000000-0000-4000-8000-000000000002','demandas_quantitativas','Demandas quantitativas','','negative',1,0,8,'[{"classification":"seguro","min":0,"max":3},{"classification":"atencao","min":4,"max":4},{"classification":"risco","min":5,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','ritmo_de_trabalho','Ritmo de trabalho','','negative',2,0,8,'[{"classification":"seguro","min":0,"max":3},{"classification":"atencao","min":4,"max":5},{"classification":"risco","min":6,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','demandas_emocionais','Demandas emocionais','','negative',3,0,8,'[{"classification":"seguro","min":0,"max":3},{"classification":"atencao","min":4,"max":4},{"classification":"risco","min":5,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','influencia_no_trabalho','Influencia no trabalho','','positive',4,0,8,'[{"classification":"risco","min":0,"max":3},{"classification":"atencao","min":4,"max":4},{"classification":"seguro","min":5,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','possibilidade_de_desenvolvimento','Possibilidade de desenvolvimento','','positive',5,0,8,'[{"classification":"risco","min":0,"max":3},{"classification":"atencao","min":4,"max":4},{"classification":"seguro","min":5,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','significado_do_trabalho','Significado do trabalho','','positive',6,0,8,'[{"classification":"risco","min":0,"max":4},{"classification":"atencao","min":5,"max":5},{"classification":"seguro","min":6,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','comprometimento_com_o_trabalho','Comprometimento com o trabalho','','positive',7,0,8,'[{"classification":"risco","min":0,"max":3},{"classification":"atencao","min":4,"max":4},{"classification":"seguro","min":5,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','previsibilidade','Previsibilidade','','positive',8,0,8,'[{"classification":"risco","min":0,"max":3},{"classification":"atencao","min":4,"max":4},{"classification":"seguro","min":5,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','reconhecimento','Reconhecimento','','positive',9,0,8,'[{"classification":"risco","min":0,"max":3},{"classification":"atencao","min":4,"max":4},{"classification":"seguro","min":5,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','clareza_do_papel','Clareza do papel','','positive',10,0,8,'[{"classification":"risco","min":0,"max":3},{"classification":"atencao","min":4,"max":5},{"classification":"seguro","min":6,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','qualidade_da_lideranca','Qualidade da lideranca','','positive',11,0,8,'[{"classification":"risco","min":0,"max":3},{"classification":"atencao","min":4,"max":4},{"classification":"seguro","min":5,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','suporte_social','Suporte social','','positive',12,0,8,'[{"classification":"risco","min":0,"max":3},{"classification":"atencao","min":4,"max":5},{"classification":"seguro","min":6,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','satisfacao_no_trabalho','Satisfacao no trabalho','','positive',13,0,3,'[{"classification":"risco","min":0,"max":1},{"classification":"seguro","min":2,"max":3}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','conflitos_trabalho_e_familia','Conflitos trabalho e familia','','negative',14,0,6,'[{"classification":"seguro","min":0,"max":2},{"classification":"atencao","min":3,"max":3},{"classification":"risco","min":4,"max":6}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','confianca_na_gestao','Confianca na gestao','','positive',15,0,8,'[{"classification":"risco","min":0,"max":3},{"classification":"atencao","min":4,"max":4},{"classification":"seguro","min":5,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','justica','Justica','','positive',16,0,8,'[{"classification":"risco","min":0,"max":3},{"classification":"atencao","min":4,"max":4},{"classification":"seguro","min":5,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','saude_geral','Saude geral','','positive',17,0,4,'[{"classification":"risco","min":0,"max":1},{"classification":"atencao","min":2,"max":2},{"classification":"seguro","min":3,"max":4}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','sintomas_de_burnout','Sintomas de burnout','','negative',18,0,8,'[{"classification":"seguro","min":0,"max":2},{"classification":"atencao","min":3,"max":3},{"classification":"risco","min":4,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','sintomas_de_estresse','Sintomas de estresse','','negative',19,0,8,'[{"classification":"seguro","min":0,"max":2},{"classification":"atencao","min":3,"max":3},{"classification":"risco","min":4,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','atencao_sexual_indesejada','Atencao sexual indesejada','','negative',20,NULL,NULL,NULL,'{"kind":"offensive_occurrence","noOccurrenceValue":0}'),
  ('b2000000-0000-4000-8000-000000000002','ameacas_de_violencia','Ameacas de violencia','','negative',21,NULL,NULL,NULL,'{"kind":"offensive_occurrence","noOccurrenceValue":0}'),
  ('b2000000-0000-4000-8000-000000000002','violencia_fisica','Violencia fisica','','negative',22,NULL,NULL,NULL,'{"kind":"offensive_occurrence","noOccurrenceValue":0}'),
  ('b2000000-0000-4000-8000-000000000002','bullying','Bullying','','negative',23,NULL,NULL,NULL,'{"kind":"offensive_occurrence","noOccurrenceValue":0}')
ON CONFLICT (version_id, key) DO UPDATE SET
  label = EXCLUDED.label, help = EXCLUDED.help, polarity = EXCLUDED.polarity,
  position = EXCLUDED.position, score_min = EXCLUDED.score_min, score_max = EXCLUDED.score_max,
  interpretation_bands = EXCLUDED.interpretation_bands, special_handling = EXCLUDED.special_handling;

INSERT INTO public.instrument_items
  (version_id, item_id, dimension_key, text, scale_id, reverse_scored, position, section_key, required, score_role)
VALUES
  ('b2000000-0000-4000-8000-000000000002','1A','demandas_quantitativas','Voce atrasa a entrega do seu trabalho?','br_freq_risk_4_0',false,1,'demandas',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','1B','demandas_quantitativas','O tempo para realizar as suas tarefas no trabalho e suficiente?','br_freq_reverse_0_4',true,2,'demandas',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','2A','ritmo_de_trabalho','E necessario manter um ritmo acelerado no trabalho?','br_freq_risk_4_0',false,3,'demandas',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','2B','ritmo_de_trabalho','Voce trabalha em ritmo acelerado ao longo de toda jornada?','br_freq_risk_4_0',false,4,'demandas',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','3A','demandas_emocionais','Seu trabalho coloca voce em situacoes emocionalmente desgastantes?','br_freq_risk_4_0',false,5,'demandas',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','3B','demandas_emocionais','Voce tem que lidar com os problemas pessoais de outras pessoas como parte do seu trabalho?','br_freq_risk_4_0',false,6,'demandas',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','4A','influencia_no_trabalho','Voce tem um alto grau de influencia nas decisoes sobre o seu trabalho?','br_freq_protective_4_0',false,7,'organizacao',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','4B','influencia_no_trabalho','Voce pode interferir na quantidade de trabalho atribuida a voce?','br_freq_protective_4_0',false,8,'organizacao',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','5A','possibilidade_de_desenvolvimento','Voce tem a possibilidade de aprender coisas novas atraves do seu trabalho?','br_extent_protective_4_0',false,9,'organizacao',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','5B','possibilidade_de_desenvolvimento','O seu trabalho exige que voce tome iniciativas?','br_extent_protective_4_0',false,10,'organizacao',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','6A','significado_do_trabalho','O seu trabalho e significativo?','br_extent_protective_4_0',false,11,'organizacao',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','6B','significado_do_trabalho','Voce sente que o trabalho que voce faz e importante?','br_extent_protective_4_0',false,12,'organizacao',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','7A','comprometimento_com_o_trabalho','Voce sente que o seu local de trabalho e muito importante para voce?','br_extent_protective_4_0',false,13,'organizacao',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','7B','comprometimento_com_o_trabalho','Voce recomendaria a um amigo que se candidatasse a uma vaga no seu local de trabalho?','br_extent_protective_4_0',false,14,'organizacao',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','8A','previsibilidade','No seu local de trabalho, voce e informado antecipadamente sobre decisoes importantes, mudancas ou planos para o futuro?','br_extent_protective_4_0',false,15,'relacoes',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','8B','previsibilidade','Voce recebe toda a informacao necessaria para fazer bem o seu trabalho?','br_extent_protective_4_0',false,16,'relacoes',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','9A','reconhecimento','O seu trabalho e reconhecido e valorizado pelos seus superiores?','br_extent_protective_4_0',false,17,'relacoes',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','9B','reconhecimento','Voce e tratado de forma justa no seu local de trabalho?','br_extent_protective_4_0',false,18,'relacoes',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','10A','clareza_do_papel','O seu trabalho tem objetivos/metas claros(as)?','br_extent_protective_4_0',false,19,'relacoes',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','10B','clareza_do_papel','Voce sabe exatamente o que se espera de voce no trabalho?','br_extent_protective_4_0',false,20,'relacoes',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','11A','qualidade_da_lideranca','Voce diria que o seu superior imediato da alta prioridade para a satisfacao com trabalho?','br_extent_protective_4_0',false,21,'relacoes',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','11B','qualidade_da_lideranca','Voce diria que o seu superior imediato e bom no planejamento do trabalho?','br_extent_protective_4_0',false,22,'relacoes',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','12A','suporte_social','Com que frequencia o seu superior imediato esta disposto a ouvir os seus problemas no trabalho?','br_freq_protective_4_0',false,23,'relacoes',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','12B','suporte_social','Com que frequencia voce recebe ajuda e suporte do seu superior imediato?','br_freq_protective_4_0',false,24,'relacoes',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','13','satisfacao_no_trabalho','Qual o seu nivel de satisfacao com o seu trabalho como um todo, considerando todos os aspectos?','br_satisfaction_3_0',false,25,'interface',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','14A','conflitos_trabalho_e_familia','Voce sente que o seu trabalho consome tanto sua energia que ele tem um efeito negativo na sua vida particular?','br_conflict_3_0',false,26,'interface',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','14B','conflitos_trabalho_e_familia','Voce sente que o seu trabalho ocupa tanto tempo que ele tem um efeito negativo na sua vida particular?','br_conflict_3_0',false,27,'interface',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','15A','confianca_na_gestao','Voce pode confiar nas informacoes que vem dos seus superiores?','br_extent_protective_4_0',false,28,'capital_social',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','15B','confianca_na_gestao','Os seus superiores confiam que os funcionarios farao bem seu trabalho?','br_extent_protective_4_0',false,29,'capital_social',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','16A','justica','Os conflitos sao resolvidos de forma justa?','br_extent_protective_4_0',false,30,'capital_social',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','16B','justica','O trabalho e distribuido de forma justa?','br_extent_protective_4_0',false,31,'capital_social',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','17','saude_geral','Em geral, voce diria que a sua saude e:','br_health_4_0',false,32,'saude',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','18A','sintomas_de_burnout','Com que frequencia voce tem se sentido fisicamente esgotado?','br_freq_risk_4_0',false,33,'saude',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','18B','sintomas_de_burnout','Com que frequencia voce tem se sentido emocionalmente esgotado?','br_freq_risk_4_0',false,34,'saude',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','19A','sintomas_de_estresse','Com que frequencia voce tem se sentido estressado?','br_freq_risk_4_0',false,35,'saude',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','19B','sintomas_de_estresse','Com que frequencia voce tem se sentido irritado?','br_freq_risk_4_0',false,36,'saude',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','20','atencao_sexual_indesejada','Voce foi exposto a atencao sexual indesejada no seu local de trabalho durante os ultimos 12 meses?','br_offensive_category',false,37,'ofensivos',true,'occurrence_only'),
  ('b2000000-0000-4000-8000-000000000002','21','ameacas_de_violencia','Voce foi exposto a ameacas de violencia no seu local de trabalho nos ultimos 12 meses?','br_offensive_category',false,38,'ofensivos',true,'occurrence_only'),
  ('b2000000-0000-4000-8000-000000000002','22','violencia_fisica','Voce foi exposto a violencia fisica em seu local de trabalho durante os ultimos 12 meses?','br_offensive_category',false,39,'ofensivos',true,'occurrence_only'),
  ('b2000000-0000-4000-8000-000000000002','23','bullying','Voce foi exposto a bullying no seu local de trabalho nos ultimos 12 meses?','br_offensive_category',false,40,'ofensivos',true,'occurrence_only')
ON CONFLICT (version_id, item_id) DO UPDATE SET
  dimension_key = EXCLUDED.dimension_key, text = EXCLUDED.text, scale_id = EXCLUDED.scale_id,
  reverse_scored = EXCLUDED.reverse_scored, position = EXCLUDED.position,
  section_key = EXCLUDED.section_key, required = EXCLUDED.required, score_role = EXCLUDED.score_role;

CREATE OR REPLACE FUNCTION public.submit_canonical_response(
  _token text,
  _answers jsonb,
  _consent_granted boolean,
  _consent_version text,
  _consented_at timestamptz,
  _privacy_notice_version text,
  _idempotency_key uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inv public.invitations%ROWTYPE;
  cyc record;
  ver record;
  existing_response uuid;
  new_response uuid;
  kv record;
  submitted_count integer;
  allowed_count integer;
  value_allowed boolean;
  expected_consent text;
  expected_privacy text;
  rl_limit constant integer := 30;
  rl_window constant interval := '1 minute';
BEGIN
  IF _token IS NULL OR _idempotency_key IS NULL THEN RAISE EXCEPTION 'invalid_request'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext(_token));

  SELECT * INTO inv FROM public.invitations WHERE token = _token FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'invalid_token'; END IF;

  SELECT response_id INTO existing_response
  FROM public.canonical_response_submissions
  WHERE invitation_id = inv.id AND idempotency_key = _idempotency_key;
  IF existing_response IS NOT NULL THEN RETURN existing_response; END IF;

  IF inv.expires_at IS NOT NULL AND inv.expires_at < now() THEN RAISE EXCEPTION 'expired'; END IF;
  IF inv.uses >= inv.max_uses THEN RAISE EXCEPTION 'exhausted'; END IF;

  SELECT c.id, c.organization_id, c.instrument_version_id, c.status, c.data_classification
  INTO cyc FROM public.cycles c WHERE c.id = inv.cycle_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'cycle_not_found'; END IF;
  IF cyc.organization_id IS DISTINCT FROM inv.organization_id THEN RAISE EXCEPTION 'tenant_mismatch'; END IF;
  IF cyc.status::text <> 'open' THEN RAISE EXCEPTION 'cycle_not_open'; END IF;
  IF cyc.data_classification <> 'synthetic' THEN RAISE EXCEPTION 'real_worker_collection_blocked'; END IF;
  IF cyc.instrument_version_id IS NULL THEN RAISE EXCEPTION 'instrument_version_required'; END IF;

  SELECT v.status::text AS status, v.usage_scope, v.manifest, d.code
  INTO ver
  FROM public.instrument_versions v
  JOIN public.instrument_definitions d ON d.id = v.definition_id
  WHERE v.id = cyc.instrument_version_id;
  IF NOT FOUND OR ver.code <> 'copsoq2_br_short' THEN RAISE EXCEPTION 'canonical_instrument_required'; END IF;
  IF ver.status <> 'in_review' OR ver.usage_scope <> 'synthetic_only' THEN
    RAISE EXCEPTION 'instrument_governance_blocked';
  END IF;
  IF ver.manifest #>> '{governance,licenseStatus}' <> 'GOVERNANCE_PENDING'
     OR ver.manifest #>> '{governance,productPolicy}' <> 'PRODUCT_POLICY_PENDING_EXTERNAL_SCIENTIFIC_CONFIRMATION'
     OR coalesce((ver.manifest #>> '{governance,automaticGroConversion}')::boolean, true) THEN
    RAISE EXCEPTION 'instrument_governance_mismatch';
  END IF;

  expected_consent := ver.manifest #>> '{governance,consentVersion}';
  expected_privacy := ver.manifest #>> '{governance,privacyNoticeVersion}';
  IF _consent_granted IS DISTINCT FROM true
     OR _consent_version IS DISTINCT FROM expected_consent
     OR _privacy_notice_version IS DISTINCT FROM expected_privacy
     OR _consented_at IS NULL
     OR _consented_at > now() + interval '5 minutes'
     OR _consented_at < now() - interval '24 hours' THEN
    RAISE EXCEPTION 'invalid_consent';
  END IF;

  IF _answers IS NULL OR jsonb_typeof(_answers) <> 'object' THEN
    RAISE EXCEPTION 'invalid_payload';
  END IF;
  IF pg_column_size(_answers) > 16384 THEN RAISE EXCEPTION 'invalid_payload_size'; END IF;
  SELECT count(*) INTO submitted_count FROM jsonb_object_keys(_answers);
  SELECT count(*) INTO allowed_count
  FROM public.instrument_items
  WHERE version_id = cyc.instrument_version_id AND required;
  IF allowed_count <> 40 OR submitted_count <> allowed_count THEN
    RAISE EXCEPTION 'incomplete_answers';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.instrument_items i
    WHERE i.version_id = cyc.instrument_version_id AND i.required AND NOT (_answers ? i.item_id)
  ) THEN RAISE EXCEPTION 'incomplete_answers'; END IF;

  FOR kv IN SELECT key, value FROM jsonb_each(_answers) LOOP
    IF jsonb_typeof(kv.value) <> 'number' THEN RAISE EXCEPTION 'invalid_scale_value: %', kv.key; END IF;
    SELECT EXISTS (
      SELECT 1
      FROM public.instrument_items i
      JOIN public.instrument_scales s
        ON s.version_id = i.version_id AND s.scale_id = i.scale_id
      CROSS JOIN LATERAL jsonb_array_elements(s.points) point
      WHERE i.version_id = cyc.instrument_version_id
        AND i.item_id = kv.key
        AND (point ->> 'value')::numeric = (kv.value)::numeric
    ) INTO value_allowed;
    IF NOT value_allowed THEN RAISE EXCEPTION 'invalid_scale_value: %', kv.key; END IF;
  END LOOP;

  IF inv.rl_window_start IS NULL OR inv.rl_window_start < now() - rl_window THEN
    UPDATE public.invitations SET rl_window_start = now(), rl_count = 1 WHERE id = inv.id;
  ELSIF inv.rl_count >= rl_limit THEN
    RAISE EXCEPTION 'rate_limited';
  ELSE
    UPDATE public.invitations SET rl_count = rl_count + 1 WHERE id = inv.id;
  END IF;

  INSERT INTO public.responses (
    cycle_id, unit_id, answers, instrument_version_id, consent_version,
    consented_at, privacy_notice_version, collection_context
  ) VALUES (
    inv.cycle_id, inv.unit_id, _answers, cyc.instrument_version_id, _consent_version,
    _consented_at, _privacy_notice_version, 'synthetic'
  ) RETURNING id INTO new_response;

  INSERT INTO public.canonical_response_submissions (invitation_id, idempotency_key, response_id)
  VALUES (inv.id, _idempotency_key, new_response);
  UPDATE public.invitations SET uses = uses + 1 WHERE id = inv.id;
  RETURN new_response;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_canonical_response(text,jsonb,boolean,text,timestamptz,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_canonical_response(text,jsonb,boolean,text,timestamptz,text,uuid)
  TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.copsoq_br_short_cycle_aggregate(_cycle_id uuid)
RETURNS TABLE (
  dimension_position integer,
  dimension_key text,
  dimension_label text,
  signal_kind text,
  mean_score numeric,
  source_min numeric,
  source_max numeric,
  interpretation text,
  occurrence_present boolean,
  guidance text,
  n_responses integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_version_id uuid;
  response_count integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'forbidden_or_not_found'; END IF;
  SELECT c.instrument_version_id INTO v_version_id
  FROM public.cycles c
  WHERE c.id = _cycle_id
    AND c.organization_id = public.current_org()
    AND c.data_classification = 'synthetic';
  IF v_version_id IS NULL THEN RAISE EXCEPTION 'forbidden_or_not_found'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.instrument_versions v
    JOIN public.instrument_definitions d ON d.id = v.definition_id
    WHERE v.id = v_version_id AND d.code = 'copsoq2_br_short'
  ) THEN RAISE EXCEPTION 'canonical_instrument_required'; END IF;

  SELECT count(*)::integer INTO response_count
  FROM public.responses r
  WHERE r.cycle_id = _cycle_id AND r.instrument_version_id = v_version_id;
  IF response_count < 5 THEN RETURN; END IF;

  RETURN QUERY
  WITH per_response AS (
    SELECT
      d.position,
      d.key,
      d.label,
      d.score_min,
      d.score_max,
      r.id AS response_id,
      sum((r.answers ->> i.item_id)::numeric) AS raw_score
    FROM public.responses r
    JOIN public.instrument_dimensions d ON d.version_id = v_version_id
    JOIN public.instrument_items i
      ON i.version_id = d.version_id
     AND i.dimension_key = d.key
     AND i.score_role = 'dimension_sum'
    WHERE r.cycle_id = _cycle_id
      AND r.instrument_version_id = v_version_id
    GROUP BY d.position, d.key, d.label, d.score_min, d.score_max, r.id
  ), signals AS (
    SELECT
      p.position,
      p.key,
      p.label,
      'dimension_sum_mean'::text AS kind,
      round(avg(p.raw_score), 2) AS aggregate_score,
      p.score_min,
      p.score_max,
      NULL::boolean AS occurred,
      'Sinal agregado COPSOQ; nao e risco GRO e os cortes publicados se aplicam ao score individual.'::text AS guidance
    FROM per_response p
    GROUP BY p.position, p.key, p.label, p.score_min, p.score_max
    UNION ALL
    SELECT
      d.position,
      d.key,
      d.label,
      'offensive_occurrence'::text,
      NULL::numeric,
      NULL::numeric,
      NULL::numeric,
      bool_or((r.answers ->> i.item_id)::numeric <> 0),
      'Qualquer ocorrencia e inaceitavel; ofereca suporte e canais seguros e nao retaliatorios de relato.'::text
    FROM public.responses r
    JOIN public.instrument_dimensions d
      ON d.version_id = v_version_id AND d.special_handling ->> 'kind' = 'offensive_occurrence'
    JOIN public.instrument_items i
      ON i.version_id = d.version_id AND i.dimension_key = d.key AND i.score_role = 'occurrence_only'
    WHERE r.cycle_id = _cycle_id AND r.instrument_version_id = v_version_id
    GROUP BY d.position, d.key, d.label
  )
  SELECT
    s.position, s.key, s.label, s.kind, s.aggregate_score, s.score_min, s.score_max,
    NULL::text, s.occurred, s.guidance, response_count
  FROM signals s
  ORDER BY s.position;
END;
$$;

REVOKE ALL ON FUNCTION public.copsoq_br_short_cycle_aggregate(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.copsoq_br_short_cycle_aggregate(uuid) TO authenticated;

-- Converge sensitive ACL after adding the idempotency surface.
REVOKE SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON TABLE public.responses, public.canonical_response_submissions
  FROM anon, authenticated;

REVOKE SELECT, INSERT, UPDATE, DELETE
  ON TABLE public.organizations, public.profiles, public.units, public.cycles,
    public.gro_responsibilities, public.preliminary_risks, public.participation_plans
  FROM anon;

REVOKE INSERT, DELETE ON TABLE public.organizations, public.profiles FROM authenticated;
REVOKE DELETE ON TABLE public.gro_responsibilities, public.preliminary_risks FROM authenticated;

REVOKE ALL PRIVILEGES ON TABLE public.instrument_sections FROM anon, authenticated;
GRANT SELECT ON TABLE public.instrument_sections TO authenticated;
REVOKE ALL PRIVILEGES ON TABLE public.canonical_response_submissions FROM anon, authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL PRIVILEGES ON TABLES FROM anon, authenticated;

DO $$
BEGIN
  EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public '
       || 'REVOKE ALL PRIVILEGES ON TABLES FROM anon, authenticated';
EXCEPTION WHEN insufficient_privilege OR undefined_object THEN
  RAISE NOTICE 'Nao foi possivel convergir default ACL de supabase_admin; default ACL de postgres permanece fail-closed.';
END $$;

-- ── POSTCONDITION CHECKS ─────────────────────────────────────────────────────
DO $$
DECLARE
  v_item_count integer;
  v_dimension_count integer;
BEGIN
  IF to_regclass('public.canonical_response_submissions') IS NULL THEN
    RAISE EXCEPTION 'orc2_bridge_02_postcondition_failed: canonical_response_submissions still missing';
  END IF;
  IF to_regclass('public.instrument_sections') IS NULL THEN
    RAISE EXCEPTION 'orc2_bridge_02_postcondition_failed: instrument_sections still missing';
  END IF;

  SELECT count(*) INTO v_item_count FROM public.instrument_items
    WHERE version_id = 'b2000000-0000-4000-8000-000000000002';
  IF v_item_count <> 40 THEN
    RAISE EXCEPTION 'orc2_bridge_02_postcondition_failed: expected 40 canonical items, found %', v_item_count;
  END IF;

  SELECT count(*) INTO v_dimension_count FROM public.instrument_dimensions
    WHERE version_id = 'b2000000-0000-4000-8000-000000000002';
  IF v_dimension_count <> 23 THEN
    RAISE EXCEPTION 'orc2_bridge_02_postcondition_failed: expected 23 canonical dimensions, found %', v_dimension_count;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.instrument_versions
    WHERE id = 'b2000000-0000-4000-8000-000000000002' AND status = 'production_approved'
  ) THEN
    RAISE EXCEPTION 'orc2_bridge_02_postcondition_failed: canonical instrument must never be production_approved by this bridge';
  END IF;

  IF has_table_privilege('anon', 'public.canonical_response_submissions', 'SELECT') THEN
    RAISE EXCEPTION 'orc2_bridge_02_postcondition_failed: anon can read canonical_response_submissions';
  END IF;
END $$;

COMMIT;
```

## D) BRIDGE 03 — GRO OPERATIONAL

**File:** `supabase/migrations/20260915140000_orc2_bridge_03_gro_operational.sql`
**SHA-256:** `fd6f58af259445fe2596a210de28dbf9ae661c162e58a7de5e33510119b2df75`

Contract confirmed by direct inspection of this file:

- **Forward-only:** yes — only `CREATE TABLE IF NOT EXISTS`, `CREATE OR
  REPLACE FUNCTION`, `CREATE OR REPLACE VIEW`, `DROP POLICY IF EXISTS` before
  `CREATE POLICY` (standard idempotent replace). Nothing destructive.
- **Transactional:** yes — single `BEGIN` ... `COMMIT`.
- **Fail-closed:** yes — postcondition block verifies `psychosocial_signals`
  and `gro_actions` exist, `freeze_canonical_cycle_signals` exists,
  `risk_engine` is `false`, and `anon` cannot read `psychosocial_signals`.
- **Preconditioned:** yes — verifies `canonical_response_submissions`,
  `copsoq_br_short_cycle_aggregate(uuid)`, `append_audit_event(...)`, and
  `current_org()` all exist (i.e. Bridge 02 already ran) before doing
  anything else.
- **Postconditioned:** yes — see fail-closed above.
- **Backward-compatible with current frontend:** yes — entirely additive
  new tables/functions/view for the GRO evidence chain; does not touch any
  grant the current frontend depends on. Also re-asserts `risk_engine =
  false` as an explicit belt-and-suspenders safety step.

### Expected success message

Same as Bridges 01/02: silent commit on success; any exception rolls back
the whole file with the exact `orc2_bridge_03_postcondition_failed: ...` or
`orc2_bridge_03_precondition_failed: ...` message shown in the SQL Editor
output.

### Expected postconditions (verifiable immediately after, still read-only)

```sql
-- Expect t, t
SELECT to_regclass('public.psychosocial_signals') IS NOT NULL,
       to_regclass('public.gro_actions') IS NOT NULL;

-- Expect f (false)
SELECT enabled FROM public.runtime_gates WHERE key = 'risk_engine';

-- Expect f, f
SELECT has_table_privilege('anon','public.psychosocial_signals','SELECT') AS anon_select,
       has_table_privilege('authenticated','public.psychosocial_signals','INSERT') AS auth_insert;
```

### Full SQL (paste into SQL Editor exactly as-is)

```sql
-- ============================================================================
-- ORC2_BRIDGE_03_GRO_OPERATIONAL — operational GRO core and immutable evidence
-- lineage (synthetic-only)
-- ============================================================================
-- Forward-only, additive. Re-asserts risk_engine = false as a final safety
-- gate (belt-and-suspenders with ORC2_BRIDGE_01_SECURITY). COPSOQ signals
-- never become a final risk classification without qualified-human approval
-- (public.transition_gro_review enforces role + evidence + rationale before
-- allowing status='approved').
--
-- Depends on ORC2_BRIDGE_02_COPSOQ having run first in this project
-- (uses public.copsoq_br_short_cycle_aggregate() and the canonical
-- instrument_version id 'b2000000-0000-4000-8000-000000000002').
-- ============================================================================

BEGIN;

-- ── PRECONDITION ─────────────────────────────────────────────────────────────
DO $$
BEGIN
  IF to_regclass('public.canonical_response_submissions') IS NULL THEN
    RAISE EXCEPTION 'orc2_bridge_03_precondition_failed: canonical_response_submissions missing. Apply ORC2_BRIDGE_02_COPSOQ first.';
  END IF;
  IF to_regprocedure('public.copsoq_br_short_cycle_aggregate(uuid)') IS NULL THEN
    RAISE EXCEPTION 'orc2_bridge_03_precondition_failed: copsoq_br_short_cycle_aggregate(uuid) missing. Apply ORC2_BRIDGE_02_COPSOQ first.';
  END IF;
  IF to_regprocedure('public.append_audit_event(text,text,text,jsonb)') IS NULL THEN
    RAISE EXCEPTION 'orc2_bridge_03_precondition_failed: append_audit_event(...) missing.';
  END IF;
  IF to_regprocedure('public.current_org()') IS NULL THEN
    RAISE EXCEPTION 'orc2_bridge_03_precondition_failed: current_org() missing.';
  END IF;
END $$;

-- ── Belt-and-suspenders: reassert risk_engine fail-closed before adding the
-- operational chain that could otherwise be mistaken for a risk-scoring path.
INSERT INTO public.runtime_gates (key, description) VALUES (
  'risk_engine',
  'Habilita compute_cycle_risk. Exige decisao explicita: a formula automatica nao substitui Contextual Risk Review (ADR-0003).'
) ON CONFLICT (key) DO NOTHING;
UPDATE public.runtime_gates SET enabled = false WHERE key = 'risk_engine';

CREATE OR REPLACE FUNCTION public.operational_role_allowed(_org uuid, _capability text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL
     AND _org = public.current_org()
     AND EXISTS (
       SELECT 1 FROM public.user_roles ur
       WHERE ur.user_id = auth.uid()
         AND ur.organization_id = _org
         AND (
           (_capability IN ('signal_read','executive_read')
             AND ur.role IN ('owner','admin','manager','viewer'))
           OR (_capability IN ('review_write','action_write')
             AND ur.role IN ('owner','admin','manager'))
         )
     )
$$;
REVOKE ALL ON FUNCTION public.operational_role_allowed(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.operational_role_allowed(uuid,text) TO authenticated;

CREATE TABLE IF NOT EXISTS public.psychosocial_signals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  cycle_id uuid NOT NULL REFERENCES public.cycles(id) ON DELETE RESTRICT,
  instrument_version_id uuid NOT NULL REFERENCES public.instrument_versions(id) ON DELETE RESTRICT,
  dimension_position integer NOT NULL,
  dimension_key text NOT NULL,
  dimension_label text NOT NULL,
  signal_kind text NOT NULL CHECK (signal_kind IN ('dimension_sum_mean','offensive_occurrence')),
  mean_score numeric,
  occurrence_present boolean,
  n_responses integer NOT NULL CHECK (n_responses >= 5),
  source_lock text NOT NULL,
  aggregate_hash text NOT NULL,
  cohort_closed_at timestamptz NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cycle_id, dimension_key),
  CHECK ((signal_kind = 'offensive_occurrence' AND mean_score IS NULL)
      OR (signal_kind = 'dimension_sum_mean' AND occurrence_present IS NULL))
);

ALTER TABLE public.psychosocial_signals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS psychosocial_signals_read ON public.psychosocial_signals;
CREATE POLICY psychosocial_signals_read ON public.psychosocial_signals
  FOR SELECT TO authenticated
  USING (public.operational_role_allowed(organization_id, 'signal_read'));
REVOKE ALL ON TABLE public.psychosocial_signals FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.psychosocial_signals TO authenticated;

CREATE OR REPLACE FUNCTION public.freeze_canonical_cycle_signals(_cycle_id uuid)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  cyc record;
  inserted_count integer;
BEGIN
  SELECT c.id, c.organization_id, c.instrument_version_id, c.status::text AS status,
         c.data_classification, c.updated_at
    INTO cyc
    FROM public.cycles c
   WHERE c.id = _cycle_id
   FOR UPDATE;
  IF NOT FOUND OR NOT public.operational_role_allowed(cyc.organization_id, 'review_write') THEN
    RAISE EXCEPTION 'forbidden_or_not_found';
  END IF;
  IF cyc.data_classification <> 'synthetic' THEN RAISE EXCEPTION 'real_worker_use_blocked'; END IF;
  IF cyc.status NOT IN ('closed','archived') THEN RAISE EXCEPTION 'cycle_must_be_closed'; END IF;
  IF cyc.instrument_version_id <> 'b2000000-0000-4000-8000-000000000002' THEN
    RAISE EXCEPTION 'canonical_instrument_required';
  END IF;

  IF EXISTS (SELECT 1 FROM public.psychosocial_signals WHERE cycle_id = _cycle_id) THEN
    SELECT count(*)::integer INTO inserted_count
      FROM public.psychosocial_signals WHERE cycle_id = _cycle_id;
    RETURN inserted_count;
  END IF;

  INSERT INTO public.psychosocial_signals (
    organization_id, cycle_id, instrument_version_id, dimension_position,
    dimension_key, dimension_label, signal_kind, mean_score, occurrence_present,
    n_responses, source_lock, aggregate_hash, cohort_closed_at, created_by
  )
  SELECT
    cyc.organization_id, cyc.id, cyc.instrument_version_id, a.dimension_position,
    a.dimension_key, a.dimension_label, a.signal_kind, a.mean_score, a.occurrence_present,
    a.n_responses, v.release_hash,
    encode(extensions.digest(concat_ws('|', cyc.id::text, a.dimension_key, a.signal_kind,
      coalesce(a.mean_score::text, ''), coalesce(a.occurrence_present::text, ''),
      a.n_responses::text, v.release_hash), 'sha256'), 'hex'),
    now(), auth.uid()
  FROM public.copsoq_br_short_cycle_aggregate(_cycle_id) a
  JOIN public.instrument_versions v ON v.id = cyc.instrument_version_id;
  GET DIAGNOSTICS inserted_count = ROW_COUNT;
  IF inserted_count <> 23 THEN RAISE EXCEPTION 'aggregate_not_releaseable'; END IF;

  PERFORM public.append_audit_event('psychosocial_signal.frozen','cycles',cyc.id::text,
    jsonb_build_object('signal_count', inserted_count, 'n_responses',
      (SELECT min(n_responses) FROM public.psychosocial_signals WHERE cycle_id=cyc.id),
      'source_lock','6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97'));
  RETURN inserted_count;
END;
$$;
REVOKE ALL ON FUNCTION public.freeze_canonical_cycle_signals(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.freeze_canonical_cycle_signals(uuid) TO authenticated;

-- Raw aggregate is internal after cohort freeze; clients consume immutable signals.
REVOKE EXECUTE ON FUNCTION public.copsoq_br_short_cycle_aggregate(uuid) FROM authenticated;

CREATE TABLE IF NOT EXISTS public.gro_review_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  signal_id uuid NOT NULL REFERENCES public.psychosocial_signals(id) ON DELETE RESTRICT,
  cycle_id uuid NOT NULL REFERENCES public.cycles(id) ON DELETE RESTRICT,
  supersedes_id uuid UNIQUE REFERENCES public.gro_review_versions(id) ON DELETE RESTRICT,
  version integer NOT NULL CHECK (version > 0),
  status text NOT NULL CHECK (status IN
    ('draft','context_required','technical_review','approved','superseded')),
  activity text NOT NULL DEFAULT '',
  work_context text NOT NULL DEFAULT '',
  exposed_group text NOT NULL DEFAULT '',
  frequency text NOT NULL DEFAULT '',
  duration text NOT NULL DEFAULT '',
  exposure text NOT NULL DEFAULT '',
  organizational_context text NOT NULL DEFAULT '',
  existing_controls text NOT NULL DEFAULT '',
  evidence_references jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(evidence_references)='array'),
  probability smallint CHECK (probability BETWEEN 1 AND 5),
  severity smallint CHECK (severity BETWEEN 1 AND 5),
  support_metric smallint GENERATED ALWAYS AS (probability * severity) STORED,
  risk_classification text,
  reviewer_id uuid,
  reviewer_role text,
  decision text,
  rationale text NOT NULL DEFAULT '',
  criteria_version text NOT NULL DEFAULT '1.0.0',
  approved_at timestamptz,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (signal_id, version)
);

CREATE TABLE IF NOT EXISTS public.gro_review_transitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  review_id uuid NOT NULL REFERENCES public.gro_review_versions(id) ON DELETE RESTRICT,
  from_status text,
  to_status text NOT NULL,
  actor_id uuid NOT NULL,
  actor_role text NOT NULL,
  rationale text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.gro_review_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gro_review_transitions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gro_review_read ON public.gro_review_versions;
CREATE POLICY gro_review_read ON public.gro_review_versions FOR SELECT TO authenticated
  USING (public.operational_role_allowed(organization_id,
    CASE WHEN status='approved' THEN 'executive_read' ELSE 'review_write' END));
DROP POLICY IF EXISTS gro_review_transition_read ON public.gro_review_transitions;
CREATE POLICY gro_review_transition_read ON public.gro_review_transitions FOR SELECT TO authenticated
  USING (public.operational_role_allowed(organization_id, 'review_write'));
REVOKE ALL ON TABLE public.gro_review_versions, public.gro_review_transitions
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.gro_review_versions, public.gro_review_transitions TO authenticated;

CREATE OR REPLACE FUNCTION public.start_gro_review(_signal_id uuid, _context jsonb DEFAULT '{}'::jsonb)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE s public.psychosocial_signals%ROWTYPE; new_id uuid;
BEGIN
  SELECT * INTO s FROM public.psychosocial_signals WHERE id=_signal_id;
  IF NOT FOUND OR NOT public.operational_role_allowed(s.organization_id,'review_write') THEN
    RAISE EXCEPTION 'forbidden_or_not_found';
  END IF;
  IF EXISTS (SELECT 1 FROM public.gro_review_versions WHERE signal_id=s.id) THEN
    RAISE EXCEPTION 'review_already_started';
  END IF;
  INSERT INTO public.gro_review_versions (
    organization_id,signal_id,cycle_id,version,status,activity,work_context,exposed_group,
    frequency,duration,exposure,organizational_context,existing_controls,evidence_references,
    created_by
  ) VALUES (
    s.organization_id,s.id,s.cycle_id,1,'draft',coalesce(_context->>'activity',''),
    coalesce(_context->>'work_context',''),coalesce(_context->>'exposed_group',''),
    coalesce(_context->>'frequency',''),coalesce(_context->>'duration',''),
    coalesce(_context->>'exposure',''),coalesce(_context->>'organizational_context',''),
    coalesce(_context->>'existing_controls',''),coalesce(_context->'evidence_references','[]'::jsonb),
    auth.uid()
  ) RETURNING id INTO new_id;
  INSERT INTO public.gro_review_transitions
    (organization_id,review_id,from_status,to_status,actor_id,actor_role,rationale)
  VALUES (s.organization_id,new_id,NULL,'draft',auth.uid(),'initiator','review started');
  PERFORM public.append_audit_event('gro_review.draft','gro_review_versions',new_id::text,
    jsonb_build_object('signal_id',s.id,'version',1));
  RETURN new_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.transition_gro_review(
  _review_id uuid, _expected_version integer, _to_status text,
  _reviewer_role text, _decision text, _rationale text, _context jsonb DEFAULT '{}'::jsonb
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE old public.gro_review_versions%ROWTYPE; new_id uuid; next_version integer;
  p smallint; sev smallint; classification text; refs jsonb;
BEGIN
  SELECT * INTO old FROM public.gro_review_versions WHERE id=_review_id FOR UPDATE;
  IF NOT FOUND OR NOT public.operational_role_allowed(old.organization_id,'review_write') THEN
    RAISE EXCEPTION 'forbidden_or_not_found';
  END IF;
  IF old.version <> _expected_version THEN RAISE EXCEPTION 'stale_version'; END IF;
  IF EXISTS (SELECT 1 FROM public.gro_review_versions WHERE supersedes_id=old.id) THEN
    RAISE EXCEPTION 'version_already_superseded';
  END IF;
  IF NOT ((old.status='draft' AND _to_status='context_required') OR
          (old.status='context_required' AND _to_status='technical_review') OR
          (old.status='technical_review' AND _to_status='approved') OR
          (old.status='approved' AND _to_status='superseded')) THEN
    RAISE EXCEPTION 'invalid_review_transition';
  END IF;
  p := coalesce((_context->>'probability')::smallint,old.probability);
  sev := coalesce((_context->>'severity')::smallint,old.severity);
  classification := coalesce(_context->>'risk_classification',old.risk_classification);
  refs := coalesce(_context->'evidence_references',old.evidence_references);
  IF _to_status IN ('technical_review','approved') AND (
    coalesce(_context->>'activity',old.activity)='' OR coalesce(_context->>'work_context',old.work_context)='' OR
    coalesce(_context->>'exposed_group',old.exposed_group)='' OR coalesce(_context->>'frequency',old.frequency)='' OR
    coalesce(_context->>'duration',old.duration)='' OR coalesce(_context->>'exposure',old.exposure)='' OR
    coalesce(_context->>'existing_controls',old.existing_controls)='') THEN
    RAISE EXCEPTION 'context_incomplete';
  END IF;
  IF _to_status='approved' AND (
    _reviewer_role NOT IN ('sst','psychology','occupational_physician','ergonomist','qualified_professional') OR
    coalesce(_decision,'')='' OR coalesce(_rationale,'')='' OR p NOT BETWEEN 1 AND 5 OR
    sev NOT BETWEEN 1 AND 5 OR coalesce(classification,'')='' OR jsonb_array_length(refs)=0) THEN
    RAISE EXCEPTION 'qualified_human_approval_required';
  END IF;
  next_version := old.version + 1;
  INSERT INTO public.gro_review_versions (
    organization_id,signal_id,cycle_id,supersedes_id,version,status,activity,work_context,
    exposed_group,frequency,duration,exposure,organizational_context,existing_controls,
    evidence_references,probability,severity,risk_classification,reviewer_id,reviewer_role,
    decision,rationale,criteria_version,approved_at,created_by
  ) VALUES (
    old.organization_id,old.signal_id,old.cycle_id,old.id,next_version,_to_status,
    coalesce(_context->>'activity',old.activity),coalesce(_context->>'work_context',old.work_context),
    coalesce(_context->>'exposed_group',old.exposed_group),coalesce(_context->>'frequency',old.frequency),
    coalesce(_context->>'duration',old.duration),coalesce(_context->>'exposure',old.exposure),
    coalesce(_context->>'organizational_context',old.organizational_context),
    coalesce(_context->>'existing_controls',old.existing_controls),refs,p,sev,classification,
    CASE WHEN _to_status='approved' THEN auth.uid() ELSE old.reviewer_id END,
    coalesce(nullif(_reviewer_role,''),old.reviewer_role),coalesce(nullif(_decision,''),old.decision),
    coalesce(nullif(_rationale,''),old.rationale),old.criteria_version,
    CASE WHEN _to_status='approved' THEN now() ELSE old.approved_at END,auth.uid()
  ) RETURNING id INTO new_id;
  INSERT INTO public.gro_review_transitions
    (organization_id,review_id,from_status,to_status,actor_id,actor_role,rationale)
  VALUES (old.organization_id,new_id,old.status,_to_status,auth.uid(),
    coalesce(nullif(_reviewer_role,''),'workflow_actor'),coalesce(_rationale,''));
  PERFORM public.append_audit_event('gro_review.'||_to_status,'gro_review_versions',new_id::text,
    jsonb_build_object('previous_id',old.id,'version',next_version,'decision',_decision));
  RETURN new_id;
END;
$$;
REVOKE ALL ON FUNCTION public.start_gro_review(uuid,jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.transition_gro_review(uuid,integer,text,text,text,text,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_gro_review(uuid,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transition_gro_review(uuid,integer,text,text,text,text,jsonb) TO authenticated;

CREATE TABLE IF NOT EXISTS public.gro_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  approved_review_id uuid NOT NULL REFERENCES public.gro_review_versions(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (btrim(title)<>''),
  description text NOT NULL DEFAULT '',
  control_hierarchy text NOT NULL CHECK (control_hierarchy IN
    ('elimination','substitution','engineering_organizational','administrative','ppe','support')),
  owner_name text NOT NULL CHECK (btrim(owner_name)<>''),
  due_date date NOT NULL,
  resources text NOT NULL CHECK (btrim(resources)<>''),
  effectiveness_criterion text NOT NULL CHECK (btrim(effectiveness_criterion)<>''),
  review_date date NOT NULL,
  status text NOT NULL DEFAULT 'planned' CHECK (status IN
    ('planned','in_progress','implemented','effectiveness_reviewed','closed','blocked')),
  version integer NOT NULL DEFAULT 1,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.gro_action_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  action_id uuid NOT NULL REFERENCES public.gro_actions(id) ON DELETE RESTRICT,
  artifact_kind text NOT NULL CHECK (artifact_kind IN ('document','photo','record','metric','other')),
  reference text NOT NULL CHECK (btrim(reference)<>''),
  description text NOT NULL,
  content_hash text NOT NULL,
  classification text NOT NULL DEFAULT 'supporting_evidence'
    CHECK (classification='supporting_evidence'),
  captured_by uuid NOT NULL,
  captured_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.gro_effectiveness_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  action_id uuid NOT NULL REFERENCES public.gro_actions(id) ON DELETE RESTRICT,
  evidence_id uuid NOT NULL REFERENCES public.gro_action_evidence(id) ON DELETE RESTRICT,
  result text NOT NULL CHECK (result IN ('effective','partial','ineffective')),
  criterion_result text NOT NULL CHECK (btrim(criterion_result)<>''),
  reviewer_id uuid NOT NULL,
  reviewer_role text NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  reviewed_at timestamptz NOT NULL DEFAULT now(),
  next_review_date date
);
CREATE TABLE IF NOT EXISTS public.gro_reassessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  action_id uuid NOT NULL REFERENCES public.gro_actions(id) ON DELETE RESTRICT,
  source_signal_id uuid NOT NULL REFERENCES public.psychosocial_signals(id) ON DELETE RESTRICT,
  reassessment_signal_id uuid REFERENCES public.psychosocial_signals(id) ON DELETE RESTRICT,
  rationale text NOT NULL,
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','measured','reviewed')),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.gro_action_transitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  action_id uuid NOT NULL REFERENCES public.gro_actions(id) ON DELETE RESTRICT,
  from_status text,
  to_status text NOT NULL,
  actor_id uuid NOT NULL,
  expected_version integer NOT NULL,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.gro_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gro_action_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gro_effectiveness_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gro_reassessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gro_action_transitions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gro_actions_read ON public.gro_actions;
CREATE POLICY gro_actions_read ON public.gro_actions FOR SELECT TO authenticated
  USING (public.operational_role_allowed(organization_id,'executive_read'));
DROP POLICY IF EXISTS gro_evidence_read ON public.gro_action_evidence;
CREATE POLICY gro_evidence_read ON public.gro_action_evidence FOR SELECT TO authenticated
  USING (public.operational_role_allowed(organization_id,'action_write'));
DROP POLICY IF EXISTS gro_effectiveness_read ON public.gro_effectiveness_reviews;
CREATE POLICY gro_effectiveness_read ON public.gro_effectiveness_reviews FOR SELECT TO authenticated
  USING (public.operational_role_allowed(organization_id,'executive_read'));
DROP POLICY IF EXISTS gro_reassessments_read ON public.gro_reassessments;
CREATE POLICY gro_reassessments_read ON public.gro_reassessments FOR SELECT TO authenticated
  USING (public.operational_role_allowed(organization_id,'executive_read'));
DROP POLICY IF EXISTS gro_action_transitions_read ON public.gro_action_transitions;
CREATE POLICY gro_action_transitions_read ON public.gro_action_transitions FOR SELECT TO authenticated
  USING (public.operational_role_allowed(organization_id,'action_write'));
REVOKE ALL ON TABLE public.gro_actions, public.gro_action_evidence,
  public.gro_effectiveness_reviews, public.gro_reassessments, public.gro_action_transitions
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.gro_actions, public.gro_action_evidence,
  public.gro_effectiveness_reviews, public.gro_reassessments, public.gro_action_transitions
  TO authenticated;

CREATE OR REPLACE FUNCTION public.create_gro_action(
  _approved_review_id uuid, _title text, _description text, _control_hierarchy text,
  _owner_name text, _due_date date, _resources text, _effectiveness_criterion text,
  _review_date date
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.gro_review_versions%ROWTYPE; new_id uuid;
BEGIN
  SELECT * INTO r FROM public.gro_review_versions WHERE id=_approved_review_id;
  IF NOT FOUND OR r.status<>'approved' OR
     EXISTS (SELECT 1 FROM public.gro_review_versions child WHERE child.supersedes_id=r.id) OR
     NOT public.operational_role_allowed(r.organization_id,'action_write') THEN
    RAISE EXCEPTION 'approved_human_review_required';
  END IF;
  INSERT INTO public.gro_actions
    (organization_id,approved_review_id,title,description,control_hierarchy,owner_name,
     due_date,resources,effectiveness_criterion,review_date,created_by)
  VALUES (r.organization_id,r.id,_title,coalesce(_description,''),_control_hierarchy,_owner_name,
    _due_date,_resources,_effectiveness_criterion,_review_date,auth.uid()) RETURNING id INTO new_id;
  INSERT INTO public.gro_action_transitions
    (organization_id,action_id,from_status,to_status,actor_id,expected_version,notes)
  VALUES (r.organization_id,new_id,NULL,'planned',auth.uid(),0,'action created');
  PERFORM public.append_audit_event('gro_action.planned','gro_actions',new_id::text,
    jsonb_build_object('review_id',r.id,'hierarchy',_control_hierarchy,'due_date',_due_date));
  RETURN new_id;
END $$;

CREATE OR REPLACE FUNCTION public.add_gro_action_evidence(
  _action_id uuid, _artifact_kind text, _reference text, _description text, _content_hash text
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.gro_actions%ROWTYPE; new_id uuid;
BEGIN
  SELECT * INTO a FROM public.gro_actions WHERE id=_action_id;
  IF NOT FOUND OR NOT public.operational_role_allowed(a.organization_id,'action_write') THEN
    RAISE EXCEPTION 'forbidden_or_not_found';
  END IF;
  INSERT INTO public.gro_action_evidence
    (organization_id,action_id,artifact_kind,reference,description,content_hash,captured_by)
  VALUES (a.organization_id,a.id,_artifact_kind,_reference,_description,_content_hash,auth.uid())
  RETURNING id INTO new_id;
  PERFORM public.append_audit_event('gro_action.evidence_added','gro_action_evidence',new_id::text,
    jsonb_build_object('action_id',a.id,'artifact_kind',_artifact_kind,'content_hash',_content_hash));
  RETURN new_id;
END $$;

CREATE OR REPLACE FUNCTION public.review_gro_action_effectiveness(
  _action_id uuid, _evidence_id uuid, _result text, _criterion_result text,
  _reviewer_role text, _next_review_date date DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.gro_actions%ROWTYPE; new_id uuid;
BEGIN
  SELECT * INTO a FROM public.gro_actions WHERE id=_action_id;
  IF NOT FOUND OR NOT public.operational_role_allowed(a.organization_id,'action_write') THEN
    RAISE EXCEPTION 'forbidden_or_not_found';
  END IF;
  IF a.status <> 'implemented' THEN RAISE EXCEPTION 'implementation_required'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.gro_action_evidence e
    WHERE e.id=_evidence_id AND e.action_id=a.id AND e.organization_id=a.organization_id) THEN
    RAISE EXCEPTION 'implementation_evidence_required';
  END IF;
  INSERT INTO public.gro_effectiveness_reviews
    (organization_id,action_id,evidence_id,result,criterion_result,reviewer_id,reviewer_role,version,next_review_date)
  VALUES (a.organization_id,a.id,_evidence_id,_result,_criterion_result,auth.uid(),_reviewer_role,
    (SELECT coalesce(max(version),0)+1 FROM public.gro_effectiveness_reviews WHERE action_id=a.id),
    _next_review_date) RETURNING id INTO new_id;
  PERFORM public.append_audit_event('gro_action.effectiveness_recorded','gro_effectiveness_reviews',
    new_id::text,jsonb_build_object('action_id',a.id,'result',_result));
  RETURN new_id;
END $$;

CREATE OR REPLACE FUNCTION public.transition_gro_action(
  _action_id uuid, _expected_version integer, _to_status text, _notes text DEFAULT ''
) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.gro_actions%ROWTYPE; next_version integer; latest_result text;
BEGIN
  SELECT * INTO a FROM public.gro_actions WHERE id=_action_id FOR UPDATE;
  IF NOT FOUND OR NOT public.operational_role_allowed(a.organization_id,'action_write') THEN
    RAISE EXCEPTION 'forbidden_or_not_found';
  END IF;
  IF a.version<>_expected_version THEN RAISE EXCEPTION 'stale_version'; END IF;
  IF NOT ((a.status='planned' AND _to_status IN ('in_progress','blocked')) OR
          (a.status='blocked' AND _to_status='in_progress') OR
          (a.status='in_progress' AND _to_status IN ('implemented','blocked')) OR
          (a.status='implemented' AND _to_status='effectiveness_reviewed') OR
          (a.status='effectiveness_reviewed' AND _to_status IN ('closed','in_progress'))) THEN
    RAISE EXCEPTION 'invalid_action_transition';
  END IF;
  IF _to_status='implemented' AND NOT EXISTS
    (SELECT 1 FROM public.gro_action_evidence e WHERE e.action_id=a.id) THEN
    RAISE EXCEPTION 'implementation_evidence_required';
  END IF;
  IF _to_status IN ('effectiveness_reviewed','closed') THEN
    SELECT er.result INTO latest_result FROM public.gro_effectiveness_reviews er
      WHERE er.action_id=a.id ORDER BY er.version DESC LIMIT 1;
    IF latest_result IS NULL THEN RAISE EXCEPTION 'effectiveness_review_required'; END IF;
    IF _to_status='closed' AND latest_result<>'effective' THEN
      RAISE EXCEPTION 'effective_result_required_to_close';
    END IF;
  END IF;
  next_version:=a.version+1;
  UPDATE public.gro_actions SET status=_to_status,version=next_version,updated_at=now() WHERE id=a.id;
  INSERT INTO public.gro_action_transitions
    (organization_id,action_id,from_status,to_status,actor_id,expected_version,notes)
  VALUES (a.organization_id,a.id,a.status,_to_status,auth.uid(),_expected_version,coalesce(_notes,''));
  PERFORM public.append_audit_event('gro_action.'||_to_status,'gro_actions',a.id::text,
    jsonb_build_object('from',a.status,'version',next_version,'notes',coalesce(_notes,'')));
  RETURN next_version;
END $$;

CREATE OR REPLACE FUNCTION public.plan_gro_reassessment(
  _action_id uuid, _reassessment_signal_id uuid, _rationale text
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.gro_actions%ROWTYPE; source_signal uuid; target_org uuid; new_id uuid;
BEGIN
  SELECT * INTO a FROM public.gro_actions WHERE id=_action_id;
  IF NOT FOUND OR a.status<>'closed' OR
     NOT public.operational_role_allowed(a.organization_id,'action_write') THEN
    RAISE EXCEPTION 'closed_effective_action_required';
  END IF;
  SELECT rv.signal_id INTO source_signal FROM public.gro_review_versions rv
    WHERE rv.id=a.approved_review_id;
  IF _reassessment_signal_id IS NOT NULL THEN
    SELECT organization_id INTO target_org FROM public.psychosocial_signals
      WHERE id=_reassessment_signal_id;
    IF target_org IS DISTINCT FROM a.organization_id THEN RAISE EXCEPTION 'tenant_mismatch'; END IF;
  END IF;
  INSERT INTO public.gro_reassessments
    (organization_id,action_id,source_signal_id,reassessment_signal_id,rationale,status,created_by)
  VALUES (a.organization_id,a.id,source_signal,_reassessment_signal_id,_rationale,
    CASE WHEN _reassessment_signal_id IS NULL THEN 'planned' ELSE 'measured' END,auth.uid())
  RETURNING id INTO new_id;
  PERFORM public.append_audit_event('gro_reassessment.planned','gro_reassessments',new_id::text,
    jsonb_build_object('action_id',a.id,'reassessment_signal_id',_reassessment_signal_id));
  RETURN new_id;
END $$;

REVOKE ALL ON FUNCTION public.create_gro_action(uuid,text,text,text,text,date,text,text,date) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.add_gro_action_evidence(uuid,text,text,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.review_gro_action_effectiveness(uuid,uuid,text,text,text,date) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.transition_gro_action(uuid,integer,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.plan_gro_reassessment(uuid,uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_gro_action(uuid,text,text,text,text,date,text,text,date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_gro_action_evidence(uuid,text,text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.review_gro_action_effectiveness(uuid,uuid,text,text,text,date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transition_gro_action(uuid,integer,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.plan_gro_reassessment(uuid,uuid,text) TO authenticated;

CREATE OR REPLACE VIEW public.gro_evidence_lineage
WITH (security_invoker=true) AS
SELECT
  s.organization_id, s.cycle_id, s.id AS signal_id, s.aggregate_hash,
  rv.id AS review_id, rv.version AS review_version, rv.status AS review_status,
  rv.risk_classification, rv.approved_at,
  a.id AS action_id, a.status AS action_status, a.control_hierarchy,
  e.id AS evidence_id, e.content_hash AS evidence_hash,
  er.id AS effectiveness_review_id, er.result AS effectiveness_result,
  ra.id AS reassessment_id, ra.reassessment_signal_id
FROM public.psychosocial_signals s
LEFT JOIN public.gro_review_versions rv ON rv.signal_id=s.id
LEFT JOIN public.gro_actions a ON a.approved_review_id=rv.id
LEFT JOIN public.gro_action_evidence e ON e.action_id=a.id
LEFT JOIN public.gro_effectiveness_reviews er ON er.action_id=a.id
LEFT JOIN public.gro_reassessments ra ON ra.action_id=a.id;
REVOKE ALL ON public.gro_evidence_lineage FROM PUBLIC,anon;
GRANT SELECT ON public.gro_evidence_lineage TO authenticated;

CREATE OR REPLACE FUNCTION public.operational_health()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT jsonb_build_object(
    'status','ok',
    'risk_engine',coalesce((SELECT enabled FROM public.runtime_gates WHERE key='risk_engine'),false),
    'canonical_source_lock',(SELECT release_hash FROM public.instrument_versions
      WHERE id='b2000000-0000-4000-8000-000000000002'),
    'real_worker_responses',(SELECT count(*) FROM public.responses r JOIN public.cycles c ON c.id=r.cycle_id
      WHERE c.data_classification='real_worker' OR r.collection_context='real_worker'),
    'timestamp',date_trunc('minute',now())
  )
  WHERE auth.uid() IS NOT NULL
$$;
REVOKE ALL ON FUNCTION public.operational_health() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.operational_health() TO authenticated;

-- Client roles never mutate operational chain tables directly.
REVOKE INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER
  ON public.psychosocial_signals,public.gro_review_versions,public.gro_review_transitions,
     public.gro_actions,public.gro_action_evidence,public.gro_effectiveness_reviews,
     public.gro_reassessments,public.gro_action_transitions
  FROM anon,authenticated;
-- Public respondents use only SECURITY DEFINER invitation/submission RPCs.
REVOKE ALL PRIVILEGES ON TABLE public.invitations FROM anon;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL PRIVILEGES ON TABLES FROM anon,authenticated;

-- ── POSTCONDITION CHECKS ─────────────────────────────────────────────────────
DO $$
DECLARE
  v_risk_engine boolean;
BEGIN
  IF to_regclass('public.psychosocial_signals') IS NULL THEN
    RAISE EXCEPTION 'orc2_bridge_03_postcondition_failed: psychosocial_signals still missing';
  END IF;
  IF to_regclass('public.gro_actions') IS NULL THEN
    RAISE EXCEPTION 'orc2_bridge_03_postcondition_failed: gro_actions still missing';
  END IF;
  IF to_regprocedure('public.freeze_canonical_cycle_signals(uuid)') IS NULL THEN
    RAISE EXCEPTION 'orc2_bridge_03_postcondition_failed: freeze_canonical_cycle_signals missing';
  END IF;

  SELECT enabled INTO v_risk_engine FROM public.runtime_gates WHERE key = 'risk_engine';
  IF v_risk_engine IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'orc2_bridge_03_postcondition_failed: risk_engine is not false';
  END IF;

  IF has_table_privilege('anon', 'public.psychosocial_signals', 'SELECT') THEN
    RAISE EXCEPTION 'orc2_bridge_03_postcondition_failed: anon can read psychosocial_signals';
  END IF;
  IF has_table_privilege('authenticated', 'public.psychosocial_signals', 'INSERT') THEN
    RAISE EXCEPTION 'orc2_bridge_03_postcondition_failed: authenticated has direct INSERT on psychosocial_signals';
  END IF;
END $$;

COMMIT;
```

## E) FINAL POSTCHECK — READ-ONLY (run after all three bridges commit)

Run each block below in the SQL Editor. All are `SELECT`-only.

### Security

```sql
-- RISK_ENGINE — expect f
SELECT enabled AS risk_engine FROM public.runtime_gates WHERE key = 'risk_engine';

-- LEGACY_AUTOFINALIZATION_BLOCKED — compute_cycle_risk still gated by risk_engine;
-- expect the function to exist AND risk_engine=false (already proven above).
-- This confirms the legacy auto-finalization PATH exists but cannot execute.
SELECT to_regprocedure('public.compute_cycle_risk(uuid)') IS NOT NULL AS legacy_function_present;

-- ACL least privilege — expect 0 rows (no anon/authenticated dangerous grant
-- on the three sensitive tables)
SELECT grantee, table_name, privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND table_name IN ('responses','user_roles','leads')
  AND grantee IN ('anon','authenticated');

-- TRUNCATE hardening — expect 0 rows (no anon/authenticated TRUNCATE/
-- REFERENCES/TRIGGER on ANY public table)
SELECT c.relname AS table_name, r.rolname AS grantee, a.privilege_type
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
CROSS JOIN (VALUES ('anon'),('authenticated')) AS g(rolename)
JOIN pg_roles r ON r.rolname = g.rolename
CROSS JOIN (VALUES ('TRUNCATE'),('REFERENCES'),('TRIGGER')) AS a(privilege_type)
WHERE c.relkind = 'r'
  AND has_table_privilege(r.rolname, c.oid, a.privilege_type);

-- RLS — expect 0 rows (every public table has RLS enabled)
SELECT c.relname FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity;

-- SECDEF / EXECUTE allowlist — expect 0 (zero application functions
-- executable by PUBLIC)
SELECT count(*) AS public_executable_functions FROM pg_proc p
WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f'
  AND p.prorettype <> 'trigger'::regtype
  AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
  AND has_function_privilege('public', p.oid, 'EXECUTE');

-- EXECUTE allowlist — expect exactly these 5 for anon (the 4 pre-existing
-- plus the new canonical submission RPC)
SELECT p.proname FROM pg_proc p
WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f'
  AND p.prorettype <> 'trigger'::regtype
  AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
  AND has_function_privilege('anon', p.oid, 'EXECUTE')
ORDER BY p.proname;
-- expect: find_org_by_invite_code, invitation_lookup, submit_canonical_response,
--         submit_lead, submit_response

-- TENANT_ISOLATION — no direct probe possible read-only without two real
-- tenant sessions; this bridge does not change any tenant-scoping policy
-- (current_org()-based policies are untouched). Structural proxy: confirm
-- current_org() and has_any_role(...) are still authenticated-executable
-- (if not, EVERY tenant-scoped RLS policy silently fails open to zero rows,
-- not to cross-tenant leakage — but breakage should still be caught here).
SELECT has_function_privilege('authenticated','public.current_org()','EXECUTE') AS current_org_ok,
       has_function_privilege('authenticated','public.has_any_role(uuid,uuid,public.app_role[])','EXECUTE') AS has_any_role_ok;
-- expect t, t
```

### Scientific (COPSOQ II-Br SHORT)

```sql
-- COPSOQ_II_BR_SHORT_PRESENT, 40/23 — expect true, 40, 23
SELECT
  (to_regclass('public.canonical_response_submissions') IS NOT NULL) AS present,
  (SELECT count(*) FROM public.instrument_items WHERE version_id = 'b2000000-0000-4000-8000-000000000002') AS item_count,
  (SELECT count(*) FROM public.instrument_dimensions WHERE version_id = 'b2000000-0000-4000-8000-000000000002') AS dimension_count;

-- SCIENTIFIC_SOURCE_LOCK — expect the fixed hash below
SELECT release_hash FROM public.instrument_versions
 WHERE id = 'b2000000-0000-4000-8000-000000000002';
-- expect: 6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97

-- CONSENT_FAIL_CLOSED — governance state must still be exactly this;
-- if productPolicy or licenseStatus ever differ from PENDING, the RPC's own
-- runtime check (already in the function body) blocks submission regardless.
SELECT
  status, usage_scope,
  manifest #>> '{governance,licenseStatus}' AS license_status,
  manifest #>> '{governance,productPolicy}' AS product_policy,
  manifest #>> '{governance,automaticGroConversion}' AS auto_gro_conversion
FROM public.instrument_versions WHERE id = 'b2000000-0000-4000-8000-000000000002';
-- expect: in_review | synthetic_only | GOVERNANCE_PENDING |
--         PRODUCT_POLICY_PENDING_EXTERNAL_SCIENTIFIC_CONFIRMATION | false

-- IDEMPOTENT_SUBMISSION — structural proof: canonical_response_submissions
-- has a UNIQUE constraint on (invitation_id, idempotency_key)
SELECT conname FROM pg_constraint
WHERE conrelid = 'public.canonical_response_submissions'::regclass
  AND contype = 'u';
-- expect at least one row (the (invitation_id, idempotency_key) unique key)

-- K_ANON_MIN_5 — structural proof: the CHECK constraint on
-- psychosocial_signals.n_responses >= 5
SELECT pg_get_constraintdef(oid) FROM pg_constraint
WHERE conrelid = 'public.psychosocial_signals'::regclass AND contype = 'c'
  AND pg_get_constraintdef(oid) LIKE '%n_responses%';
-- expect a definition containing "n_responses >= 5"
```

### GRO (operational evidence chain)

```sql
-- HUMAN_REVIEW / ACTION / EVIDENCE / EFFECTIVENESS / REASSESSMENT —
-- structural proof that all five tables exist with RLS enabled
SELECT c.relname, c.relrowsecurity FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('gro_review_versions','gro_actions','gro_action_evidence',
                     'gro_effectiveness_reviews','gro_reassessments')
ORDER BY c.relname;
-- expect all 5 rows present, relrowsecurity = t for every row

-- PSYCHOSOCIAL_SIGNAL_SEPARATE_FROM_FINAL_RISK — structural proof: the
-- freeze function writes psychosocial_signals, and separately the review
-- workflow requires an explicit qualified-human approval
-- (transition_gro_review enforces reviewer_role IN a fixed allowlist AND
-- decision/rationale/probability/severity/classification/evidence non-empty
-- before status can become 'approved' — see function body above).
SELECT prosrc LIKE '%qualified_human_approval_required%' AS enforces_human_gate
FROM pg_proc WHERE oid = to_regprocedure('public.transition_gro_review(uuid,integer,text,text,text,text,jsonb)');
-- expect t

-- AUDIT_LINEAGE — expect the view to exist and be queryable (0 rows expected
-- since no synthetic cycle has been frozen yet on the public project)
SELECT count(*) FROM public.gro_evidence_lineage;
```

## F) ABORT RULES

If any precondition or postcondition in this packet fails at any point:

1. **STOP.** Do not run the next bridge in the sequence.
2. **Do not** attempt `migration repair` or any migration-ledger surgery.
3. **Do not** edit the SQL ad hoc to "fix" the failure inline. Every bridge
   file is fixed content matched to the SHA-256 hashes in this packet and in
   `docs/ORC2_PUBLIC_BRIDGE_RUNBOOK.md`; if a change is genuinely needed, it
   must go through the same review process as these three files, not a
   live edit in the SQL Editor.
4. **Do not** reset, truncate, or otherwise destructively modify the
   database to retry from a clean state.
5. **Do not** execute any further write. Record the exact error message
   (Postgres surfaces the precise `RAISE EXCEPTION` text) and stop.

Because each bridge file is a single `BEGIN` ... `COMMIT` transaction with
its postcondition check *inside* that transaction, a failure during a bridge
automatically rolls back everything that file attempted — there is no
partial-apply state to clean up for a single-file failure. If a bridge
already committed successfully and a *later* bridge or postcheck reveals a
problem, do not roll back the earlier commit; follow the forward-fix plan in
`docs/ORC2_PUBLIC_BRIDGE_RUNBOOK.md` instead (a new, additional forward-only
migration, never a rewrite or reset).

## Report

```
PACKET_READY=true
EXPECTED_ADMIN_BASELINE=organizations=2, profiles=2, user_roles=2, leads=5, cycles=0, responses=0, risk_scores=0 (classified as EXPECTED_ADMIN_BASELINE, confirmed through a separate already-authorized administrative channel per user instruction — not derived from this agent's own anon-key probing, which is documented separately and explicitly not conflated with this baseline)
PRECHECK_SQL_READY=true (single read-only query in Section A, to run in Lovable Cloud SQL Editor before Bridge 01)
BRIDGE_01_SHA=7e7520c9206730dc55eb158f520b625a60150528a4b28f88159b76d50d5984f7
BRIDGE_02_SHA=bcf56c531ea619d93467672b2e7bfb190847c0bf35798e0200162aa4f5b54d20
BRIDGE_03_SHA=fd6f58af259445fe2596a210de28dbf9ae661c162e58a7de5e33510119b2df75
BACKUP_VERIFICATION_REQUIRED=true
NEXT=HUMAN_SQL_EDITOR_EXECUTION
```

No SQL in this document has been executed. All three hashes were
recomputed directly against the committed files immediately before writing
this packet and match `docs/ORC2_PUBLIC_BRIDGE_RUNBOOK.md` exactly.
