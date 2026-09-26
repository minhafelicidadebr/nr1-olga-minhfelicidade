-- PILOT_ACTIVATION_CONTRACT — governed, pilot-scoped real-worker activation
-- ============================================================================
-- Purpose: the ONLY path by which a specific (organization, cycle,
-- instrument_version) triple may collect real-worker data. This migration
-- does NOT change any existing synthetic behavior, does NOT enable
-- risk_engine, does NOT relax k-anonymity, tenant isolation, or human GRO
-- review. It does not globally authorize real-worker collection anywhere.
--
-- submit_canonical_response (migration 42/bridge 02) is untouched by this
-- file. Real-pilot submission is a SEPARATE RPC (submit_real_pilot_response,
-- added here) that shares validation shape but never modifies the synthetic
-- path, so existing synthetic tests (18, 19) cannot regress from this change.
--
-- State machine: requested -> approved -> activated, or -> revoked from any
-- non-terminal state. Approval requires the 'dpo' role (public.app_role
-- already defines it). Activation is a distinct step from approval so a DPO
-- can approve ahead of a scheduled go-live without collection starting early.
-- ============================================================================

BEGIN;

-- ── PRECONDITION ─────────────────────────────────────────────────────────────
DO $$
BEGIN
  IF to_regclass('public.cycles') IS NULL THEN
    RAISE EXCEPTION 'pilot_activation_precondition_failed: public.cycles missing';
  END IF;
  IF to_regclass('public.instrument_versions') IS NULL THEN
    RAISE EXCEPTION 'pilot_activation_precondition_failed: public.instrument_versions missing';
  END IF;
  IF to_regprocedure('public.append_audit_event(text,text,text,jsonb)') IS NULL THEN
    RAISE EXCEPTION 'pilot_activation_precondition_failed: public.append_audit_event missing';
  END IF;
  IF to_regprocedure('public.has_any_role(uuid,uuid,app_role[])') IS NULL THEN
    RAISE EXCEPTION 'pilot_activation_precondition_failed: public.has_any_role missing';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'app_role' AND e.enumlabel = 'dpo'
  ) THEN
    RAISE EXCEPTION 'pilot_activation_precondition_failed: app_role has no dpo label';
  END IF;
END $$;

-- ── SCHEMA ────────────────────────────────────────────────────────────────────
CREATE TABLE public.pilot_activations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  cycle_id uuid NOT NULL REFERENCES public.cycles(id) ON DELETE RESTRICT,
  instrument_version_id uuid NOT NULL REFERENCES public.instrument_versions(id) ON DELETE RESTRICT,
  consent_version text NOT NULL CHECK (btrim(consent_version) <> ''),
  privacy_notice_version text NOT NULL CHECK (btrim(privacy_notice_version) <> ''),
  retention_policy_id uuid, -- FK added by the retention lifecycle migration; NOT NULL enforced there
  status text NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested', 'approved', 'activated', 'revoked')),
  requested_by uuid NOT NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  approved_by uuid,
  approver_role text,
  approval_evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  approved_at timestamptz,
  activated_at timestamptz,
  revoked_by uuid,
  revoked_reason text,
  revoked_at timestamptz,
  CONSTRAINT pilot_activations_org_cycle_match CHECK (true), -- enforced in RPCs (cross-row check)
  UNIQUE (cycle_id)
);
COMMENT ON TABLE public.pilot_activations IS
  'Governed, pilot-scoped contract. A cycle may collect real-worker data only '
  'through this table reaching status=activated via approve_pilot_activation '
  '(dpo role) then activate_pilot. No other code path may flip '
  'cycles.data_classification to real_worker or an instrument version to '
  'usage_scope=real_worker_approved / status=production_approved.';

ALTER TABLE public.pilot_activations ENABLE ROW LEVEL SECURITY;
CREATE POLICY pilot_activations_read ON public.pilot_activations
  FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), organization_id,
    ARRAY['owner','admin','dpo','manager']::app_role[]));
REVOKE ALL ON TABLE public.pilot_activations FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.pilot_activations TO authenticated;

