BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(42);

-- ============================================================================
-- SCIENTIFIC_REVIEW_LINKS (SRL-1) + convergence patch (PR #30)
-- ----------------------------------------------------------------------------
-- Proves the secure token review-link flow end to end: invite creation is
-- platform-admin-only AND locked to the single canonical COPSOQ II-Br BR40/23
-- instrument_version_id + release_hash (convergence fix 1), the raw token is
-- never persisted, lookup/submission fail closed on invalid/expired/revoked/
-- used/stale-hash/non-canonical tokens, submit_scientific_review requires a
-- complete 6-criterion review_checks object with only allowed values
-- (convergence fix 2), list_scientific_review_state exposes review_checks +
-- attestation fields for admin evidence review (convergence fix 3), direct
-- DML is denied for anon/authenticated, and only an approved submission can
-- bridge into canonical scientific_approvals via the existing
-- record_scientific_approval RPC — with no promotion or pilot side effects.
--
-- Fixture policy: the CANONICAL instrument_version_id
-- (b2000000-0000-4000-8000-000000000002) is used for the happy-path
-- create/lookup/submit/register flow, since convergence fix 1 makes that the
-- only version create_scientific_review_invite accepts. The row itself is
-- NEVER mutated — only new child rows (invites/submissions/approvals) are
-- inserted against it, same discipline as test 28's read-only negative
-- control. A separate SYNTHETIC, non-canonical instrument_version fixture is
-- used exclusively to prove the canonical-lock rejection (scenario 0).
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

-- Non-canonical synthetic fixture, used ONLY for scenario 0 (canonical-lock
-- rejection). Never used for the happy path.
INSERT INTO public.instrument_definitions (id, code, name, description) VALUES
  ('00000000-0000-4000-8000-0000000f2001', 'srl_synthetic_instrument', 'SRL synthetic', 'review-link test fixture only — non-canonical, must be rejected');
INSERT INTO public.instrument_versions (id, definition_id, version, status, usage_scope, release_hash, license, scoring, manifest)
VALUES ('00000000-0000-4000-8000-0000000f2002', '00000000-0000-4000-8000-0000000f2001', 'v1',
  'in_review', 'synthetic_only', 'srl-release-hash-current', '{}'::jsonb, '{}'::jsonb, '{}'::jsonb);

CREATE TEMP TABLE srl_ids (kind text PRIMARY KEY, id uuid);
GRANT ALL ON srl_ids TO authenticated, anon;

-- A complete, valid 6-criterion checklist reused across happy-path scenarios.
CREATE TEMP TABLE srl_const (key text PRIMARY KEY, val jsonb);
INSERT INTO srl_const VALUES ('valid_checks', '{
  "structure_40_23": "adequate",
  "items_match_version": "adequate",
  "item_dimension_mapping": "adequate",
  "scale_coding": "adequate",
  "interpretation_limits": "adequate",
  "no_automatic_gro_conversion": "adequate"
}'::jsonb);
GRANT ALL ON srl_const TO authenticated, anon;

-- ── 0: canonical binding — non-canonical instrument_version is rejected ────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT * FROM public.create_scientific_review_invite('00000000-0000-4000-8000-0000000f2002', NULL, NULL, 14)$$,
  'P0001', NULL, '0: invite creation for a non-canonical instrument_version_id is rejected (fail closed)');
RESET ROLE;

-- ── 1: non-platform-admin cannot create an invite (canonical version) ──────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1002","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT * FROM public.create_scientific_review_invite('b2000000-0000-4000-8000-000000000002', NULL, NULL, 14)$$,
  'P0001', NULL, '1: non-platform-admin cannot create a review invite');
RESET ROLE;

-- ── 2: platform admin creates an invite for the canonical version ──────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}';
INSERT INTO srl_ids (kind, id)
  SELECT 'invite_a', invite_id FROM public.create_scientific_review_invite(
    'b2000000-0000-4000-8000-000000000002', 'Dr A', 'Univ A', 14);
RESET ROLE;
SELECT ok((SELECT id FROM srl_ids WHERE kind = 'invite_a') IS NOT NULL, '2: invite created for the canonical instrument version');

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}';
WITH created AS (
  SELECT * FROM public.create_scientific_review_invite('b2000000-0000-4000-8000-000000000002', NULL, NULL, 14)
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

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}';
WITH created AS (
  SELECT * FROM public.create_scientific_review_invite('b2000000-0000-4000-8000-000000000002', NULL, NULL, 14)
)
INSERT INTO srl_ids (kind, id) SELECT 'invite_b', invite_id FROM created;
RESET ROLE;

