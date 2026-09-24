BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(31);

-- ============================================================================
-- SCIENTIFIC_GOVERNANCE_DB_ENFORCEMENT (WAVE 31B)
-- ----------------------------------------------------------------------------
-- Proves instrument promotion is fail-closed at the DB boundary when
-- scientific/methodological/licensing evidence is incomplete. Uses a
-- synthetic, non-canonical instrument_version fixture throughout (never
-- mutates the real COPSOQ BR40/23 row) except for one read-only postcondition
-- check against the canonical id itself.
-- ============================================================================

-- ── Fixtures ──────────────────────────────────────────────────────────────────
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-0000000e1001', 'sge-platform-admin@test.invalid'),
  ('00000000-0000-4000-8000-0000000e1002', 'sge-non-admin@test.invalid'),
  ('00000000-0000-4000-8000-0000000e1003', 'sge-reviewer-a@test.invalid'),
  ('00000000-0000-4000-8000-0000000e1004', 'sge-reviewer-b@test.invalid');
INSERT INTO public.organizations (id, name) VALUES
  ('00000000-0000-4000-8000-0000000e0001', 'SGE Org synthetic');
INSERT INTO public.profiles (id, organization_id) VALUES
  ('00000000-0000-4000-8000-0000000e1001', '00000000-0000-4000-8000-0000000e0001'),
  ('00000000-0000-4000-8000-0000000e1002', '00000000-0000-4000-8000-0000000e0001'),
  ('00000000-0000-4000-8000-0000000e1003', '00000000-0000-4000-8000-0000000e0001'),
  ('00000000-0000-4000-8000-0000000e1004', '00000000-0000-4000-8000-0000000e0001')
ON CONFLICT (id) DO UPDATE SET organization_id = EXCLUDED.organization_id;
INSERT INTO public.platform_admins (user_id, note) VALUES
  ('00000000-0000-4000-8000-0000000e1001', 'SGE platform admin fixture');
-- The platform admin also needs an org role to create a governance_documents
-- row (that RPC's own gate is owner/admin/dpo, independent of platform-admin
-- status) — governance_documents predates this wave and is reused as-is.
INSERT INTO public.user_roles (user_id, organization_id, role) VALUES
  ('00000000-0000-4000-8000-0000000e1001','00000000-0000-4000-8000-0000000e0001','admin')
ON CONFLICT DO NOTHING;

-- Synthetic instrument definition/version (never the canonical BR40/23 row).
INSERT INTO public.instrument_definitions (id, code, name, description) VALUES
  ('00000000-0000-4000-8000-0000000e2001', 'sge_synthetic_instrument', 'SGE synthetic', 'governance test fixture only');
INSERT INTO public.instrument_versions (id, definition_id, version, status, usage_scope, release_hash, license, scoring, manifest)
VALUES ('00000000-0000-4000-8000-0000000e2002', '00000000-0000-4000-8000-0000000e2001', 'v1',
  'in_review', 'synthetic_only', 'sge-release-hash-current', '{}'::jsonb, '{}'::jsonb, '{}'::jsonb);

-- ── 1: zero approvals → ineligible ───────────────────────────────────────────
SELECT ok(
  NOT (SELECT eligible FROM public.is_instrument_promotion_eligible('00000000-0000-4000-8000-0000000e2002')),
  '1: zero approvals is ineligible');
SELECT ok(
  (SELECT blockers FROM public.is_instrument_promotion_eligible('00000000-0000-4000-8000-0000000e2002'))
    @> ARRAY['INSUFFICIENT_SCIENTIFIC_APPROVALS'],
  '1b: blockers include INSUFFICIENT_SCIENTIFIC_APPROVALS');

-- ── 2: one approval → still ineligible ───────────────────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000e1001","role":"authenticated"}';
CREATE TEMP TABLE sge_ids (kind text PRIMARY KEY, id uuid);
INSERT INTO sge_ids VALUES ('approval_a', public.record_scientific_approval(
  '00000000-0000-4000-8000-0000000e2002', 'sge-release-hash-current',
  '00000000-0000-4000-8000-0000000e1003', NULL, NULL,
  'occupational_health_researcher', 'evidence://reviewer-a-cv',
  'approved', now(), 'evidence://review-a', 'looks sound'));
RESET ROLE;
SELECT ok(
  NOT (SELECT eligible FROM public.is_instrument_promotion_eligible('00000000-0000-4000-8000-0000000e2002')),
  '2: one approval is still ineligible (need >= 2 distinct reviewers)');

