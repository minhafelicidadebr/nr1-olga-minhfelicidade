-- SCIENTIFIC_REVIEW_LINKS — secure external review link (SRL-1)
-- ============================================================================
-- Lets a platform admin generate a token-bearing link for an independent
-- external scientific reviewer to review the COPSOQ II-Br SHORT instrument
-- (rationale, references, wording/version) and submit a decision, WITHOUT a
-- SaaS account and WITHOUT any dashboard/tenant/worker-data access. The
-- token is the only credential; it is never persisted in cleartext.
--
-- This migration does NOT duplicate scientific governance. It adds an
-- intake layer (invite + submission) in front of the existing, unmodified
-- public.record_scientific_approval(...) RPC (added in
-- 20260928100000_scientific_governance_db_enforcement.sql). Only an
-- explicit platform-admin action ("register") bridges an approved
-- submission into public.scientific_approvals. No auto-promotion, no pilot
-- activation, no change to COPSOQ wording/scoring/GRO/k-anon.
--
-- Architecture:
--   - scientific_review_invites: admin-created, token-scoped, bound to a
--     specific instrument_version_id + release_hash snapshot.
--   - scientific_review_submissions: one-to-one with an invite (single
--     submission), holds the reviewer's decision, checklist and
--     attestation. Its own 3-way decision enum (approved/rejected/
--     request_changes) is intentionally NOT the same type as
--     public.scientific_approval_decision (2-way) — request_changes has no
--     analogue there and must never reach record_scientific_approval.
--   - Both tables: RLS enabled, zero direct grants to anon/authenticated.
--     All access is through SECURITY DEFINER RPCs (governed-RPC-only, same
--     idiom as scientific_approvals/license_decisions).
-- ============================================================================

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.instrument_versions') IS NULL THEN
    RAISE EXCEPTION 'scientific_review_links_precondition_failed: instrument_versions missing';
  END IF;
  IF to_regprocedure('public.is_platform_admin(uuid)') IS NULL THEN
    RAISE EXCEPTION 'scientific_review_links_precondition_failed: is_platform_admin missing';
  END IF;
  IF to_regprocedure('public.append_audit_event(text,text,text,jsonb)') IS NULL THEN
    RAISE EXCEPTION 'scientific_review_links_precondition_failed: append_audit_event missing';
  END IF;
  IF to_regprocedure(
    'public.record_scientific_approval(uuid,text,uuid,text,text,public.scientific_reviewer_qualification,text,public.scientific_approval_decision,timestamptz,text,text)'
  ) IS NULL THEN
    RAISE EXCEPTION 'scientific_review_links_precondition_failed: record_scientific_approval missing';
  END IF;
  IF to_regtype('public.scientific_reviewer_qualification') IS NULL THEN
    RAISE EXCEPTION 'scientific_review_links_precondition_failed: scientific_reviewer_qualification type missing';
  END IF;
END $$;

-- ── SCHEMA: scientific_review_invites ────────────────────────────────────────
CREATE TABLE public.scientific_review_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  instrument_version_id uuid NOT NULL REFERENCES public.instrument_versions(id) ON DELETE CASCADE,
  release_hash text NOT NULL CHECK (btrim(release_hash) <> ''),
  token_hash text UNIQUE NOT NULL,
  reviewer_name_hint text,
  reviewer_affiliation_hint text,
  expires_at timestamptz NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  submitted_at timestamptz,
  revoked_at timestamptz,
  CONSTRAINT scientific_review_invites_not_both_closed CHECK (
    submitted_at IS NULL OR revoked_at IS NULL
  )
);
COMMENT ON COLUMN public.scientific_review_invites.token_hash IS
  'SHA-256 hex digest of the raw bearer token. The raw token is never stored; '
  'it is returned exactly once by create_scientific_review_invite.';

CREATE INDEX scientific_review_invites_version_idx
  ON public.scientific_review_invites (instrument_version_id);

ALTER TABLE public.scientific_review_invites ENABLE ROW LEVEL SECURITY;
-- No policies: PUBLIC/anon/authenticated get zero direct privileges below.
-- Every read/write happens through SECURITY DEFINER RPCs.
REVOKE ALL ON TABLE public.scientific_review_invites FROM PUBLIC, anon, authenticated;