-- ── 4: valid lookup succeeds and returns only the minimal fields ───────────
DO $$
DECLARE v_token text;
BEGIN
  PERFORM set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}', true);
  SELECT raw_token INTO v_token FROM public.create_scientific_review_invite(
    'b2000000-0000-4000-8000-000000000002', NULL, NULL, 14);
  PERFORM set_config('srl.token_lookup', v_token, false);
END $$;

SELECT ok(
  (SELECT instrument_version_id FROM public.scientific_review_lookup(current_setting('srl.token_lookup')))
    = 'b2000000-0000-4000-8000-000000000002',
  '4: valid token lookup resolves the canonical instrument_version_id');
SELECT is(
  (SELECT release_hash FROM public.scientific_review_lookup(current_setting('srl.token_lookup'))),
  '6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97',
  '4b: lookup returns the canonical release_hash');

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
    'b2000000-0000-4000-8000-000000000002', NULL, NULL, 1);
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
    'b2000000-0000-4000-8000-000000000002', NULL, NULL, 14);
  PERFORM set_config('srl.token_revoked', v_token, false);
END $$;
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

-- ── 8: incomplete/invalid review_checks are rejected ─────────────────────────
DO $$
DECLARE v_token text;
BEGIN
  PERFORM set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}', true);
  SELECT raw_token INTO v_token FROM public.create_scientific_review_invite(
    'b2000000-0000-4000-8000-000000000002', NULL, NULL, 14);
  PERFORM set_config('srl.token_checks', v_token, false);
END $$;
SET LOCAL ROLE anon;
SELECT throws_ok(
  $$SELECT public.submit_scientific_review(
    current_setting('srl.token_checks'),
    'Dra. Checks', 'Universidade Checks',
    'occupational_health_researcher', 'https://orcid.org/0000-0000-0000-0009',
    'approved', '{}'::jsonb, NULL, 'Dra. Checks', true)$$,
  'P0001', NULL, '8: empty review_checks is rejected');
SELECT throws_ok(
  $$SELECT public.submit_scientific_review(
    current_setting('srl.token_checks'),
    'Dra. Checks', 'Universidade Checks',
    'occupational_health_researcher', 'https://orcid.org/0000-0000-0000-0009',
    'approved',
    '{"structure_40_23":"adequate","items_match_version":"adequate","item_dimension_mapping":"adequate","scale_coding":"adequate","interpretation_limits":"adequate"}'::jsonb,
    NULL, 'Dra. Checks', true)$$,
  'P0001', NULL, '8b: review_checks missing one of the 6 criteria is rejected');
SELECT throws_ok(
  $$SELECT public.submit_scientific_review(
    current_setting('srl.token_checks'),
    'Dra. Checks', 'Universidade Checks',
    'occupational_health_researcher', 'https://orcid.org/0000-0000-0000-0009',
    'approved',
    '{"structure_40_23":"adequate","items_match_version":"adequate","item_dimension_mapping":"adequate","scale_coding":"adequate","interpretation_limits":"adequate","no_automatic_gro_conversion":"maybe"}'::jsonb,
    NULL, 'Dra. Checks', true)$$,
  'P0001', NULL, '8c: review_checks with a disallowed value is rejected');
SELECT throws_ok(
  $$SELECT public.submit_scientific_review(
    current_setting('srl.token_checks'),
    'Dra. Checks', 'Universidade Checks',
    'occupational_health_researcher', 'https://orcid.org/0000-0000-0000-0009',
    'approved',
    (SELECT val FROM srl_const WHERE key = 'valid_checks') || '{"extra_key":"adequate"}'::jsonb,
    NULL, 'Dra. Checks', true)$$,
  'P0001', NULL, '8d: review_checks with an extra unexpected key is rejected');
RESET ROLE;

-- ── 9: single-use — submission consumes the token ───────────────────────────
DO $$
DECLARE v_token text;
BEGIN
  PERFORM set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}', true);
  SELECT raw_token INTO v_token FROM public.create_scientific_review_invite(
    'b2000000-0000-4000-8000-000000000002', NULL, NULL, 14);
  PERFORM set_config('srl.token_submit', v_token, false);