-- ── RPCs ──────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.request_pilot_activation(
  _cycle_id uuid,
  _consent_version text,
  _privacy_notice_version text
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  cyc record;
  new_id uuid;
BEGIN
  SELECT c.id, c.organization_id, c.instrument_version_id, c.status::text AS status
    INTO cyc FROM public.cycles c WHERE c.id = _cycle_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'cycle_not_found'; END IF;
  IF NOT public.has_any_role(auth.uid(), cyc.organization_id, ARRAY['owner','admin']::app_role[]) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF cyc.instrument_version_id IS NULL THEN RAISE EXCEPTION 'instrument_version_required'; END IF;
  IF btrim(coalesce(_consent_version,'')) = '' OR btrim(coalesce(_privacy_notice_version,'')) = '' THEN
    RAISE EXCEPTION 'invalid_request';
  END IF;
  IF EXISTS (SELECT 1 FROM public.pilot_activations WHERE cycle_id = _cycle_id) THEN
    RAISE EXCEPTION 'activation_already_requested';
  END IF;

  INSERT INTO public.pilot_activations (
    organization_id, cycle_id, instrument_version_id,
    consent_version, privacy_notice_version, requested_by
  ) VALUES (
    cyc.organization_id, cyc.id, cyc.instrument_version_id,
    _consent_version, _privacy_notice_version, auth.uid()
  ) RETURNING id INTO new_id;

  PERFORM public.append_audit_event('pilot.requested', 'pilot_activations', new_id::text,
    jsonb_build_object('cycle_id', cyc.id, 'instrument_version_id', cyc.instrument_version_id));
  RETURN new_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.approve_pilot_activation(
  _activation_id uuid,
  _evidence jsonb DEFAULT '{}'::jsonb
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE a public.pilot_activations%ROWTYPE;
BEGIN
  SELECT * INTO a FROM public.pilot_activations WHERE id = _activation_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'activation_not_found'; END IF;
  IF NOT public.has_any_role(auth.uid(), a.organization_id, ARRAY['dpo']::app_role[]) THEN
    RAISE EXCEPTION 'qualified_privacy_approval_required';
  END IF;
  IF a.status <> 'requested' THEN RAISE EXCEPTION 'invalid_activation_transition'; END IF;
  IF _evidence IS NULL OR jsonb_typeof(_evidence) <> 'object' OR _evidence = '{}'::jsonb THEN
    RAISE EXCEPTION 'approval_evidence_required';
  END IF;

  UPDATE public.pilot_activations SET
    status = 'approved',
    approved_by = auth.uid(),
    approver_role = 'dpo',
    approval_evidence = _evidence,
    approved_at = now()
  WHERE id = a.id;

  PERFORM public.append_audit_event('pilot.approved', 'pilot_activations', a.id::text,
    jsonb_build_object('cycle_id', a.cycle_id, 'evidence', _evidence));
END;
$$;

CREATE OR REPLACE FUNCTION public.activate_pilot(_activation_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE a public.pilot_activations%ROWTYPE; ver record; cyc record;
BEGIN
  SELECT * INTO a FROM public.pilot_activations WHERE id = _activation_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'activation_not_found'; END IF;
  IF NOT public.has_any_role(auth.uid(), a.organization_id, ARRAY['owner','admin','dpo']::app_role[]) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF a.status <> 'approved' THEN RAISE EXCEPTION 'invalid_activation_transition'; END IF;
  IF a.retention_policy_id IS NULL THEN RAISE EXCEPTION 'retention_policy_required'; END IF;

  SELECT status::text, usage_scope, manifest INTO ver
    FROM public.instrument_versions WHERE id = a.instrument_version_id;
  IF NOT FOUND OR ver.status <> 'production_approved' OR ver.usage_scope <> 'real_worker_approved' THEN
    RAISE EXCEPTION 'instrument_not_governed_for_real_worker_use';
  END IF;

  SELECT organization_id, status::text AS status INTO cyc
    FROM public.cycles WHERE id = a.cycle_id FOR UPDATE;
  IF cyc.organization_id IS DISTINCT FROM a.organization_id THEN RAISE EXCEPTION 'tenant_mismatch'; END IF;

  UPDATE public.cycles SET data_classification = 'real_worker' WHERE id = a.cycle_id;
  UPDATE public.pilot_activations SET status = 'activated', activated_at = now() WHERE id = a.id;

  PERFORM public.append_audit_event('pilot.activated', 'pilot_activations', a.id::text,
    jsonb_build_object('cycle_id', a.cycle_id, 'instrument_version_id', a.instrument_version_id));
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_pilot_activation(_activation_id uuid, _reason text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE a public.pilot_activations%ROWTYPE;
BEGIN
  SELECT * INTO a FROM public.pilot_activations WHERE id = _activation_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'activation_not_found'; END IF;
  IF NOT public.has_any_role(auth.uid(), a.organization_id, ARRAY['owner','admin','dpo']::app_role[]) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF a.status = 'revoked' THEN RAISE EXCEPTION 'already_revoked'; END IF;
  IF btrim(coalesce(_reason,'')) = '' THEN RAISE EXCEPTION 'revocation_reason_required'; END IF;

  IF a.status = 'activated' THEN
    UPDATE public.cycles SET data_classification = 'unclassified' WHERE id = a.cycle_id;
  END IF;

  UPDATE public.pilot_activations SET
    status = 'revoked', revoked_by = auth.uid(), revoked_reason = _reason, revoked_at = now()
  WHERE id = a.id;

  PERFORM public.append_audit_event('pilot.revoked', 'pilot_activations', a.id::text,
    jsonb_build_object('cycle_id', a.cycle_id, 'reason', _reason));
END;
$$;

REVOKE ALL ON FUNCTION public.request_pilot_activation(uuid,text,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.approve_pilot_activation(uuid,jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.activate_pilot(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.revoke_pilot_activation(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION
  public.request_pilot_activation(uuid,text,text),
  public.approve_pilot_activation(uuid,jsonb),
  public.activate_pilot(uuid),
  public.revoke_pilot_activation(uuid,text)
TO authenticated;
-- Closing PUBLIC also removes service_role's only path to EXECUTE (it was
-- never granted directly, only inherited PUBLIC's default). service_role
-- already bypasses RLS (BYPASSRLS); restricting function ACL would not
-- reduce its reach, only break backend/service-role callers. Preserve its
-- effective privilege explicitly, matching the established convention
-- (see 10_execute_allowlist.test.sql, BLOCO 4b).
GRANT EXECUTE ON FUNCTION
  public.request_pilot_activation(uuid,text,text),
  public.approve_pilot_activation(uuid,jsonb),
  public.activate_pilot(uuid),
  public.revoke_pilot_activation(uuid,text)
TO service_role;

-- ── REAL-PILOT SUBMISSION PATH (separate from submit_canonical_response) ────
-- Mirrors the canonical validation shape but requires an activated pilot
-- contract in addition to data_classification='real_worker'. This function
-- does not exist until this migration; submit_canonical_response is not
-- modified anywhere in this file.
CREATE OR REPLACE FUNCTION public.submit_real_pilot_response(
  _token text,
  _answers jsonb,
  _consent_granted boolean,
  _consent_version text,
  _consented_at timestamptz,
  _privacy_notice_version text,
  _idempotency_key uuid
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  inv public.invitations%ROWTYPE;
  cyc record;
  act public.pilot_activations%ROWTYPE;
  ver record;
  existing_response uuid;
  new_response uuid;
  kv record;
  submitted_count integer;
  allowed_count integer;
  value_allowed boolean;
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

  -- Independent, doubly-enforced real-worker gate: classification AND an
  -- activated governance contract for this exact cycle+instrument. Neither
  -- check alone is sufficient; both must hold.
  IF cyc.data_classification <> 'real_worker' THEN RAISE EXCEPTION 'real_worker_collection_not_activated'; END IF;
  SELECT * INTO act FROM public.pilot_activations
    WHERE cycle_id = cyc.id AND status = 'activated';
  IF NOT FOUND OR act.organization_id IS DISTINCT FROM cyc.organization_id
     OR act.instrument_version_id IS DISTINCT FROM cyc.instrument_version_id THEN
    RAISE EXCEPTION 'real_worker_collection_not_activated';
  END IF;

  IF cyc.instrument_version_id IS NULL THEN RAISE EXCEPTION 'instrument_version_required'; END IF;
  SELECT v.status::text AS status, v.usage_scope, v.manifest, d.code
    INTO ver
    FROM public.instrument_versions v
    JOIN public.instrument_definitions d ON d.id = v.definition_id
    WHERE v.id = cyc.instrument_version_id;
  IF NOT FOUND OR ver.code <> 'copsoq2_br_short' THEN RAISE EXCEPTION 'canonical_instrument_required'; END IF;
  IF ver.status <> 'production_approved' OR ver.usage_scope <> 'real_worker_approved' THEN
    RAISE EXCEPTION 'instrument_governance_blocked';
  END IF;

  IF _consent_granted IS DISTINCT FROM true
     OR _consent_version IS DISTINCT FROM act.consent_version
     OR _privacy_notice_version IS DISTINCT FROM act.privacy_notice_version
     OR _consented_at IS NULL
     OR _consented_at > now() + interval '5 minutes'
     OR _consented_at < now() - interval '24 hours' THEN
    RAISE EXCEPTION 'invalid_consent';
  END IF;

  IF _answers IS NULL OR jsonb_typeof(_answers) <> 'object' THEN RAISE EXCEPTION 'invalid_payload'; END IF;
  IF pg_column_size(_answers) > 16384 THEN RAISE EXCEPTION 'invalid_payload_size'; END IF;
  SELECT count(*) INTO submitted_count FROM jsonb_object_keys(_answers);
  SELECT count(*) INTO allowed_count
    FROM public.instrument_items WHERE version_id = cyc.instrument_version_id AND required;
  IF allowed_count <> 40 OR submitted_count <> allowed_count THEN RAISE EXCEPTION 'incomplete_answers'; END IF;
  IF EXISTS (
    SELECT 1 FROM public.instrument_items i
    WHERE i.version_id = cyc.instrument_version_id AND i.required AND NOT (_answers ? i.item_id)
  ) THEN RAISE EXCEPTION 'incomplete_answers'; END IF;

  FOR kv IN SELECT key, value FROM jsonb_each(_answers) LOOP
    IF jsonb_typeof(kv.value) <> 'number' THEN RAISE EXCEPTION 'invalid_scale_value: %', kv.key; END IF;
    SELECT EXISTS (
      SELECT 1 FROM public.instrument_items i
      JOIN public.instrument_scales s ON s.version_id = i.version_id AND s.scale_id = i.scale_id
      CROSS JOIN LATERAL jsonb_array_elements(s.points) point
      WHERE i.version_id = cyc.instrument_version_id AND i.item_id = kv.key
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
    _consented_at, _privacy_notice_version, 'real_worker'
  ) RETURNING id INTO new_response;

  INSERT INTO public.canonical_response_submissions (invitation_id, idempotency_key, response_id)
  VALUES (inv.id, _idempotency_key, new_response);
  UPDATE public.invitations SET uses = uses + 1 WHERE id = inv.id;
  RETURN new_response;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_real_pilot_response(text,jsonb,boolean,text,timestamptz,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_real_pilot_response(text,jsonb,boolean,text,timestamptz,text,uuid)
  TO anon, authenticated, service_role;

-- ── POSTCONDITION CHECKS ─────────────────────────────────────────────────────
DO $$
BEGIN
  IF to_regclass('public.pilot_activations') IS NULL THEN
    RAISE EXCEPTION 'pilot_activation_postcondition_failed: pilot_activations missing';
  END IF;
  IF has_table_privilege('anon', 'public.pilot_activations', 'SELECT') THEN
    RAISE EXCEPTION 'pilot_activation_postcondition_failed: anon can read pilot_activations';
  END IF;
  IF has_table_privilege('authenticated', 'public.pilot_activations', 'INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'pilot_activation_postcondition_failed: authenticated has direct DML on pilot_activations';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.submit_real_pilot_response(text,jsonb,boolean,text,timestamptz,text,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'pilot_activation_postcondition_failed: submit_real_pilot_response not callable by authenticated';
  END IF;
  -- Regression guard: submit_canonical_response must remain untouched and callable.
  IF to_regprocedure('public.submit_canonical_response(text,jsonb,boolean,text,timestamptz,text,uuid)') IS NULL THEN
    RAISE EXCEPTION 'pilot_activation_postcondition_failed: submit_canonical_response missing (regression)';
  END IF;
END $$;

COMMIT;