-- ── SCHEMA: scientific_review_submissions ────────────────────────────────────
DO $$ BEGIN
  CREATE TYPE public.scientific_review_submission_decision AS ENUM (
    'approved', 'request_changes', 'rejected'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE public.scientific_review_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invite_id uuid UNIQUE NOT NULL REFERENCES public.scientific_review_invites(id) ON DELETE CASCADE,
  instrument_version_id uuid NOT NULL REFERENCES public.instrument_versions(id) ON DELETE CASCADE,
  release_hash text NOT NULL CHECK (btrim(release_hash) <> ''),
  reviewer_external_name text NOT NULL CHECK (btrim(reviewer_external_name) <> ''),
  reviewer_external_affiliation text NOT NULL CHECK (btrim(reviewer_external_affiliation) <> ''),
  reviewer_qualification_category public.scientific_reviewer_qualification NOT NULL,
  qualification_evidence_reference text NOT NULL CHECK (btrim(qualification_evidence_reference) <> ''),
  decision public.scientific_review_submission_decision NOT NULL,
  review_checks jsonb NOT NULL DEFAULT '{}'::jsonb,
  justification text,
  attestation_name text NOT NULL CHECK (btrim(attestation_name) <> ''),
  attestation_confirmed boolean NOT NULL,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  registered_approval_id uuid REFERENCES public.scientific_approvals(id) ON DELETE RESTRICT,
  registered_by uuid,
  registered_at timestamptz,
  CONSTRAINT scientific_review_submissions_attestation_required CHECK (attestation_confirmed IS TRUE),
  CONSTRAINT scientific_review_submissions_justification_required CHECK (
    decision = 'approved' OR (justification IS NOT NULL AND btrim(justification) <> '')
  ),
  CONSTRAINT scientific_review_submissions_registration_consistency CHECK (
    (registered_approval_id IS NULL AND registered_by IS NULL AND registered_at IS NULL)
    OR (registered_approval_id IS NOT NULL AND registered_by IS NOT NULL AND registered_at IS NOT NULL)
  ),
  -- Only an approved decision can ever be bridged into canonical governance.
  CONSTRAINT scientific_review_submissions_only_approved_registered CHECK (
    registered_approval_id IS NULL OR decision = 'approved'
  )
);

CREATE INDEX scientific_review_submissions_version_idx
  ON public.scientific_review_submissions (instrument_version_id);

ALTER TABLE public.scientific_review_submissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.scientific_review_submissions FROM PUBLIC, anon, authenticated;

-- ── RPC 1: create_scientific_review_invite (platform admin only) ────────────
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
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;

  IF _expires_in_days IS NULL OR _expires_in_days < 1 OR _expires_in_days > 30 THEN
    RAISE EXCEPTION 'invalid_payload: expires_in_days must be 1..30';
  END IF;

  SELECT release_hash INTO v_release_hash
    FROM public.instrument_versions WHERE id = _instrument_version_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'instrument_version_not_found'; END IF;
  IF v_release_hash IS NULL OR btrim(v_release_hash) = '' THEN
    RAISE EXCEPTION 'release_hash_missing';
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

-- ── RPC 2: scientific_review_lookup (anon + authenticated, minimal return) ──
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

  SELECT iv.id, iv.version, iv.locale, iv.release_hash INTO ver
    FROM public.instrument_versions iv WHERE iv.id = inv.instrument_version_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'invalid_token'; END IF;
  -- Fail closed if the instrument's current release_hash has moved on from
  -- the snapshot this invite was bound to.
  IF ver.release_hash IS DISTINCT FROM inv.release_hash THEN
    RAISE EXCEPTION 'invalid_token';
  END IF;

  RETURN QUERY SELECT inv.id, ver.id, ver.version, ver.locale, ver.release_hash, inv.expires_at;
END;
$$;