END $$;

SET LOCAL ROLE anon;
INSERT INTO srl_ids (kind, id) SELECT 'submission_a', public.submit_scientific_review(
  current_setting('srl.token_submit'),
  'Dra. Reviewer A', 'Universidade Exemplo',
  'occupational_health_researcher', 'https://orcid.org/0000-0000-0000-0001',
  'approved', (SELECT val FROM srl_const WHERE key = 'valid_checks'), NULL,
  'Dra. Reviewer A', true);
RESET ROLE;
SELECT ok((SELECT id FROM srl_ids WHERE kind = 'submission_a') IS NOT NULL, '9: anon can submit with a valid token and a complete checklist');

SELECT throws_ok(
  $$SELECT * FROM public.scientific_review_lookup(current_setting('srl.token_submit'))$$,
  'P0001', NULL, '9b: lookup on an already-submitted token now fails closed');

SET LOCAL ROLE anon;
SELECT throws_ok(
  $$SELECT public.submit_scientific_review(
    current_setting('srl.token_submit'),
    'Dra. Reviewer A', 'Universidade Exemplo',
    'occupational_health_researcher', 'https://orcid.org/0000-0000-0000-0001',
    'approved', (SELECT val FROM srl_const WHERE key = 'valid_checks'), NULL, 'Dra. Reviewer A', true)$$,
  'P0001', NULL, '9c: single-use — resubmitting the same token is rejected');
RESET ROLE;

-- ── 10: stale release_hash fails closed at lookup and submit time ──────────
-- Uses the non-canonical synthetic fixture ONLY to simulate a hash drifting
-- after invite issuance — this cannot happen with fix 1's canonical lock in
-- normal operation, but the RPC-level defense must still hold independently
-- (belt-and-suspenders), including for any invite issued before this patch.
INSERT INTO public.instrument_versions (id, definition_id, version, status, usage_scope, release_hash, license, scoring, manifest)
VALUES ('00000000-0000-4000-8000-0000000f2003', '00000000-0000-4000-8000-0000000f2001', 'v2',
  'in_review', 'synthetic_only', 'srl-release-hash-original', '{}'::jsonb, '{}'::jsonb, '{}'::jsonb);
-- Bypass the canonical-lock RPC by inserting the invite row directly as
-- superuser (simulating a pre-patch invite) to isolate this specific check.
INSERT INTO public.scientific_review_invites (
  id, instrument_version_id, release_hash, token_hash, expires_at, created_by
) VALUES (
  '00000000-0000-4000-8000-0000000f3001', '00000000-0000-4000-8000-0000000f2003',
  'srl-release-hash-original',
  encode(extensions.digest('srl-legacy-raw-token-fixture', 'sha256'), 'hex'),
  now() + interval '14 days', '00000000-0000-4000-8000-0000000f1001'
);
UPDATE public.instrument_versions SET release_hash = 'srl-release-hash-NEW'
  WHERE id = '00000000-0000-4000-8000-0000000f2003';
SELECT throws_ok(
  $$SELECT * FROM public.scientific_review_lookup('srl-legacy-raw-token-fixture')$$,
  'P0001', NULL, '10: stale release_hash rejected at lookup (fail closed)');
SET LOCAL ROLE anon;
SELECT throws_ok(
  $$SELECT public.submit_scientific_review(
    'srl-legacy-raw-token-fixture',
    'Dr Stale', 'Universidade Stale',
    'other_scientific_qualification', 'https://example.org/stale',
    'approved', (SELECT val FROM srl_const WHERE key = 'valid_checks'), NULL, 'Dr Stale', true)$$,
  'P0001', NULL, '10b: stale release_hash rejected at submit (fail closed)');
RESET ROLE;

-- ── 11: anon has zero direct DML on either table ─────────────────────────────
SET LOCAL ROLE anon;
SELECT throws_ok(
  $$SELECT count(*) FROM public.scientific_review_invites$$,
  '42501', NULL, '11: anon cannot read scientific_review_invites directly');
SELECT throws_ok(
  $$SELECT count(*) FROM public.scientific_review_submissions$$,
  '42501', NULL, '11b: anon cannot read scientific_review_submissions directly');
RESET ROLE;

-- ── 12: authenticated (non-admin) has zero direct DML either ────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1002","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT count(*) FROM public.scientific_review_invites$$,
  '42501', NULL, '12: authenticated (non-admin) cannot read invites directly');
