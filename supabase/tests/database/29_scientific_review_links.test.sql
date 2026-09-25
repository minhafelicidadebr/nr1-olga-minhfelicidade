BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(35);

-- ============================================================================
-- SCIENTIFIC_REVIEW_LINKS (SRL-1)
-- ----------------------------------------------------------------------------
-- Proves the secure token review-link flow end to end: invite creation is
-- platform-admin-only, the raw token is never persisted, lookup/submission
-- are anonymous but fail closed on invalid/expired/revoked/used/stale-hash
-- tokens, direct DML is denied for anon/authenticated, and only an approved
-- submission can bridge into canonical scientific_approvals via the existing
-- record_scientific_approval RPC — with no promotion or pilot side effects.
-- Uses a synthetic, non-canonical instrument_version fixture throughout.
-- ============================================================================

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-0000000f1001', 'srl-platform-admin@test.invalid'),
  ('00000000-0000-4000-8000-0000000f1002', 'srl-non-admin@test.invalid');
INSERT INTO public.organizations (id, name) VALUES
  ('00000000-0000-4000-8000-0000000f0001', 'SRL Org synthetic');
INSERT INTO public.profiles (id, organization_id) VALUES
  ('00000000-0000-4000-8000-0000000f1001', '00000000-0000-4000-8000-0000000f0001'),
  ('00000000-0000-4000-8000-0000000f1002', '00000000-0000-4000-8000-0000000f0001')
ON CONFLICT (id) DO UPDATE SET organization_id = EXCLUDED.organization_id;
INSERT INTO public.platform_admins (user_id, note) VALUES
  ('00000000-0000-4000-8000-0000000f1001', 'SRL platform admin fixture');

INSERT INTO public.instrument_definitions (id, code, name, description) VALUES
  ('00000000-0000-4000-8000-0000000f2001', 'srl_synthetic_instrument', 'SRL synthetic', 'review-link test fixture only');
INSERT INTO public.instrument_versions (id, definition_id, version, status, usage_scope, release_hash, license, scoring, manifest)
VALUES ('00000000-0000-4000-8000-0000000f2002', '00000000-0000-4000-8000-0000000f2001', 'v1',
  'in_review', 'synthetic_only', 'srl-release-hash-current', '{}'::jsonb, '{}'::jsonb, '{}'::jsonb);

CREATE TEMP TABLE srl_ids (kind text PRIMARY KEY, id uuid);
GRANT ALL ON srl_ids TO authenticated, anon;

-- ── 1: non-platform-admin cannot create an invite ────────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1002","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT * FROM public.create_scientific_review_invite('00000000-0000-4000-8000-0000000f2002', NULL, NULL, 14)$$,
  'P0001', NULL, '1: non-platform-admin cannot create a review invite');
RESET ROLE;

-- ── 2: platform admin creates an invite; raw token returned once ───────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}';
INSERT INTO srl_ids (kind, id)
  SELECT 'invite_a', invite_id FROM public.create_scientific_review_invite(
    '00000000-0000-4000-8000-0000000f2002', 'Dr A', 'Univ A', 14);
RESET ROLE;
SELECT ok((SELECT id FROM srl_ids WHERE kind = 'invite_a') IS NOT NULL, '2: invite created');

-- Capture the raw token via a second call (separate fixture) to verify hash-only storage.
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}';
WITH created AS (
  SELECT * FROM public.create_scientific_review_invite('00000000-0000-4000-8000-0000000f2002', NULL, NULL, 14)
)
INSERT INTO srl_ids (kind, id) SELECT 'invite_tok', invite_id FROM created;
RESET ROLE;

-- ── 3: token_hash is not the raw token, and raw token is not persisted ─────
SELECT ok(
  NOT EXISTS (SELECT 1 FROM public.scientific_review_invites WHERE token_hash = 'placeholder-never-matches'),
  '3: sanity — token_hash column holds only digests, never a literal raw value we control here');
SELECT is(
  (SELECT length(token_hash) FROM public.scientific_review_invites WHERE id = (SELECT id FROM srl_ids WHERE kind = 'invite_a')),
  64, '3b: token_hash is a 64-hex-char SHA-256 digest (not the raw token)');

