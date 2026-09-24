-- SCIENTIFIC_GOVERNANCE_DB_ENFORCEMENT — fail-closed instrument promotion gate
-- ============================================================================
-- Makes production/real-worker promotion of an instrument_versions row
-- technically incapable of bypassing scientific approval, methodological
-- rationale, and licensing evidence. This migration does NOT approve any
-- instrument, does NOT enter evidence, and does NOT touch instrument_approvals
-- or instrument_versions.license (both preserved untouched per architecture
-- reconciliation — see SCIENTIFIC_GOVERNANCE_REALITY_MAP_V1).
--
-- Architecture (reconciled against actual schema, not assumed):
--   - The only production-reachable authority that can change
--     instrument_versions.status/usage_scope is the existing
--     promote_instrument_governance RPC (added in
--     20260925100000_pilot_prep_governance_registry.sql). This migration
--     guards that RPC in place; it does not replace it.
--   - governance_documents (added in the same prior migration) is reused as
--     the methodological-rationale evidence store via a new nullable FK on
--     instrument_versions. No new generic document system is created.
--   - scientific_approvals and license_decisions are new, version-scoped
--     evidence tables. Mutated only through new governed RPCs, never by
--     direct authenticated DML.
-- ============================================================================

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.instrument_versions') IS NULL THEN
    RAISE EXCEPTION 'scientific_governance_precondition_failed: instrument_versions missing';
  END IF;
  IF to_regclass('public.governance_documents') IS NULL THEN
    RAISE EXCEPTION 'scientific_governance_precondition_failed: governance_documents missing';
  END IF;
  IF to_regprocedure('public.promote_instrument_governance(uuid,text,text,boolean)') IS NULL THEN
    RAISE EXCEPTION 'scientific_governance_precondition_failed: promote_instrument_governance missing';
  END IF;
  IF to_regprocedure('public.is_platform_admin(uuid)') IS NULL THEN
    RAISE EXCEPTION 'scientific_governance_precondition_failed: is_platform_admin missing';
  END IF;
  IF to_regprocedure('public.append_audit_event(text,text,text,jsonb)') IS NULL THEN
    RAISE EXCEPTION 'scientific_governance_precondition_failed: append_audit_event missing';
  END IF;
END $$;

-- ── methodological rationale reference (reuses governance_documents) ────────
ALTER TABLE public.instrument_versions
  ADD COLUMN IF NOT EXISTS methodological_rationale_document_id uuid
    REFERENCES public.governance_documents(id) ON DELETE RESTRICT;