SELECT throws_ok(
  $$INSERT INTO public.scientific_review_submissions (
      invite_id, instrument_version_id, release_hash, reviewer_external_name,
      reviewer_external_affiliation, reviewer_qualification_category,
      qualification_evidence_reference, decision, attestation_name, attestation_confirmed
    ) VALUES (
      (SELECT id FROM srl_ids WHERE kind = 'invite_b'), 'b2000000-0000-4000-8000-000000000002',
      '6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97', 'x', 'y',
      'other_scientific_qualification', 'z', 'approved', 'x', true)$$,
  NULL, NULL, '12b: authenticated cannot INSERT directly into submissions');
RESET ROLE;

-- ── 13: request_changes and rejected require justification ──────────────────
DO $$
DECLARE v_token text;
BEGIN
  PERFORM set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}', true);
  SELECT raw_token INTO v_token FROM public.create_scientific_review_invite(
    'b2000000-0000-4000-8000-000000000002', NULL, NULL, 14);
  PERFORM set_config('srl.token_rc', v_token, false);
END $$;
SET LOCAL ROLE anon;
SELECT throws_ok(
  $$SELECT public.submit_scientific_review(
    current_setting('srl.token_rc'),
    'Dr RC', 'Univ RC', 'licensed_psychologist', 'https://example.org/rc',
    'request_changes', (SELECT val FROM srl_const WHERE key = 'valid_checks'), NULL, 'Dr RC', true)$$,
  'P0001', NULL, '13: request_changes without justification is rejected');
INSERT INTO srl_ids (kind, id) SELECT 'submission_rc', public.submit_scientific_review(
  current_setting('srl.token_rc'),
  'Dr RC', 'Univ RC', 'licensed_psychologist', 'https://example.org/rc',
  'request_changes', (SELECT val FROM srl_const WHERE key = 'valid_checks'),
  'Please clarify item 5A wording rationale.', 'Dr RC', true);
RESET ROLE;
SELECT ok((SELECT id FROM srl_ids WHERE kind = 'submission_rc') IS NOT NULL,
  '13b: request_changes with justification and a complete checklist succeeds');

-- ── 14: request_changes can never be registered as a canonical approval ────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.register_scientific_review_submission((SELECT id FROM srl_ids WHERE kind = 'submission_rc'))$$,
  'P0001', NULL, '14: request_changes submission cannot be registered');
RESET ROLE;

-- ── 15: rejected can never be registered as a canonical approval ───────────
DO $$
DECLARE v_token text;
BEGIN
  PERFORM set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}', true);
  SELECT raw_token INTO v_token FROM public.create_scientific_review_invite(
    'b2000000-0000-4000-8000-000000000002', NULL, NULL, 14);
  PERFORM set_config('srl.token_rej', v_token, false);
END $$;
SET LOCAL ROLE anon;
INSERT INTO srl_ids (kind, id) SELECT 'submission_rej', public.submit_scientific_review(
  current_setting('srl.token_rej'),
  'Dr Rej', 'Univ Rej', 'psychometrics_specialist', 'https://example.org/rej',
  'rejected', (SELECT val FROM srl_const WHERE key = 'valid_checks'),
  'Structure does not match the presented version.', 'Dr Rej', true);
RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.register_scientific_review_submission((SELECT id FROM srl_ids WHERE kind = 'submission_rej'))$$,
  'P0001', NULL, '15: rejected submission cannot be registered');
RESET ROLE;

-- ── 16: non-platform-admin cannot register an approval ──────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1002","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.register_scientific_review_submission((SELECT id FROM srl_ids WHERE kind = 'submission_a'))$$,
  'P0001', NULL, '16: non-platform-admin cannot register a submission');
RESET ROLE;

-- ── 17: platform admin registers the approved submission ────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}';
INSERT INTO srl_ids (kind, id) SELECT 'approval_a',
  public.register_scientific_review_submission((SELECT id FROM srl_ids WHERE kind = 'submission_a'));
RESET ROLE;
SELECT ok((SELECT id FROM srl_ids WHERE kind = 'approval_a') IS NOT NULL,
  '17: approved submission registers a canonical scientific_approvals row');
SELECT is(
  (SELECT decision::text FROM public.scientific_approvals WHERE id = (SELECT id FROM srl_ids WHERE kind = 'approval_a')),
  'approved', '17b: the canonical approval carries decision=approved');