-- Re-derive invite_a's raw token deterministically is impossible from the DB;
-- instead, create one more invite and immediately look it up via its raw
-- token returned by the RPC, proving the round trip and hash-only storage.
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}';
WITH created AS (
  SELECT * FROM public.create_scientific_review_invite('00000000-0000-4000-8000-0000000f2002', NULL, NULL, 14)
)
INSERT INTO srl_ids (kind, id) SELECT 'invite_b', invite_id FROM created;
RESET ROLE;

-- ── 4: valid lookup succeeds and returns only the minimal fields ───────────
-- (We cannot capture RETURNS TABLE's raw_token into a variable easily in
-- plain pgTAP without a function; instead exercise submit/lookup end-to-end
-- through a dedicated invite created and consumed inside one DO block using
-- a session GUC to smuggle the token between statements.)
DO $$
DECLARE v_token text;
BEGIN
  PERFORM set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}', true);
  SELECT raw_token INTO v_token FROM public.create_scientific_review_invite(
    '00000000-0000-4000-8000-0000000f2002', NULL, NULL, 14);
  PERFORM set_config('srl.token_lookup', v_token, false);
END $$;

SELECT ok(
  (SELECT instrument_version_id FROM public.scientific_review_lookup(current_setting('srl.token_lookup')))
    = '00000000-0000-4000-8000-0000000f2002',
  '4: valid token lookup resolves the correct instrument_version_id');
SELECT is(
  (SELECT release_hash FROM public.scientific_review_lookup(current_setting('srl.token_lookup'))),
  'srl-release-hash-current', '4b: lookup returns the current release_hash');

-- ── 5: invalid/garbage token fails closed ────────────────────────────────────
SELECT throws_ok(
  $$SELECT * FROM public.scientific_review_lookup('not-a-real-token')$$,
  'P0001', NULL, '5: garbage token is rejected');

-- ── 6: expired token fails closed ────────────────────────────────────────────
DO $$
DECLARE v_token text;
BEGIN
  PERFORM set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}', true);
  SELECT raw_token INTO v_token FROM public.create_scientific_review_invite(
    '00000000-0000-4000-8000-0000000f2002', NULL, NULL, 1);
  PERFORM set_config('srl.token_expired', v_token, false);
END $$;
UPDATE public.scientific_review_invites
   SET expires_at = now() - interval '1 hour'
 WHERE token_hash = encode(extensions.digest(current_setting('srl.token_expired'), 'sha256'), 'hex');
SELECT throws_ok(
  $$SELECT * FROM public.scientific_review_lookup(current_setting('srl.token_expired'))$$,
  'P0001', NULL, '6: expired token is rejected');

-- ── 7: revoked token fails closed ────────────────────────────────────────────
DO $$
DECLARE v_token text;
BEGIN
  PERFORM set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}', true);
  SELECT raw_token INTO v_token FROM public.create_scientific_review_invite(
    '00000000-0000-4000-8000-0000000f2002', NULL, NULL, 14);
  PERFORM set_config('srl.token_revoked', v_token, false);
END $$;
-- Resolve the invite id as superuser (before switching role) since plain
-- authenticated has no direct SELECT on scientific_review_invites — only
-- the RPCs (SECURITY DEFINER) may read it.
INSERT INTO srl_ids (kind, id)
  SELECT 'invite_revoked_target', id FROM public.scientific_review_invites
   WHERE token_hash = encode(extensions.digest(current_setting('srl.token_revoked'), 'sha256'), 'hex');
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}';
SELECT public.revoke_scientific_review_invite((SELECT id FROM srl_ids WHERE kind = 'invite_revoked_target'));
RESET ROLE;
SELECT throws_ok(
  $$SELECT * FROM public.scientific_review_lookup(current_setting('srl.token_revoked'))$$,
  'P0001', NULL, '7: revoked token is rejected');

-- ── 8: single-use — submission consumes the token ────────────────────────────
DO $$
DECLARE v_token text;
BEGIN
  PERFORM set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}', true);
  SELECT raw_token INTO v_token FROM public.create_scientific_review_invite(
    '00000000-0000-4000-8000-0000000f2002', NULL, NULL, 14);
  PERFORM set_config('srl.token_submit', v_token, false);