-- ── SCHEMA: scientific_approvals ──────────────────────────────────────────────
DO $$ BEGIN
  CREATE TYPE public.scientific_reviewer_qualification AS ENUM (
    'occupational_health_researcher',
    'psychometrics_specialist',
    'licensed_psychologist',
    'other_scientific_qualification'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.scientific_approval_decision AS ENUM ('approved', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE public.scientific_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  instrument_version_id uuid NOT NULL REFERENCES public.instrument_versions(id) ON DELETE CASCADE,
  release_hash text NOT NULL,
  reviewer_user_id uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  reviewer_external_name text,
  reviewer_external_affiliation text,
  reviewer_qualification_category public.scientific_reviewer_qualification NOT NULL,
  qualification_evidence_reference text NOT NULL CHECK (btrim(qualification_evidence_reference) <> ''),
  decision public.scientific_approval_decision NOT NULL,
  decided_at timestamptz NOT NULL,
  evidence_reference text,
  notes text,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  revoked_by uuid,
  -- Exactly one reviewer identity path: internal XOR (external name AND affiliation).
  CONSTRAINT scientific_approvals_identity_xor CHECK (
    (reviewer_user_id IS NOT NULL
      AND reviewer_external_name IS NULL AND reviewer_external_affiliation IS NULL)
    OR
    (reviewer_user_id IS NULL
      AND reviewer_external_name IS NOT NULL AND btrim(reviewer_external_name) <> ''
      AND reviewer_external_affiliation IS NOT NULL AND btrim(reviewer_external_affiliation) <> '')
  ),
  CONSTRAINT scientific_approvals_revocation_consistency CHECK (
    (revoked_at IS NULL AND revoked_by IS NULL) OR (revoked_at IS NOT NULL AND revoked_by IS NOT NULL)
  )
);

-- Reviewer distinctness, DB-enforced (not application-only):
-- one active (non-revoked) row per internal reviewer per version+release_hash.
CREATE UNIQUE INDEX scientific_approvals_unique_internal_reviewer
  ON public.scientific_approvals (instrument_version_id, release_hash, reviewer_user_id)
  WHERE revoked_at IS NULL AND reviewer_user_id IS NOT NULL;

-- One active external reviewer (normalized identity) per version+release_hash.
CREATE UNIQUE INDEX scientific_approvals_unique_external_reviewer
  ON public.scientific_approvals (
    instrument_version_id, release_hash,
    lower(btrim(reviewer_external_name)), lower(btrim(reviewer_external_affiliation))
  )
  WHERE revoked_at IS NULL AND reviewer_external_name IS NOT NULL;

CREATE INDEX scientific_approvals_version_idx ON public.scientific_approvals (instrument_version_id);

ALTER TABLE public.scientific_approvals ENABLE ROW LEVEL SECURITY;
CREATE POLICY scientific_approvals_read ON public.scientific_approvals
  FOR SELECT TO authenticated USING (true);
REVOKE ALL ON TABLE public.scientific_approvals FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.scientific_approvals TO authenticated;

-- ── SCHEMA: license_decisions ────────────────────────────────────────────────
DO $$ BEGIN
  CREATE TYPE public.license_decision_status AS ENUM (
    'PENDING', 'PERMITTED', 'RESTRICTED', 'NOT_PERMITTED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE public.license_decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  instrument_version_id uuid NOT NULL REFERENCES public.instrument_versions(id) ON DELETE CASCADE,
  status public.license_decision_status NOT NULL,
  evidence_reference text,
  notes text,
  decision_by uuid NOT NULL,
  decision_at timestamptz NOT NULL DEFAULT now(),
  superseded_at timestamptz
);

-- Exactly one current (superseded_at IS NULL) decision per instrument_version.
CREATE UNIQUE INDEX license_decisions_one_current_per_version
  ON public.license_decisions (instrument_version_id)
  WHERE superseded_at IS NULL;

CREATE INDEX license_decisions_version_idx ON public.license_decisions (instrument_version_id);

ALTER TABLE public.license_decisions ENABLE ROW LEVEL SECURITY;
CREATE POLICY license_decisions_read ON public.license_decisions
  FOR SELECT TO authenticated USING (true);
REVOKE ALL ON TABLE public.license_decisions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.license_decisions TO authenticated;

-- ── ELIGIBILITY: read-only, server-side, fail-closed ─────────────────────────
CREATE OR REPLACE FUNCTION public.is_instrument_promotion_eligible(_instrument_version_id uuid)
RETURNS TABLE (eligible boolean, blockers text[])
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  ver record;
  cur_license record;
  approval_count integer;
  v_blockers text[] := ARRAY[]::text[];
BEGIN
  SELECT id, release_hash, methodological_rationale_document_id
    INTO ver
    FROM public.instrument_versions
   WHERE id = _instrument_version_id;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, ARRAY['INSTRUMENT_VERSION_NOT_FOUND']::text[];
    RETURN;
  END IF;

  -- Fail closed on a NULL authoritative release hash: no heuristics.
  IF ver.release_hash IS NULL THEN
    RETURN QUERY SELECT false, ARRAY['RELEASE_HASH_MISMATCH']::text[];
    RETURN;
  END IF;

  -- Distinct, active (non-revoked), approved, current-release reviewers.
  SELECT count(*)::integer INTO approval_count
    FROM public.scientific_approvals sa
   WHERE sa.instrument_version_id = _instrument_version_id
     AND sa.revoked_at IS NULL
     AND sa.decision = 'approved'
     AND sa.release_hash = ver.release_hash;

  IF approval_count < 2 THEN
    v_blockers := v_blockers || 'INSUFFICIENT_SCIENTIFIC_APPROVALS'::text;
  END IF;

  -- Stale approvals exist (approved but bound to a superseded release_hash).
  IF EXISTS (
    SELECT 1 FROM public.scientific_approvals sa
     WHERE sa.instrument_version_id = _instrument_version_id
       AND sa.revoked_at IS NULL
       AND sa.decision = 'approved'
       AND sa.release_hash <> ver.release_hash
  ) THEN
    v_blockers := v_blockers || 'STALE_SCIENTIFIC_APPROVALS'::text;
  END IF;

  -- Methodological rationale: reference must exist and point to a published document.
  IF ver.methodological_rationale_document_id IS NULL THEN
    v_blockers := v_blockers || 'METHODOLOGICAL_RATIONALE_REQUIRED'::text;
  ELSIF NOT EXISTS (
    SELECT 1 FROM public.governance_documents gd
     WHERE gd.id = ver.methodological_rationale_document_id
       AND gd.status = 'published'
  ) THEN
    v_blockers := v_blockers || 'METHODOLOGICAL_RATIONALE_REQUIRED'::text;
  END IF;

  -- Licensing: current decision must be PERMITTED.
  SELECT status INTO cur_license
    FROM public.license_decisions
   WHERE instrument_version_id = _instrument_version_id AND superseded_at IS NULL;

  IF NOT FOUND OR cur_license.status = 'PENDING' THEN
    v_blockers := v_blockers || 'LICENSE_DECISION_REQUIRED'::text;
  ELSIF cur_license.status IN ('RESTRICTED', 'NOT_PERMITTED') THEN
    v_blockers := v_blockers || 'LICENSE_NOT_PERMITTED'::text;
  END IF;

  RETURN QUERY SELECT (array_length(v_blockers, 1) IS NULL), v_blockers;
END;
$$;

REVOKE ALL ON FUNCTION public.is_instrument_promotion_eligible(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_instrument_promotion_eligible(uuid) TO authenticated, service_role;

-- ── GOVERNED WRITE RPCs (platform-admin only, audited, atomic) ───────────────
CREATE OR REPLACE FUNCTION public.record_scientific_approval(
  _instrument_version_id uuid,
  _release_hash text,
  _reviewer_user_id uuid,
  _reviewer_external_name text,
  _reviewer_external_affiliation text,
  _reviewer_qualification_category public.scientific_reviewer_qualification,
  _qualification_evidence_reference text,
  _decision public.scientific_approval_decision,
  _decided_at timestamptz,
  _evidence_reference text,
  _notes text
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE new_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.instrument_versions WHERE id = _instrument_version_id) THEN
    RAISE EXCEPTION 'instrument_version_not_found';
  END IF;
  IF _release_hash IS NULL OR btrim(_release_hash) = '' THEN
    RAISE EXCEPTION 'release_hash_required';
  END IF;
  IF _qualification_evidence_reference IS NULL OR btrim(_qualification_evidence_reference) = '' THEN
    RAISE EXCEPTION 'qualification_evidence_reference_required';
  END IF;
  IF _decided_at IS NULL THEN RAISE EXCEPTION 'decided_at_required'; END IF;

  INSERT INTO public.scientific_approvals (
    instrument_version_id, release_hash, reviewer_user_id,
    reviewer_external_name, reviewer_external_affiliation,
    reviewer_qualification_category, qualification_evidence_reference,
    decision, decided_at, evidence_reference, notes, created_by
  ) VALUES (
    _instrument_version_id, _release_hash, _reviewer_user_id,
    _reviewer_external_name, _reviewer_external_affiliation,
    _reviewer_qualification_category, _qualification_evidence_reference,
    _decision, _decided_at, _evidence_reference, _notes, auth.uid()
  ) RETURNING id INTO new_id;

  PERFORM public.append_audit_event('scientific_approval.recorded', 'scientific_approvals', new_id::text,
    jsonb_build_object('instrument_version_id', _instrument_version_id, 'release_hash', _release_hash,
      'decision', _decision));

  RETURN new_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_scientific_approval(_approval_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE approval record;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;

  SELECT * INTO approval FROM public.scientific_approvals WHERE id = _approval_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'scientific_approval_not_found'; END IF;
  IF approval.revoked_at IS NOT NULL THEN RAISE EXCEPTION 'already_revoked'; END IF;

  UPDATE public.scientific_approvals
     SET revoked_at = now(), revoked_by = auth.uid()
   WHERE id = _approval_id;

  PERFORM public.append_audit_event('scientific_approval.revoked', 'scientific_approvals', _approval_id::text,
    jsonb_build_object('instrument_version_id', approval.instrument_version_id,
      'release_hash', approval.release_hash));
END;
$$;

CREATE OR REPLACE FUNCTION public.record_license_decision(
  _instrument_version_id uuid,
  _status public.license_decision_status,
  _evidence_reference text,
  _notes text
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE new_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.instrument_versions WHERE id = _instrument_version_id) THEN
    RAISE EXCEPTION 'instrument_version_not_found';
  END IF;

  UPDATE public.license_decisions
     SET superseded_at = now()
   WHERE instrument_version_id = _instrument_version_id
     AND superseded_at IS NULL;

  INSERT INTO public.license_decisions (
    instrument_version_id, status, evidence_reference, notes, decision_by
  ) VALUES (
    _instrument_version_id, _status, _evidence_reference, _notes, auth.uid()
  ) RETURNING id INTO new_id;

  PERFORM public.append_audit_event('license_decision.recorded', 'license_decisions', new_id::text,
    jsonb_build_object('instrument_version_id', _instrument_version_id, 'status', _status));

  RETURN new_id;
END;
$$;

REVOKE ALL ON FUNCTION public.record_scientific_approval(
  uuid, text, uuid, text, text, public.scientific_reviewer_qualification, text,
  public.scientific_approval_decision, timestamptz, text, text
) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.revoke_scientific_approval(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.record_license_decision(uuid, public.license_decision_status, text, text)
  FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.record_scientific_approval(
  uuid, text, uuid, text, text, public.scientific_reviewer_qualification, text,
  public.scientific_approval_decision, timestamptz, text, text
) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.revoke_scientific_approval(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.record_license_decision(uuid, public.license_decision_status, text, text)
  TO authenticated, service_role;

-- ── GUARD: promote_instrument_governance now fails closed on evidence ───────
-- Same signature, same authorization model, same audit event name. Only
-- addition: a mandatory eligibility check before any UPDATE that would grant
-- production status or real-worker usage scope.
CREATE OR REPLACE FUNCTION public.promote_instrument_governance(
  _instrument_version_id uuid,
  _target_status text,
  _target_usage_scope text,
  _confirm boolean
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  ver record;
  elig record;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _confirm IS NOT TRUE THEN RAISE EXCEPTION 'confirmation_required'; END IF;
  IF _target_status NOT IN ('in_review', 'production_approved') THEN
    RAISE EXCEPTION 'invalid_target_status';
  END IF;
  IF _target_usage_scope NOT IN ('synthetic_only', 'real_worker_blocked', 'real_worker_approved') THEN
    RAISE EXCEPTION 'invalid_target_usage_scope';
  END IF;

  SELECT id, status::text AS status, usage_scope INTO ver
    FROM public.instrument_versions WHERE id = _instrument_version_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'instrument_version_not_found'; END IF;

  IF NOT public.is_platform_admin(auth.uid()) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  -- Fail-closed scientific/methodological/licensing gate. Platform-admin
  -- authorization alone is no longer sufficient for a production or
  -- real-worker transition. No override, no force flag, no bypass exists.
  IF _target_status = 'production_approved' OR _target_usage_scope = 'real_worker_approved' THEN
    SELECT eligible, blockers INTO elig
      FROM public.is_instrument_promotion_eligible(_instrument_version_id);
    IF NOT elig.eligible THEN
      RAISE EXCEPTION 'instrument_promotion_ineligible: %', array_to_string(elig.blockers, ',');
    END IF;
  END IF;

  UPDATE public.instrument_versions
     SET status = _target_status::instrument_status,
         usage_scope = _target_usage_scope,
         approved_at = CASE WHEN _target_status = 'production_approved' THEN now() ELSE approved_at END
   WHERE id = _instrument_version_id;

  PERFORM public.append_audit_event('instrument_governance.promoted', 'instrument_versions',
    _instrument_version_id::text,
    jsonb_build_object('from_status', ver.status, 'to_status', _target_status,
      'from_usage_scope', ver.usage_scope, 'to_usage_scope', _target_usage_scope));
END;
$$;

REVOKE ALL ON FUNCTION public.promote_instrument_governance(uuid,text,text,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.promote_instrument_governance(uuid,text,text,boolean)
  TO authenticated, service_role;

-- ── POSTCONDITION CHECKS ─────────────────────────────────────────────────────
DO $$
BEGIN
  IF to_regclass('public.scientific_approvals') IS NULL THEN
    RAISE EXCEPTION 'scientific_governance_postcondition_failed: scientific_approvals missing';
  END IF;
  IF to_regclass('public.license_decisions') IS NULL THEN
    RAISE EXCEPTION 'scientific_governance_postcondition_failed: license_decisions missing';
  END IF;
  IF has_table_privilege('anon', 'public.scientific_approvals', 'SELECT,INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'scientific_governance_postcondition_failed: anon has DML on scientific_approvals';
  END IF;
  IF has_table_privilege('anon', 'public.license_decisions', 'SELECT,INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'scientific_governance_postcondition_failed: anon has DML on license_decisions';
  END IF;
  IF has_table_privilege('authenticated', 'public.scientific_approvals', 'INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'scientific_governance_postcondition_failed: authenticated has direct write on scientific_approvals';
  END IF;
  IF has_table_privilege('authenticated', 'public.license_decisions', 'INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'scientific_governance_postcondition_failed: authenticated has direct write on license_decisions';
  END IF;
  IF has_function_privilege('public', 'public.is_instrument_promotion_eligible(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'scientific_governance_postcondition_failed: PUBLIC gained EXECUTE on eligibility fn';
  END IF;
  -- Canonical BR40/23 must remain ineligible after this migration: zero
  -- evidence has been entered for it (by design — this wave enforces the
  -- gate, it does not clear it).
  IF (SELECT eligible FROM public.is_instrument_promotion_eligible('b2000000-0000-4000-8000-000000000002')) THEN
    RAISE EXCEPTION 'scientific_governance_postcondition_failed: canonical BR40/23 unexpectedly eligible';
  END IF;
END $$;

COMMIT;