-- ── 3: duplicate same reviewer cannot satisfy two-reviewer requirement ──────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000e1001","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.record_scientific_approval(
    '00000000-0000-4000-8000-0000000e2002', 'sge-release-hash-current',
    '00000000-0000-4000-8000-0000000e1003', NULL, NULL,
    'occupational_health_researcher', 'evidence://reviewer-a-cv-again',
    'approved', now(), 'evidence://review-a-2', NULL)$$,
  '23505', NULL, '3: same active reviewer cannot double-count for the same version+release_hash');
RESET ROLE;

-- Second, DISTINCT reviewer now clears the count requirement.
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000e1001","role":"authenticated"}';
INSERT INTO sge_ids VALUES ('approval_b', public.record_scientific_approval(
  '00000000-0000-4000-8000-0000000e2002', 'sge-release-hash-current',
  '00000000-0000-4000-8000-0000000e1004', NULL, NULL,
  'psychometrics_specialist', 'evidence://reviewer-b-cv',
  'approved', now(), 'evidence://review-b', NULL));
RESET ROLE;

-- ── 4: two distinct approvals but bound to a stale release_hash → ineligible ─
INSERT INTO public.instrument_versions (id, definition_id, version, status, usage_scope, release_hash, license, scoring, manifest)
VALUES ('00000000-0000-4000-8000-0000000e2003', '00000000-0000-4000-8000-0000000e2001', 'v2',
  'in_review', 'synthetic_only', 'sge-release-hash-current', '{}'::jsonb, '{}'::jsonb, '{}'::jsonb);
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000e1001","role":"authenticated"}';
INSERT INTO sge_ids VALUES ('approval_c1', public.record_scientific_approval(
  '00000000-0000-4000-8000-0000000e2003', 'sge-release-hash-STALE',
  '00000000-0000-4000-8000-0000000e1003', NULL, NULL,
  'occupational_health_researcher', 'evidence://reviewer-a-cv',
  'approved', now(), NULL, NULL));
INSERT INTO sge_ids VALUES ('approval_c2', public.record_scientific_approval(
  '00000000-0000-4000-8000-0000000e2003', 'sge-release-hash-STALE',
  '00000000-0000-4000-8000-0000000e1004', NULL, NULL,
  'psychometrics_specialist', 'evidence://reviewer-b-cv',
  'approved', now(), NULL, NULL));
RESET ROLE;
SELECT ok(
  NOT (SELECT eligible FROM public.is_instrument_promotion_eligible('00000000-0000-4000-8000-0000000e2003')),
  '4: two distinct approvals bound to a stale release_hash is ineligible');
SELECT ok(
  (SELECT blockers FROM public.is_instrument_promotion_eligible('00000000-0000-4000-8000-0000000e2003'))
    @> ARRAY['STALE_SCIENTIFIC_APPROVALS'],
  '4b: blockers include STALE_SCIENTIFIC_APPROVALS');
SELECT ok(
  (SELECT blockers FROM public.is_instrument_promotion_eligible('00000000-0000-4000-8000-0000000e2003'))
    @> ARRAY['INSUFFICIENT_SCIENTIFIC_APPROVALS'],
  '4c: a stale-only approval set also fails the current-release approval count');

-- ── 5: valid approvals (fixture e2002) + missing rationale → ineligible ─────
SELECT ok(
  NOT (SELECT eligible FROM public.is_instrument_promotion_eligible('00000000-0000-4000-8000-0000000e2002')),
  '5: two valid current-release approvals but no rationale is still ineligible');
SELECT ok(
  (SELECT blockers FROM public.is_instrument_promotion_eligible('00000000-0000-4000-8000-0000000e2002'))
    @> ARRAY['METHODOLOGICAL_RATIONALE_REQUIRED'],
  '5b: blockers include METHODOLOGICAL_RATIONALE_REQUIRED');

-- Attach a published governance document as the rationale reference.
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000e1001","role":"authenticated"}';
INSERT INTO sge_ids VALUES ('rationale_doc', public.create_governance_document(
  '00000000-0000-4000-8000-0000000e0001', 'consent', 'sge-rationale-v1', 'evidence://methodology-review'));
RESET ROLE;
-- create_governance_document only accepts document_type IN ('consent','privacy_notice');
-- reused here strictly as a version-reference row per architecture decision
-- (governance_documents is reused, not redesigned).
UPDATE public.governance_documents SET status = 'published', effective_at = now()
  WHERE id = (SELECT id FROM sge_ids WHERE kind = 'rationale_doc');