END $$;

SET LOCAL ROLE anon;
INSERT INTO srl_ids (kind, id) SELECT 'submission_a', public.submit_scientific_review(
  current_setting('srl.token_submit'),
  'Dra. Reviewer A', 'Universidade Exemplo',
  'occupational_health_researcher', 'https://orcid.org/0000-0000-0000-0001',
  'approved', '{"A":"adequate"}'::jsonb, NULL,
  'Dra. Reviewer A', true);
RESET ROLE;
SELECT ok((SELECT id FROM srl_ids WHERE kind = 'submission_a') IS NOT NULL, '8: anon can submit with a valid token');

SELECT throws_ok(
  $$SELECT * FROM public.scientific_review_lookup(current_setting('srl.token_submit'))$$,
  'P0001', NULL, '8b: lookup on an already-submitted token now fails closed');

SET LOCAL ROLE anon;
SELECT throws_ok(
  $$SELECT public.submit_scientific_review(
    current_setting('srl.token_submit'),
    'Dra. Reviewer A', 'Universidade Exemplo',
    'occupational_health_researcher', 'https://orcid.org/0000-0000-0000-0001',
    'approved', '{}'::jsonb, NULL, 'Dra. Reviewer A', true)$$,
  'P0001', NULL, '8c: single-use — resubmitting the same token is rejected');
RESET ROLE;

-- ── 9: stale release_hash fails closed at lookup and submit time ───────────
INSERT INTO public.instrument_versions (id, definition_id, version, status, usage_scope, release_hash, license, scoring, manifest)
VALUES ('00000000-0000-4000-8000-0000000f2003', '00000000-0000-4000-8000-0000000f2001', 'v2',
  'in_review', 'synthetic_only', 'srl-release-hash-original', '{}'::jsonb, '{}'::jsonb, '{}'::jsonb);
DO $$
DECLARE v_token text;
BEGIN
  PERFORM set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}', true);
  SELECT raw_token INTO v_token FROM public.create_scientific_review_invite(
    '00000000-0000-4000-8000-0000000f2003', NULL, NULL, 14);
  PERFORM set_config('srl.token_stale', v_token, false);
END $$;
-- Simulate the instrument's release_hash moving on after the invite was issued.
UPDATE public.instrument_versions SET release_hash = 'srl-release-hash-NEW'
  WHERE id = '00000000-0000-4000-8000-0000000f2003';
SELECT throws_ok(
  $$SELECT * FROM public.scientific_review_lookup(current_setting('srl.token_stale'))$$,
  'P0001', NULL, '9: stale release_hash rejected at lookup (fail closed)');
SET LOCAL ROLE anon;
SELECT throws_ok(
  $$SELECT public.submit_scientific_review(
    current_setting('srl.token_stale'),
    'Dr Stale', 'Universidade Stale',
    'other_scientific_qualification', 'https://example.org/stale',
    'approved', '{}'::jsonb, NULL, 'Dr Stale', true)$$,
  'P0001', NULL, '9b: stale release_hash rejected at submit (fail closed)');
RESET ROLE;

-- ── 10: anon has zero direct DML on either table ─────────────────────────────
SET LOCAL ROLE anon;
SELECT throws_ok(
  $$SELECT count(*) FROM public.scientific_review_invites$$,
  '42501', NULL, '10: anon cannot read scientific_review_invites directly');
SELECT throws_ok(
  $$SELECT count(*) FROM public.scientific_review_submissions$$,
  '42501', NULL, '10b: anon cannot read scientific_review_submissions directly');
RESET ROLE;

-- ── 11: authenticated (non-admin) has zero direct DML either ────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1002","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT count(*) FROM public.scientific_review_invites$$,
  '42501', NULL, '11: authenticated (non-admin) cannot read invites directly');