REVOKE ALL ON FUNCTION public.scientific_review_lookup(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.scientific_review_lookup(text) TO anon, authenticated, service_role;

-- ── RPC 3: submit_scientific_review (anon + authenticated) ──────────────────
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
  IF _review_checks IS NOT NULL AND jsonb_typeof(_review_checks) <> 'object' THEN
    RAISE EXCEPTION 'invalid_payload: review_checks must be a JSON object';
  END IF;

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
    _decision, coalesce(_review_checks, '{}'::jsonb), _justification,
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

-- ── RPC 4: list_scientific_review_state (platform admin only) ───────────────
CREATE OR REPLACE FUNCTION public.list_scientific_review_state(_instrument_version_id uuid DEFAULT NULL)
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
  justification text,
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
      sub.decision, sub.justification, sub.submitted_at,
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

-- ── RPC 5: revoke_scientific_review_invite (platform admin only) ────────────
CREATE OR REPLACE FUNCTION public.revoke_scientific_review_invite(_invite_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE inv record;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;

  SELECT * INTO inv FROM public.scientific_review_invites WHERE id = _invite_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'invite_not_found'; END IF;
  IF inv.revoked_at IS NOT NULL THEN RAISE EXCEPTION 'already_revoked'; END IF;
  IF inv.submitted_at IS NOT NULL THEN RAISE EXCEPTION 'already_submitted'; END IF;
  IF EXISTS (
    SELECT 1 FROM public.scientific_review_submissions
     WHERE invite_id = _invite_id AND registered_approval_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'already_registered';
  END IF;

  UPDATE public.scientific_review_invites SET revoked_at = now() WHERE id = _invite_id;

  PERFORM public.append_audit_event('scientific_review.invite_revoked',
    'scientific_review_invites', _invite_id::text,
    jsonb_build_object('instrument_version_id', inv.instrument_version_id));
END;
$$;

REVOKE ALL ON FUNCTION public.revoke_scientific_review_invite(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revoke_scientific_review_invite(uuid) TO authenticated, service_role;

-- ── RPC 6: register_scientific_review_submission (platform admin only) ──────
-- Bridges an approved external submission into canonical scientific
-- governance by calling the existing, unmodified record_scientific_approval.
-- No scientific logic is duplicated here.
CREATE OR REPLACE FUNCTION public.register_scientific_review_submission(_submission_id uuid)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  sub record;
  ver record;
  v_approval_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;

  SELECT * INTO sub FROM public.scientific_review_submissions WHERE id = _submission_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'submission_not_found'; END IF;
  IF sub.registered_approval_id IS NOT NULL THEN RAISE EXCEPTION 'already_registered'; END IF;
  IF sub.decision <> 'approved' THEN
    RAISE EXCEPTION 'only_approved_submissions_can_be_registered';
  END IF;

  SELECT iv.id, iv.release_hash INTO ver
    FROM public.instrument_versions iv WHERE iv.id = sub.instrument_version_id;
  IF NOT FOUND OR ver.release_hash IS DISTINCT FROM sub.release_hash THEN
    RAISE EXCEPTION 'stale_release_hash';
  END IF;

  v_approval_id := public.record_scientific_approval(
    sub.instrument_version_id,
    sub.release_hash,
    NULL,
    sub.reviewer_external_name,
    sub.reviewer_external_affiliation,
    sub.reviewer_qualification_category,
    sub.qualification_evidence_reference,
    'approved'::public.scientific_approval_decision,
    sub.submitted_at,
    'scientific_review_submission://' || sub.id::text,
    sub.justification
  );

  UPDATE public.scientific_review_submissions
     SET registered_approval_id = v_approval_id, registered_by = auth.uid(), registered_at = now()
   WHERE id = _submission_id;

  PERFORM public.append_audit_event('scientific_review.approval_registered',
    'scientific_review_submissions', _submission_id::text,
    jsonb_build_object('instrument_version_id', sub.instrument_version_id,
      'registered_approval_id', v_approval_id));

  RETURN v_approval_id;
END;
$$;

REVOKE ALL ON FUNCTION public.register_scientific_review_submission(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_scientific_review_submission(uuid) TO authenticated, service_role;

-- ── POSTCONDITION CHECKS ─────────────────────────────────────────────────────
DO $$
BEGIN
  IF to_regclass('public.scientific_review_invites') IS NULL THEN
    RAISE EXCEPTION 'scientific_review_links_postcondition_failed: scientific_review_invites missing';
  END IF;
  IF to_regclass('public.scientific_review_submissions') IS NULL THEN
    RAISE EXCEPTION 'scientific_review_links_postcondition_failed: scientific_review_submissions missing';
  END IF;
  IF has_table_privilege('anon', 'public.scientific_review_invites', 'SELECT,INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'scientific_review_links_postcondition_failed: anon has DML on invites';
  END IF;
  IF has_table_privilege('authenticated', 'public.scientific_review_invites', 'SELECT,INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'scientific_review_links_postcondition_failed: authenticated has direct DML on invites';
  END IF;
  IF has_table_privilege('anon', 'public.scientific_review_submissions', 'SELECT,INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'scientific_review_links_postcondition_failed: anon has DML on submissions';
  END IF;
  IF has_table_privilege('authenticated', 'public.scientific_review_submissions', 'SELECT,INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'scientific_review_links_postcondition_failed: authenticated has direct DML on submissions';
  END IF;
  IF has_function_privilege('public', 'public.create_scientific_review_invite(uuid,text,text,integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'scientific_review_links_postcondition_failed: PUBLIC can create invites';
  END IF;
  IF has_function_privilege('anon', 'public.create_scientific_review_invite(uuid,text,text,integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'scientific_review_links_postcondition_failed: anon can create invites';
  END IF;
  IF NOT has_function_privilege('anon', 'public.scientific_review_lookup(text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'scientific_review_links_postcondition_failed: anon cannot call lookup';
  END IF;
  IF NOT has_function_privilege('anon', 'public.submit_scientific_review(text,text,text,public.scientific_reviewer_qualification,text,public.scientific_review_submission_decision,jsonb,text,text,boolean)', 'EXECUTE') THEN
    RAISE EXCEPTION 'scientific_review_links_postcondition_failed: anon cannot call submit';
  END IF;
  IF has_function_privilege('anon', 'public.list_scientific_review_state(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'scientific_review_links_postcondition_failed: anon can list admin state';
  END IF;
  IF has_function_privilege('anon', 'public.register_scientific_review_submission(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'scientific_review_links_postcondition_failed: anon can register approvals';
  END IF;
END $$;

COMMIT;