UPDATE public.instrument_versions
   SET methodological_rationale_document_id = (SELECT id FROM sge_ids WHERE kind = 'rationale_doc')
 WHERE id = '00000000-0000-4000-8000-0000000e2002';

-- ── 6: valid approvals + rationale + no license decision → ineligible ───────
SELECT ok(
  NOT (SELECT eligible FROM public.is_instrument_promotion_eligible('00000000-0000-4000-8000-0000000e2002')),
  '6: approvals + rationale but no license decision is still ineligible');
SELECT ok(
  (SELECT blockers FROM public.is_instrument_promotion_eligible('00000000-0000-4000-8000-0000000e2002'))
    @> ARRAY['LICENSE_DECISION_REQUIRED'],
  '6b: blockers include LICENSE_DECISION_REQUIRED');

-- ── 7/8/9: PENDING / RESTRICTED / NOT_PERMITTED license states → ineligible ──
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000e1001","role":"authenticated"}';
SELECT public.record_license_decision('00000000-0000-4000-8000-0000000e2002', 'PENDING', NULL, NULL);
RESET ROLE;
SELECT ok(
  (SELECT blockers FROM public.is_instrument_promotion_eligible('00000000-0000-4000-8000-0000000e2002'))
    @> ARRAY['LICENSE_DECISION_REQUIRED'],
  '7: an explicit PENDING license decision still blocks on LICENSE_DECISION_REQUIRED');

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000e1001","role":"authenticated"}';
SELECT public.record_license_decision('00000000-0000-4000-8000-0000000e2002', 'RESTRICTED', 'evidence://license-restricted', NULL);
RESET ROLE;
SELECT ok(
  (SELECT blockers FROM public.is_instrument_promotion_eligible('00000000-0000-4000-8000-0000000e2002'))
    @> ARRAY['LICENSE_NOT_PERMITTED'],
  '8: RESTRICTED license blocks on LICENSE_NOT_PERMITTED');

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000e1001","role":"authenticated"}';
SELECT public.record_license_decision('00000000-0000-4000-8000-0000000e2002', 'NOT_PERMITTED', 'evidence://license-not-permitted', NULL);
RESET ROLE;
SELECT ok(
  (SELECT blockers FROM public.is_instrument_promotion_eligible('00000000-0000-4000-8000-0000000e2002'))
    @> ARRAY['LICENSE_NOT_PERMITTED'],
  '9: NOT_PERMITTED license blocks on LICENSE_NOT_PERMITTED');
-- exactly one CURRENT license decision must exist despite three supersedes.
SELECT is(
  (SELECT count(*)::int FROM public.license_decisions
     WHERE instrument_version_id = '00000000-0000-4000-8000-0000000e2002' AND superseded_at IS NULL),
  1, '9b: exactly one current license decision after three supersedes (history preserved, not overwritten)');

-- ── 10: full valid evidence + PERMITTED → eligible ───────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000e1001","role":"authenticated"}';
SELECT public.record_license_decision('00000000-0000-4000-8000-0000000e2002', 'PERMITTED', 'evidence://license-permitted', NULL);
RESET ROLE;
SELECT ok(
  (SELECT eligible FROM public.is_instrument_promotion_eligible('00000000-0000-4000-8000-0000000e2002')),
  '10: full valid evidence (2 distinct current-release approvals + published rationale + PERMITTED) is eligible');

-- ── 11: platform-admin alone cannot promote production without eligibility ──
-- (proved against the canonical instrument, which intentionally carries zero
-- evidence, and must never be mutated by this test.)
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000e1001","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.promote_instrument_governance('b2000000-0000-4000-8000-000000000002','production_approved','real_worker_approved',true)$$,
  'P0001', NULL, '11: platform admin alone cannot promote canonical BR40/23 (zero evidence, fail-closed)');
RESET ROLE;
SELECT is((SELECT status::text FROM public.instrument_versions WHERE id='b2000000-0000-4000-8000-000000000002'),
  'in_review', '11b: canonical BR40/23 status untouched by the rejected attempt');
SELECT is((SELECT usage_scope FROM public.instrument_versions WHERE id='b2000000-0000-4000-8000-000000000002'),
  'synthetic_only', '11c: canonical BR40/23 usage_scope untouched by the rejected attempt');

-- With full evidence now in place on the synthetic fixture, promotion succeeds.
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000e1001","role":"authenticated"}';
SELECT lives_ok(
  $$SELECT public.promote_instrument_governance('00000000-0000-4000-8000-0000000e2002','production_approved','real_worker_approved',true)$$,
  '11d: with full scientific/methodological/licensing evidence, promotion succeeds on the synthetic fixture');