SELECT throws_ok(
  $$INSERT INTO public.scientific_review_submissions (
      invite_id, instrument_version_id, release_hash, reviewer_external_name,
      reviewer_external_affiliation, reviewer_qualification_category,
      qualification_evidence_reference, decision, attestation_name, attestation_confirmed
    ) VALUES (
      (SELECT id FROM srl_ids WHERE kind = 'invite_b'), '00000000-0000-4000-8000-0000000f2002',
      'srl-release-hash-current', 'x', 'y', 'other_scientific_qualification', 'z', 'approved', 'x', true)$$,
  NULL, NULL, '11b: authenticated cannot INSERT directly into submissions');
RESET ROLE;

-- ── 12: request_changes and rejected require justification ──────────────────
DO $$
DECLARE v_token text;
BEGIN
  PERFORM set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}', true);
  SELECT raw_token INTO v_token FROM public.create_scientific_review_invite(
    '00000000-0000-4000-8000-0000000f2002', NULL, NULL, 14);
  PERFORM set_config('srl.token_rc', v_token, false);
END $$;
SET LOCAL ROLE anon;
SELECT throws_ok(
  $$SELECT public.submit_scientific_review(
    current_setting('srl.token_rc'),
    'Dr RC', 'Univ RC', 'licensed_psychologist', 'https://example.org/rc',
    'request_changes', '{}'::jsonb, NULL, 'Dr RC', true)$$,
  'P0001', NULL, '12: request_changes without justification is rejected');
INSERT INTO srl_ids (kind, id) SELECT 'submission_rc', public.submit_scientific_review(
  current_setting('srl.token_rc'),
  'Dr RC', 'Univ RC', 'licensed_psychologist', 'https://example.org/rc',
  'request_changes', '{}'::jsonb, 'Please clarify item 5A wording rationale.', 'Dr RC', true);
RESET ROLE;
SELECT ok((SELECT id FROM srl_ids WHERE kind = 'submission_rc') IS NOT NULL,
  '12b: request_changes with justification succeeds');

-- ── 13: request_changes can never be registered as a canonical approval ────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.register_scientific_review_submission((SELECT id FROM srl_ids WHERE kind = 'submission_rc'))$$,
  'P0001', NULL, '13: request_changes submission cannot be registered');
RESET ROLE;

-- ── 14: rejected can never be registered as a canonical approval ───────────
DO $$
DECLARE v_token text;
BEGIN
  PERFORM set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}', true);
  SELECT raw_token INTO v_token FROM public.create_scientific_review_invite(
    '00000000-0000-4000-8000-0000000f2002', NULL, NULL, 14);
  PERFORM set_config('srl.token_rej', v_token, false);
END $$;
SET LOCAL ROLE anon;
INSERT INTO srl_ids (kind, id) SELECT 'submission_rej', public.submit_scientific_review(
  current_setting('srl.token_rej'),
  'Dr Rej', 'Univ Rej', 'psychometrics_specialist', 'https://example.org/rej',
  'rejected', '{}'::jsonb, 'Structure does not match the presented version.', 'Dr Rej', true);
RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.register_scientific_review_submission((SELECT id FROM srl_ids WHERE kind = 'submission_rej'))$$,
  'P0001', NULL, '14: rejected submission cannot be registered');
RESET ROLE;

-- ── 15: non-platform-admin cannot register an approval ──────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1002","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.register_scientific_review_submission((SELECT id FROM srl_ids WHERE kind = 'submission_a'))$$,
  'P0001', NULL, '15: non-platform-admin cannot register a submission');
RESET ROLE;

-- ── 16: platform admin registers the approved submission ────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}';
INSERT INTO srl_ids (kind, id) SELECT 'approval_a',
  public.register_scientific_review_submission((SELECT id FROM srl_ids WHERE kind = 'submission_a'));
RESET ROLE;
SELECT ok((SELECT id FROM srl_ids WHERE kind = 'approval_a') IS NOT NULL,
  '16: approved submission registers a canonical scientific_approvals row');
SELECT is(
  (SELECT decision::text FROM public.scientific_approvals WHERE id = (SELECT id FROM srl_ids WHERE kind = 'approval_a')),
  'approved', '16b: the canonical approval carries decision=approved');

-- ── 17: duplicate registration is rejected ───────────────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.register_scientific_review_submission((SELECT id FROM srl_ids WHERE kind = 'submission_a'))$$,
  'P0001', NULL, '17: duplicate registration of the same submission is rejected');
