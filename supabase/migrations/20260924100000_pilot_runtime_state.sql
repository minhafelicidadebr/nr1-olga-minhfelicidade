-- PILOT_RUNTIME_STATE — authoritative, derived pilot/cycle runtime read model
-- ============================================================================
-- One governed RPC that derives the operational state of a cycle's real-pilot
-- contract from existing canonical sources (cycles, pilot_activations,
-- instrument_versions, retention_policies, responses, runtime_gates). Never
-- returns individual response content — only counts and booleans. State is
-- DERIVED here, in one place, so the frontend never reimplements this state
-- machine independently in multiple pages.
--
-- Forward-only, additive. Does not touch risk_engine, COPSOQ scoring, the
-- GRO review/action workflow, k-anonymity enforcement, tenant isolation, or
-- any existing table's RLS/grants.
-- ============================================================================

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.cycles') IS NULL THEN
    RAISE EXCEPTION 'pilot_runtime_state_precondition_failed: cycles missing';
  END IF;
  IF to_regclass('public.pilot_activations') IS NULL THEN
    RAISE EXCEPTION 'pilot_runtime_state_precondition_failed: pilot_activations missing';
  END IF;
  IF to_regclass('public.instrument_versions') IS NULL THEN
    RAISE EXCEPTION 'pilot_runtime_state_precondition_failed: instrument_versions missing';
  END IF;
  IF to_regprocedure('public.current_org()') IS NULL THEN
    RAISE EXCEPTION 'pilot_runtime_state_precondition_failed: current_org() missing';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.get_pilot_runtime_state(_cycle_id uuid)
RETURNS TABLE (
  organization_id uuid,
  cycle_id uuid,
  cycle_status text,
  data_classification text,
  instrument_version_id uuid,
  instrument_status text,
  usage_scope text,
  activation_status text,
  retention_policy_present boolean,
  response_count integer,
  k_threshold_reached boolean,
  risk_engine boolean,
  runtime_state text,
  blocking_reasons text[]
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  cyc record;
  act record;
  v_instrument_status text;
  v_usage_scope text;
  v_response_count integer;
  v_retention_present boolean;
  v_risk_engine boolean;
  v_state text;
  v_blockers text[] := ARRAY[]::text[];
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'forbidden_or_not_found'; END IF;

  SELECT c.id, c.organization_id, c.status::text AS status, c.data_classification,
         c.instrument_version_id
    INTO cyc
    FROM public.cycles c
   WHERE c.id = _cycle_id AND c.organization_id = public.current_org();
  IF NOT FOUND THEN RAISE EXCEPTION 'forbidden_or_not_found'; END IF;

  -- Tenant-scoped, RLS-equivalent read: pilot_activations RLS already
  -- restricts to owner|admin|dpo|manager, but this function additionally
  -- pins the lookup to the caller's own organization defensively.
  SELECT pa.id, pa.status, pa.retention_policy_id, pa.instrument_version_id
    INTO act
    FROM public.pilot_activations pa
   WHERE pa.cycle_id = cyc.id AND pa.organization_id = cyc.organization_id;

  SELECT v.status::text, v.usage_scope
    INTO v_instrument_status, v_usage_scope
    FROM public.instrument_versions v
   WHERE v.id = cyc.instrument_version_id;

  SELECT count(*)::integer INTO v_response_count
    FROM public.responses r WHERE r.cycle_id = cyc.id;

  v_retention_present := (act.retention_policy_id IS NOT NULL);

  SELECT enabled INTO v_risk_engine FROM public.runtime_gates WHERE key = 'risk_engine';
  v_risk_engine := coalesce(v_risk_engine, false);

  -- ── Blocking reasons (accumulated, not exclusive) ──────────────────────────
  IF act.id IS NULL OR act.retention_policy_id IS NULL THEN
    v_blockers := v_blockers || 'RETENTION_POLICY_REQUIRED'::text;
  END IF;
  IF cyc.instrument_version_id IS NULL OR v_instrument_status IS DISTINCT FROM 'production_approved' THEN
    v_blockers := v_blockers || 'INSTRUMENT_NOT_PRODUCTION_APPROVED'::text;
  END IF;
  IF cyc.instrument_version_id IS NULL OR v_usage_scope IS DISTINCT FROM 'real_worker_approved' THEN
    v_blockers := v_blockers || 'INSTRUMENT_NOT_REAL_WORKER_APPROVED'::text;
  END IF;
  IF act.id IS NULL OR act.status = 'requested' THEN
    v_blockers := v_blockers || 'DPO_APPROVAL_REQUIRED'::text;
  END IF;
  IF act.id IS NULL OR act.status IN ('requested', 'approved') THEN
    v_blockers := v_blockers || 'ACTIVATION_REQUIRED'::text;
  END IF;
  IF cyc.status NOT IN ('draft', 'open') THEN
    v_blockers := v_blockers || 'CYCLE_NOT_OPEN'::text;
  END IF;

  -- ── Runtime state (fail-closed: most restrictive state wins on ambiguity) ─
  IF act.id IS NOT NULL AND act.status = 'activated' AND cyc.data_classification = 'real_worker' THEN
    v_state := 'PILOT_ACTIVE';
    v_blockers := ARRAY[]::text[]; -- collection is actually open; no blockers to report
  ELSIF act.id IS NOT NULL AND act.status = 'revoked' THEN
    v_state := 'PILOT_REVOKED';
  ELSIF cyc.status IN ('closed', 'archived')
        AND (act.id IS NULL OR act.status <> 'activated') THEN
    v_state := 'PILOT_CLOSED';
  ELSIF act.id IS NOT NULL AND act.status = 'approved' THEN
    IF v_retention_present
       AND v_instrument_status = 'production_approved'
       AND v_usage_scope = 'real_worker_approved' THEN
      v_state := 'PILOT_READY';
    ELSE
      v_state := 'PILOT_APPROVED';
    END IF;
  ELSIF act.id IS NOT NULL AND act.status = 'requested' THEN
    v_state := 'PILOT_REQUESTED';
  ELSIF act.id IS NULL AND cyc.data_classification <> 'synthetic' THEN
    v_state := 'PILOT_PREPARATION';
  ELSE
    v_state := 'DEMO_SYNTHETIC';
    v_blockers := ARRAY[]::text[]; -- synthetic path has no real-pilot blockers to report
  END IF;

  RETURN QUERY SELECT
    cyc.organization_id, cyc.id, cyc.status, cyc.data_classification,
    cyc.instrument_version_id, v_instrument_status, v_usage_scope,
    act.status, v_retention_present, v_response_count,
    (v_response_count >= 5), v_risk_engine, v_state, v_blockers;
END;
$$;

REVOKE ALL ON FUNCTION public.get_pilot_runtime_state(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_pilot_runtime_state(uuid) TO authenticated, service_role;

-- ── POSTCONDITION CHECKS ─────────────────────────────────────────────────────
DO $$
BEGIN
  IF to_regprocedure('public.get_pilot_runtime_state(uuid)') IS NULL THEN
    RAISE EXCEPTION 'pilot_runtime_state_postcondition_failed: function missing';
  END IF;
  IF has_function_privilege('anon', 'public.get_pilot_runtime_state(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'pilot_runtime_state_postcondition_failed: anon can execute';
  END IF;
  IF has_function_privilege('public', 'public.get_pilot_runtime_state(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'pilot_runtime_state_postcondition_failed: PUBLIC gained default EXECUTE';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.get_pilot_runtime_state(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'pilot_runtime_state_postcondition_failed: authenticated cannot execute';
  END IF;
END $$;

COMMIT;