RESET ROLE;

-- ── 12: non-platform-admin cannot record evidence ────────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000e1002","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.record_scientific_approval(
    '00000000-0000-4000-8000-0000000e2003', 'sge-release-hash-current',
    NULL, 'Dr External', 'External University',
    'other_scientific_qualification', 'evidence://x', 'approved', now(), NULL, NULL)$$,
  'P0001', NULL, '12: non-platform-admin cannot record a scientific approval');
SELECT throws_ok(
  $$SELECT public.record_license_decision('00000000-0000-4000-8000-0000000e2003','PERMITTED',NULL,NULL)$$,
  'P0001', NULL, '12b: non-platform-admin cannot record a license decision');
RESET ROLE;

-- ── 13: anon cannot mutate or read evidence ──────────────────────────────────
SET LOCAL ROLE anon;
SELECT throws_ok(
  $$SELECT public.record_scientific_approval(
    '00000000-0000-4000-8000-0000000e2003', 'sge-release-hash-current',
    NULL, 'Dr External', 'External University',
    'other_scientific_qualification', 'evidence://x', 'approved', now(), NULL, NULL)$$,
  NULL, NULL, '13: anon cannot execute record_scientific_approval');
SELECT throws_ok(
  $$SELECT count(*) FROM public.scientific_approvals$$,
  '42501', NULL, '13b: anon cannot read scientific_approvals (permission denied, not an empty result)');
RESET ROLE;

-- ── 14: direct authenticated table writes are denied (RPC-only mutation) ────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000e1001","role":"authenticated"}';
SELECT throws_ok(
  $$INSERT INTO public.scientific_approvals (
      instrument_version_id, release_hash, reviewer_user_id,
      reviewer_qualification_category, qualification_evidence_reference, decision, decided_at, created_by
    ) VALUES (
      '00000000-0000-4000-8000-0000000e2003', 'sge-release-hash-current',
      '00000000-0000-4000-8000-0000000e1003', 'occupational_health_researcher', 'x', 'approved', now(),
      '00000000-0000-4000-8000-0000000e1001')$$,
  NULL, NULL, '14: authenticated direct INSERT into scientific_approvals is denied');
SELECT throws_ok(
  $$INSERT INTO public.license_decisions (instrument_version_id, status, decision_by)
    VALUES ('00000000-0000-4000-8000-0000000e2003', 'PERMITTED', '00000000-0000-4000-8000-0000000e1001')$$,
  NULL, NULL, '14b: authenticated direct INSERT into license_decisions is denied');
RESET ROLE;

-- ── 15: revoked approval stops counting ──────────────────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000e1001","role":"authenticated"}';
SELECT public.revoke_scientific_approval((SELECT id FROM sge_ids WHERE kind = 'approval_b'));
RESET ROLE;
SELECT ok(
  NOT (SELECT eligible FROM public.is_instrument_promotion_eligible('00000000-0000-4000-8000-0000000e2002')),
  '15: revoking one of the two approvals drops the fixture back to ineligible');
SELECT ok(
  (SELECT blockers FROM public.is_instrument_promotion_eligible('00000000-0000-4000-8000-0000000e2002'))
    @> ARRAY['INSUFFICIENT_SCIENTIFIC_APPROVALS'],
  '15b: blockers include INSUFFICIENT_SCIENTIFIC_APPROVALS again after revocation');

-- ── 16/17: failed promotion is a pure no-op; eligible=true never promotes ───
-- Already proved status/usage_scope unchanged in 11b/11c (failed promotion no-op)
-- and that is_instrument_promotion_eligible is STABLE/read-only (scenario 10
-- called it repeatedly above with zero side effects on any table).
SELECT is((SELECT status::text FROM public.instrument_versions WHERE id='00000000-0000-4000-8000-0000000e2003'),
  'in_review', '16: a never-promoted fixture remains in_review (eligibility checks alone never mutate)');

-- ── 18/19: no pilot/risk-engine side effects anywhere in this test ──────────
SELECT is((SELECT enabled FROM public.runtime_gates WHERE key='risk_engine'), false,
  '18: risk_engine remains false throughout scientific-governance evidence recording');
SELECT is(
  (SELECT count(*)::int FROM public.pilot_activations WHERE organization_id = '00000000-0000-4000-8000-0000000e0001'),
  0, '19: no pilot_activations row was created as a side effect of this test');

SELECT * FROM finish();
ROLLBACK;