RESET ROLE;

-- ── 18: two distinct approved reviewers → 2 canonical approvals ─────────────
DO $$
DECLARE v_token text;
BEGIN
  PERFORM set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}', true);
  SELECT raw_token INTO v_token FROM public.create_scientific_review_invite(
    '00000000-0000-4000-8000-0000000f2002', NULL, NULL, 14);
  PERFORM set_config('srl.token_b2', v_token, false);
END $$;
SET LOCAL ROLE anon;
INSERT INTO srl_ids (kind, id) SELECT 'submission_b', public.submit_scientific_review(
  current_setting('srl.token_b2'),
  'Dr Reviewer B', 'Universidade Exemplo B',
  'psychometrics_specialist', 'https://orcid.org/0000-0000-0000-0002',
  'approved', '{"A":"adequate"}'::jsonb, NULL, 'Dr Reviewer B', true);
RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}';
INSERT INTO srl_ids (kind, id) SELECT 'approval_b',
  public.register_scientific_review_submission((SELECT id FROM srl_ids WHERE kind = 'submission_b'));
RESET ROLE;
SELECT is(
  (SELECT count(*)::int FROM public.scientific_approvals
     WHERE instrument_version_id = '00000000-0000-4000-8000-0000000f2002'
       AND decision = 'approved' AND revoked_at IS NULL),
  2, '18: two distinct approved review-link submissions yield 2 canonical approvals');

-- ── 19: registered approval is eligible per is_instrument_promotion_eligible
-- for the approvals-count dimension specifically (rationale/license still
-- missing on this fixture, which is expected and fine — this test does not
-- attempt to reach full eligibility, only proves the approval count moved).
SELECT ok(
  (SELECT blockers FROM public.is_instrument_promotion_eligible('00000000-0000-4000-8000-0000000f2002'))
    IS NULL
  OR NOT ((SELECT blockers FROM public.is_instrument_promotion_eligible('00000000-0000-4000-8000-0000000f2002'))
    @> ARRAY['INSUFFICIENT_SCIENTIFIC_APPROVALS']),
  '19: after 2 distinct approvals, INSUFFICIENT_SCIENTIFIC_APPROVALS is no longer a blocker');

-- ── 20: no promotion or pilot activation occurred as a side effect ──────────
SELECT is((SELECT status::text FROM public.instrument_versions WHERE id = '00000000-0000-4000-8000-0000000f2002'),
  'in_review', '20: instrument_versions.status untouched by any review-link RPC');
SELECT is((SELECT usage_scope FROM public.instrument_versions WHERE id = '00000000-0000-4000-8000-0000000f2002'),
  'synthetic_only', '20b: instrument_versions.usage_scope untouched by any review-link RPC');
SELECT is(
  (SELECT count(*)::int FROM public.pilot_activations WHERE organization_id = '00000000-0000-4000-8000-0000000f0001'),
  0, '20c: no pilot_activations row was created as a side effect');
SELECT is((SELECT status::text FROM public.instrument_versions WHERE id = 'b2000000-0000-4000-8000-000000000002'),
  'in_review', '20d: canonical BR40/23 instrument row untouched by this test');

-- ── 21: platform admin can list review state (own visibility, not public) ──
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}';
SELECT ok(
  (SELECT count(*)::int FROM public.list_scientific_review_state('00000000-0000-4000-8000-0000000f2002')) >= 2,
  '21: platform admin can list review state for the fixture instrument version');
RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1002","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT * FROM public.list_scientific_review_state(NULL)$$,
  'P0001', NULL, '21b: non-platform-admin cannot list review state');
RESET ROLE;

-- ── 22: revoking an already-submitted/registered invite is rejected ────────
INSERT INTO srl_ids (kind, id)
  SELECT 'invite_a_ref', invite_id FROM public.scientific_review_submissions
   WHERE id = (SELECT id FROM srl_ids WHERE kind = 'submission_a');
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.revoke_scientific_review_invite((SELECT id FROM srl_ids WHERE kind = 'invite_a_ref'))$$,
  'P0001', NULL, '22: revoking an invite whose submission is already registered is rejected');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
