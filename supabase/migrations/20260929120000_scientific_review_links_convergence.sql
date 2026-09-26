-- SCIENTIFIC_REVIEW_LINKS convergence patch (PR #30)
-- ============================================================================
-- Targeted fixes on top of 20260929110000_scientific_review_links.sql.
-- Does not reopen architecture, PR#28, COPSOQ content, GRO, or pilot. Only
-- CREATE OR REPLACEs the three affected functions in place (same signatures,
-- same grants, same audit events).
--
-- 1. CANONICAL REVIEW BINDING
--    create_scientific_review_invite now fails closed unless
--    _instrument_version_id = the canonical BR40/23 row AND that row's
--    current release_hash still equals the hardcoded canonical hash. This
--    is deliberately hardcoded to this single wave's static public review
--    packet (src/lib/instruments/copsoq2-br-review-packet.ts) — it is not a
--    multi-instrument framework. scientific_review_lookup mirrors the same
--    check so a stale/foreign packet can never render on the public route
--    even if an invite existed from before this patch.
--
-- 2. COMPLETE REVIEW CHECKLIST
--    submit_scientific_review now requires review_checks to contain
--    exactly the 6 canonical keys, each with a value in
--    {'adequate','needs_adjustment','not_adequate'}. No extra keys, no
--    missing keys, no other values. The final decision remains entirely
--    human — this validates completeness only, never infers a decision.
--
-- 3. ADMIN EVIDENCE VISIBILITY
--    list_scientific_review_state now also returns review_checks,
--    attestation_name and attestation_confirmed so the platform admin can
--    review full evidence before registering an approval, without a new
--    page (the existing confirm modal is extended).
-- ============================================================================

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.scientific_review_invites') IS NULL THEN
    RAISE EXCEPTION 'scientific_review_links_convergence_precondition_failed: scientific_review_invites missing';
  END IF;
  IF to_regclass('public.scientific_review_submissions') IS NULL THEN
    RAISE EXCEPTION 'scientific_review_links_convergence_precondition_failed: scientific_review_submissions missing';
  END IF;
END $$;

-- ── FIX 1: canonical-only invite creation ────────────────────────────────────
CREATE OR REPLACE FUNCTION public.create_scientific_review_invite(
  _instrument_version_id uuid,
  _reviewer_name_hint text DEFAULT NULL,
  _reviewer_affiliation_hint text DEFAULT NULL,
  _expires_in_days integer DEFAULT 14
) RETURNS TABLE (invite_id uuid, raw_token text, expires_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_release_hash text;
  v_raw_token text;
  v_token_hash text;
  v_invite_id uuid;
  v_expires_at timestamptz;
  -- Hardcoded to this wave's single static public review packet. Not a
  -- multi-instrument framework — see module comment above.
  c_canonical_version_id CONSTANT uuid := 'b2000000-0000-4000-8000-000000000002';
  c_canonical_release_hash CONSTANT text :=
    '6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97';
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;

  IF _expires_in_days IS NULL OR _expires_in_days < 1 OR _expires_in_days > 30 THEN
    RAISE EXCEPTION 'invalid_payload: expires_in_days must be 1..30';
  END IF;

  IF _instrument_version_id IS DISTINCT FROM c_canonical_version_id THEN
    RAISE EXCEPTION 'non_canonical_instrument_version: review links are limited to the canonical COPSOQ II-Br BR40/23 version while the public review packet is static';
  END IF;

  SELECT release_hash INTO v_release_hash
    FROM public.instrument_versions WHERE id = _instrument_version_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'instrument_version_not_found'; END IF;
  IF v_release_hash IS NULL OR btrim(v_release_hash) = '' THEN
    RAISE EXCEPTION 'release_hash_missing';
  END IF;
  IF v_release_hash IS DISTINCT FROM c_canonical_release_hash THEN
    RAISE EXCEPTION 'stale_release_hash: the instrument release_hash no longer matches the static public review packet';
  END IF;

  -- >= 256 bits of entropy (32 bytes), server-generated, hex-encoded.
  v_raw_token := encode(extensions.gen_random_bytes(32), 'hex');
  v_token_hash := encode(extensions.digest(v_raw_token, 'sha256'), 'hex');
  v_expires_at := now() + (_expires_in_days || ' days')::interval;

  INSERT INTO public.scientific_review_invites (
    instrument_version_id, release_hash, token_hash,
    reviewer_name_hint, reviewer_affiliation_hint, expires_at, created_by
  ) VALUES (
    _instrument_version_id, v_release_hash, v_token_hash,
    _reviewer_name_hint, _reviewer_affiliation_hint, v_expires_at, auth.uid()
  ) RETURNING id INTO v_invite_id;

  PERFORM public.append_audit_event('scientific_review.invite_created',
    'scientific_review_invites', v_invite_id::text,
    jsonb_build_object('instrument_version_id', _instrument_version_id, 'expires_at', v_expires_at));

  -- Raw token is returned exactly once, here, and never again.
  RETURN QUERY SELECT v_invite_id, v_raw_token, v_expires_at;
END;
$$;

REVOKE ALL ON FUNCTION public.create_scientific_review_invite(uuid,text,text,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_scientific_review_invite(uuid,text,text,integer)
  TO authenticated, service_role;

-- ── FIX 1 (public defense): lookup also fails closed on non-canonical rows ──
-- Belt-and-suspenders: even if an invite existed prior to this patch for a
-- non-canonical version/hash, the public route must never render it against
-- the static packet.
CREATE OR REPLACE FUNCTION public.scientific_review_lookup(_token text)
RETURNS TABLE (
  invite_id uuid,
  instrument_version_id uuid,
  version text,
  locale text,
  release_hash text,
  expires_at timestamptz
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  inv record;
  ver record;
  c_canonical_version_id CONSTANT uuid := 'b2000000-0000-4000-8000-000000000002';
  c_canonical_release_hash CONSTANT text :=
    '6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97';
BEGIN
  IF _token IS NULL OR btrim(_token) = '' THEN
    RAISE EXCEPTION 'invalid_token';
  END IF;

  SELECT * INTO inv FROM public.scientific_review_invites
   WHERE token_hash = encode(extensions.digest(_token, 'sha256'), 'hex');
  IF NOT FOUND THEN RAISE EXCEPTION 'invalid_token'; END IF;
  IF inv.revoked_at IS NOT NULL THEN RAISE EXCEPTION 'invalid_token'; END IF;
  IF inv.submitted_at IS NOT NULL THEN RAISE EXCEPTION 'invalid_token'; END IF;
  IF inv.expires_at < now() THEN RAISE EXCEPTION 'invalid_token'; END IF;

  IF inv.instrument_version_id IS DISTINCT FROM c_canonical_version_id THEN
    RAISE EXCEPTION 'non_canonical_instrument_version';
  END IF;
  IF inv.release_hash IS DISTINCT FROM c_canonical_release_hash THEN
    RAISE EXCEPTION 'stale_release_hash';
  END IF;

  SELECT iv.id, iv.version, iv.locale, iv.release_hash INTO ver
    FROM public.instrument_versions iv WHERE iv.id = inv.instrument_version_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'invalid_token'; END IF;
  -- Fail closed if the instrument's current release_hash has moved on from
  -- the snapshot this invite was bound to, or from the canonical packet.
  IF ver.release_hash IS DISTINCT FROM inv.release_hash
     OR ver.release_hash IS DISTINCT FROM c_canonical_release_hash THEN
    RAISE EXCEPTION 'stale_release_hash';
  END IF;

  RETURN QUERY SELECT inv.id, ver.id, ver.version, ver.locale, ver.release_hash, inv.expires_at;
END;
$$;

REVOKE ALL ON FUNCTION public.scientific_review_lookup(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.scientific_review_lookup(text) TO anon, authenticated, service_role;

-- ── FIX 2: complete, canonical review checklist required ────────────────────
CREATE OR REPLACE FUNCTION public.submit_scientific_review(
  _token text,
  _reviewer_external_name text,
  _reviewer_external_affiliation text,
  _reviewer_qualification_category public.scientific_reviewer_qualification,
  _qualification_evidence_reference text,
  _decision public.scientific_review_submission_decision,
  _review_checks jsonb,
  _justification text,
  _attestation_name text,
  _attestation_confirmed boolean
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  inv record;
  ver record;
  v_submission_id uuid;
  -- The 6 canonical checklist criteria this wave requires — exact set, no
  -- more, no less. Values must be exactly one of the 3 allowed strings.
  c_required_checks CONSTANT text[] := ARRAY[
    'structure_40_23', 'items_match_version', 'item_dimension_mapping',
    'scale_coding', 'interpretation_limits', 'no_automatic_gro_conversion'
  ];
  c_allowed_values CONSTANT text[] := ARRAY['adequate', 'needs_adjustment', 'not_adequate'];
  v_key text;
  v_value text;
BEGIN
  IF _token IS NULL OR btrim(_token) = '' THEN RAISE EXCEPTION 'invalid_token'; END IF;
  -- Serialize concurrent submission attempts against the same token.
  PERFORM pg_advisory_xact_lock(hashtext('scientific_review_submit:' || _token));

  SELECT * INTO inv FROM public.scientific_review_invites
   WHERE token_hash = encode(extensions.digest(_token, 'sha256'), 'hex')
   FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'invalid_token'; END IF;
  IF inv.revoked_at IS NOT NULL THEN RAISE EXCEPTION 'invalid_token'; END IF;
  IF inv.submitted_at IS NOT NULL THEN RAISE EXCEPTION 'already_submitted'; END IF;
  IF inv.expires_at < now() THEN RAISE EXCEPTION 'invalid_token'; END IF;

  SELECT iv.id, iv.release_hash INTO ver
    FROM public.instrument_versions iv WHERE iv.id = inv.instrument_version_id;
  IF NOT FOUND OR ver.release_hash IS DISTINCT FROM inv.release_hash THEN
    RAISE EXCEPTION 'invalid_token';
  END IF;

  IF btrim(coalesce(_reviewer_external_name, '')) = '' THEN
    RAISE EXCEPTION 'invalid_payload: reviewer_external_name required';
  END IF;
  IF btrim(coalesce(_reviewer_external_affiliation, '')) = '' THEN
    RAISE EXCEPTION 'invalid_payload: reviewer_external_affiliation required';
  END IF;
  IF btrim(coalesce(_qualification_evidence_reference, '')) = '' THEN
    RAISE EXCEPTION 'invalid_payload: qualification_evidence_reference required';
  END IF;
  IF btrim(coalesce(_attestation_name, '')) = '' THEN
    RAISE EXCEPTION 'invalid_payload: attestation_name required';
  END IF;
  IF _attestation_confirmed IS NOT TRUE THEN
    RAISE EXCEPTION 'invalid_payload: attestation_confirmed must be true';
  END IF;
  IF _decision IN ('request_changes', 'rejected') AND btrim(coalesce(_justification, '')) = '' THEN
    RAISE EXCEPTION 'invalid_payload: justification required for this decision';
  END IF;

  -- Complete checklist: exactly the 6 canonical keys, each with an allowed
  -- value. The decision itself stays human — this validates completeness
  -- only, it never infers approved/request_changes/rejected.
  IF _review_checks IS NULL OR jsonb_typeof(_review_checks) <> 'object' THEN
    RAISE EXCEPTION 'invalid_payload: review_checks must be a JSON object';
  END IF;
  IF (SELECT count(*) FROM jsonb_object_keys(_review_checks)) <> array_length(c_required_checks, 1) THEN
    RAISE EXCEPTION 'invalid_payload: review_checks must contain exactly the 6 canonical criteria';
  END IF;
  FOREACH v_key IN ARRAY c_required_checks LOOP
    IF NOT (_review_checks ? v_key) THEN
      RAISE EXCEPTION 'invalid_payload: review_checks missing required criterion %', v_key;
    END IF;
    IF jsonb_typeof(_review_checks -> v_key) <> 'string' THEN
      RAISE EXCEPTION 'invalid_payload: review_checks.% must be a string', v_key;
    END IF;
    v_value := _review_checks ->> v_key;
    IF NOT (v_value = ANY (c_allowed_values)) THEN
      RAISE EXCEPTION 'invalid_payload: review_checks.% must be one of adequate/needs_adjustment/not_adequate', v_key;
    END IF;
  END LOOP;

  INSERT INTO public.scientific_review_submissions (
    invite_id, instrument_version_id, release_hash,
    reviewer_external_name, reviewer_external_affiliation,
    reviewer_qualification_category, qualification_evidence_reference,
    decision, review_checks, justification,
    attestation_name, attestation_confirmed
  ) VALUES (
    inv.id, inv.instrument_version_id, inv.release_hash,
    btrim(_reviewer_external_name), btrim(_reviewer_external_affiliation),
    _reviewer_qualification_category, btrim(_qualification_evidence_reference),
    _decision, _review_checks, _justification,
    btrim(_attestation_name), _attestation_confirmed
  ) RETURNING id INTO v_submission_id;

  UPDATE public.scientific_review_invites SET submitted_at = now() WHERE id = inv.id;

  -- No append_audit_event here: the caller is anonymous (auth.uid() IS
  -- NULL), and append_audit_event requires an authenticated actor bound to
  -- an organization. The admin-side registration step (which does have
  -- auth.uid()) records 'scientific_review.submitted' instead, at the point
  -- the platform admin first observes it via list_scientific_review_state.

  RETURN v_submission_id;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_scientific_review(
  text, text, text, public.scientific_reviewer_qualification, text,
  public.scientific_review_submission_decision, jsonb, text, text, boolean
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_scientific_review(
  text, text, text, public.scientific_reviewer_qualification, text,
  public.scientific_review_submission_decision, jsonb, text, text, boolean
) TO anon, authenticated, service_role;

-- ── FIX 3: admin evidence visibility ─────────────────────────────────────────
-- The return row shape is widening (2 new trailing OUT columns inserted
-- before the existing tail), which Postgres does not allow via
-- CREATE OR REPLACE on a function with OUT parameters — the old signature
-- must be dropped first.
DROP FUNCTION IF EXISTS public.list_scientific_review_state(uuid);

CREATE FUNCTION public.list_scientific_review_state(_instrument_version_id uuid DEFAULT NULL)
RETURNS TABLE (
  invite_id uuid,
  instrument_version_id uuid,
  reviewer_name_hint text,
  reviewer_affiliation_hint text,
  expires_at timestamptz,
  created_at timestamptz,
  submitted_at timestamptz,
  revoked_at timestamptz,
  invite_release_hash text,
  current_release_hash text,
  submission_id uuid,
  reviewer_external_name text,
  reviewer_external_affiliation text,
  reviewer_qualification_category public.scientific_reviewer_qualification,
  qualification_evidence_reference text,
  decision public.scientific_review_submission_decision,
  review_checks jsonb,
  justification text,
  attestation_name text,
  attestation_confirmed boolean,
  submission_submitted_at timestamptz,
  registered_approval_id uuid,
  registered_by uuid,
  registered_at timestamptz
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;

  RETURN QUERY
    SELECT
      inv.id, inv.instrument_version_id, inv.reviewer_name_hint, inv.reviewer_affiliation_hint,
      inv.expires_at, inv.created_at, inv.submitted_at, inv.revoked_at,
      inv.release_hash, ver.release_hash,
      sub.id, sub.reviewer_external_name, sub.reviewer_external_affiliation,
      sub.reviewer_qualification_category, sub.qualification_evidence_reference,
      sub.decision, sub.review_checks, sub.justification,
      sub.attestation_name, sub.attestation_confirmed, sub.submitted_at,
      sub.registered_approval_id, sub.registered_by, sub.registered_at
    FROM public.scientific_review_invites inv
    LEFT JOIN public.instrument_versions ver ON ver.id = inv.instrument_version_id
    LEFT JOIN public.scientific_review_submissions sub ON sub.invite_id = inv.id
    WHERE _instrument_version_id IS NULL OR inv.instrument_version_id = _instrument_version_id
    ORDER BY inv.created_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.list_scientific_review_state(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_scientific_review_state(uuid) TO authenticated, service_role;

-- ── POSTCONDITION CHECKS ─────────────────────────────────────────────────────
DO $$
BEGIN
  IF has_function_privilege('anon', 'public.create_scientific_review_invite(uuid,text,text,integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'scientific_review_links_convergence_postcondition_failed: anon can create invites';
  END IF;
  IF NOT has_function_privilege('anon', 'public.scientific_review_lookup(text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'scientific_review_links_convergence_postcondition_failed: anon cannot call lookup';
  END IF;
  IF has_function_privilege('anon', 'public.list_scientific_review_state(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'scientific_review_links_convergence_postcondition_failed: anon can list admin state';
  END IF;
  -- Canonical BR40/23 must remain untouched by this migration (metadata-only
  -- function replacements; no DML against instrument_versions here).
  IF (SELECT release_hash FROM public.instrument_versions
       WHERE id = 'b2000000-0000-4000-8000-000000000002')
     IS DISTINCT FROM '6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97' THEN
    RAISE EXCEPTION 'scientific_review_links_convergence_postcondition_failed: canonical release_hash unexpectedly changed';
  END IF;
END $$;

COMMIT;