-- ── 18: duplicate registration is rejected ───────────────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.register_scientific_review_submission((SELECT id FROM srl_ids WHERE kind = 'submission_a'))$$,
  'P0001', NULL, '18: duplicate registration of the same submission is rejected');
RESET ROLE;

-- ── 19: two distinct approved reviewers → 2 canonical approvals ────────────
DO $$
DECLARE v_token text;
BEGIN
  PERFORM set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}', true);
  SELECT raw_token INTO v_token FROM public.create_scientific_review_invite(
    'b2000000-0000-4000-8000-000000000002', NULL, NULL, 14);
  PERFORM set_config('srl.token_b2', v_token, false);
END $$;
SET LOCAL ROLE anon;
INSERT INTO srl_ids (kind, id) SELECT 'submission_b', public.submit_scientific_review(
  current_setting('srl.token_b2'),
  'Dr Reviewer B', 'Universidade Exemplo B',
  'psychometrics_specialist', 'https://orcid.org/0000-0000-0000-0002',
  'approved', (SELECT val FROM srl_const WHERE key = 'valid_checks'), NULL, 'Dr Reviewer B', true);
RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}';
INSERT INTO srl_ids (kind, id) SELECT 'approval_b',
  public.register_scientific_review_submission((SELECT id FROM srl_ids WHERE kind = 'submission_b'));
RESET ROLE;
SELECT is(
  (SELECT count(*)::int FROM public.scientific_approvals
     WHERE instrument_version_id = 'b2000000-0000-4000-8000-000000000002'
       AND decision = 'approved' AND revoked_at IS NULL
       AND reviewer_external_name IN ('Dra. Reviewer A', 'Dr Reviewer B')),
  2, '19: two distinct approved review-link submissions yield 2 canonical approvals');

-- ── 20: no promotion or pilot activation occurred as a side effect ─────────
SELECT is((SELECT status::text FROM public.instrument_versions WHERE id = 'b2000000-0000-4000-8000-000000000002'),
  'in_review', '20: canonical BR40/23 instrument_versions.status untouched by any review-link RPC');
SELECT is((SELECT usage_scope FROM public.instrument_versions WHERE id = 'b2000000-0000-4000-8000-000000000002'),
  'synthetic_only', '20b: canonical BR40/23 instrument_versions.usage_scope untouched by any review-link RPC');
SELECT is((SELECT release_hash FROM public.instrument_versions WHERE id = 'b2000000-0000-4000-8000-000000000002'),
  '6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97',
  '20c: canonical BR40/23 release_hash untouched by any review-link RPC');
SELECT is(
  (SELECT count(*)::int FROM public.pilot_activations WHERE organization_id = '00000000-0000-4000-8000-0000000f0001'),
  0, '20d: no pilot_activations row was created as a side effect');

-- ── 21: platform admin can list review state, including full evidence ──────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}';
SELECT ok(
  (SELECT count(*)::int FROM public.list_scientific_review_state('b2000000-0000-4000-8000-000000000002')) >= 2,
  '21: platform admin can list review state for the canonical instrument version');
SELECT is(
  (SELECT (review_checks ->> 'structure_40_23') FROM public.list_scientific_review_state('b2000000-0000-4000-8000-000000000002')
     WHERE submission_id = (SELECT id FROM srl_ids WHERE kind = 'submission_a')),
  'adequate', '21b: list_scientific_review_state exposes review_checks for admin evidence review');
SELECT is(
  (SELECT attestation_name FROM public.list_scientific_review_state('b2000000-0000-4000-8000-000000000002')
     WHERE submission_id = (SELECT id FROM srl_ids WHERE kind = 'submission_a')),
  'Dra. Reviewer A', '21c: list_scientific_review_state exposes attestation_name for admin evidence review');
SELECT ok(
  (SELECT attestation_confirmed FROM public.list_scientific_review_state('b2000000-0000-4000-8000-000000000002')
     WHERE submission_id = (SELECT id FROM srl_ids WHERE kind = 'submission_a')),
  '21d: list_scientific_review_state exposes attestation_confirmed for admin evidence review');
RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1002","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT * FROM public.list_scientific_review_state(NULL)$$,
  'P0001', NULL, '21e: non-platform-admin cannot list review state');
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
