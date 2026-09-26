BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(22);

-- ── Fixtures ──────────────────────────────────────────────────────────────────
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-0000000c1001', 'prep-owner-a@test.invalid'),
  ('00000000-0000-4000-8000-0000000c1002', 'prep-dpo-a@test.invalid'),
  ('00000000-0000-4000-8000-0000000c1003', 'prep-manager-a@test.invalid');
INSERT INTO public.organizations (id, name) VALUES
  ('00000000-0000-4000-8000-0000000c0001', 'PREP Org A synthetic');
INSERT INTO public.profiles (id, organization_id) VALUES
  ('00000000-0000-4000-8000-0000000c1001', '00000000-0000-4000-8000-0000000c0001'),
  ('00000000-0000-4000-8000-0000000c1002', '00000000-0000-4000-8000-0000000c0001'),
  ('00000000-0000-4000-8000-0000000c1003', '00000000-0000-4000-8000-0000000c0001')
ON CONFLICT (id) DO UPDATE SET organization_id = EXCLUDED.organization_id;
INSERT INTO public.user_roles (user_id, organization_id, role) VALUES
  ('00000000-0000-4000-8000-0000000c1001','00000000-0000-4000-8000-0000000c0001','owner'),
  ('00000000-0000-4000-8000-0000000c1002','00000000-0000-4000-8000-0000000c0001','dpo'),
  ('00000000-0000-4000-8000-0000000c1003','00000000-0000-4000-8000-0000000c0001','manager')
ON CONFLICT DO NOTHING;
INSERT INTO public.cycles (id, organization_id, name, instrument, status, instrument_version_id, data_classification)
VALUES ('00000000-0000-4000-8000-0000000c3001','00000000-0000-4000-8000-0000000c0001',
  'PREP cycle A','copsoq_short','open','b2000000-0000-4000-8000-000000000002','unclassified');

-- ── governance_documents: role gate + lifecycle ──────────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000c1003","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.create_governance_document('00000000-0000-4000-8000-0000000c0001','consent','v1','')$$,
  'P0001', NULL, 'manager cannot create a governance document (owner/admin/dpo only)');

SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000c1001","role":"authenticated"}';
CREATE TEMP TABLE prep_ids (kind text PRIMARY KEY, id uuid);
INSERT INTO prep_ids VALUES ('consent_doc', public.create_governance_document(
  '00000000-0000-4000-8000-0000000c0001', 'consent', 'prep-consent-v1', 'evidence://consent-review'));
SELECT is((SELECT status FROM public.governance_documents WHERE id=(SELECT id FROM prep_ids WHERE kind='consent_doc')),
  'draft', 'a new governance document starts in draft status (scenario D: not usable until published)');

SELECT throws_ok(
  $$SELECT public.publish_governance_document('00000000-0000-4000-8000-0000000c1001'::uuid)$$,
  'P0001', NULL, 'publishing a nonexistent document id fails closed');

SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000c1003","role":"authenticated"}';
SELECT throws_ok(
  format($$SELECT public.publish_governance_document('%s')$$, (SELECT id FROM prep_ids WHERE kind='consent_doc')),
  'P0001', NULL, 'manager cannot publish a governance document');

SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000c1002","role":"authenticated"}';
SELECT public.publish_governance_document((SELECT id FROM prep_ids WHERE kind='consent_doc'));
SELECT is((SELECT status FROM public.governance_documents WHERE id=(SELECT id FROM prep_ids WHERE kind='consent_doc')),
  'published', 'dpo can publish a draft governance document');
SELECT throws_ok(
  format($$SELECT public.publish_governance_document('%s')$$, (SELECT id FROM prep_ids WHERE kind='consent_doc')),
  'P0001', NULL, 'an already-published document cannot be re-published');
RESET ROLE;

INSERT INTO prep_ids VALUES ('privacy_doc', public.create_governance_document(
  '00000000-0000-4000-8000-0000000c0001', 'privacy_notice', 'prep-privacy-v1', 'evidence://privacy-review'));
UPDATE public.governance_documents SET status='published', effective_at=now()
  WHERE id = (SELECT id FROM prep_ids WHERE kind='privacy_doc');

-- ── promote_instrument_governance: platform-level gate, confirm gate, metadata-only ──
-- instrument_versions/instrument_definitions have no organization_id and are
-- shared across every tenant; promotion must require platform_admins
-- membership (is_platform_admin), NOT a tenant owner/admin/dpo role. A DPO
-- who is only privileged inside their own organization must NOT be able to
-- promote a platform-shared instrument that every other tenant's real-worker
-- eligibility also depends on.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-0000000c1004', 'prep-platform-admin@test.invalid');
INSERT INTO public.profiles (id, organization_id) VALUES
  ('00000000-0000-4000-8000-0000000c1004', '00000000-0000-4000-8000-0000000c0001')
ON CONFLICT (id) DO UPDATE SET organization_id = EXCLUDED.organization_id;
INSERT INTO public.platform_admins (user_id, note) VALUES
  ('00000000-0000-4000-8000-0000000c1004', 'PREP platform admin fixture');

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000c1003","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.promote_instrument_governance('b2000000-0000-4000-8000-000000000002','production_approved','real_worker_approved',true)$$,
  'P0001', NULL, 'manager cannot promote instrument governance (scenario H: unauthorized role)');

SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000c1002","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.promote_instrument_governance('b2000000-0000-4000-8000-000000000002','production_approved','real_worker_approved',true)$$,
  'P0001', NULL, 'a tenant DPO (not a platform admin) cannot promote a platform-shared instrument');
SELECT throws_ok(
  $$SELECT public.promote_instrument_governance('b2000000-0000-4000-8000-000000000002','production_approved','real_worker_approved',false)$$,
  'P0001', NULL, 'promotion requires explicit confirmation');
SELECT throws_ok(
  $$SELECT public.promote_instrument_governance('b2000000-0000-4000-8000-000000000002','absolutely_approved','real_worker_approved',true)$$,
  'P0001', NULL, 'an invalid target status is rejected');

RESET ROLE;
-- Baseline: canonical instrument remains in_review/synthetic_only before promotion
-- (scenario C: readiness stays blocked until this changes).
SELECT is((SELECT status::text FROM public.instrument_versions WHERE id='b2000000-0000-4000-8000-000000000002'),
  'in_review', 'canonical instrument starts in_review (scenario C precondition)');

-- Scientific-governance fail-closed gate (WAVE 31B): a platform admin alone
-- is no longer sufficient to promote to production/real-worker use. With
-- zero scientific approvals, no methodological rationale, and no license
-- decision on record, promotion must be rejected and the row left untouched.
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000c1004","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.promote_instrument_governance('b2000000-0000-4000-8000-000000000002','production_approved','real_worker_approved',true)$$,
  'P0001', NULL, 'a platform admin alone cannot promote with zero scientific/methodological/licensing evidence (fail-closed)');
RESET ROLE;
SELECT is((SELECT status::text FROM public.instrument_versions WHERE id='b2000000-0000-4000-8000-000000000002'),
  'in_review', 'rejected promotion leaves status unchanged (no partial mutation)');
SELECT is((SELECT usage_scope FROM public.instrument_versions WHERE id='b2000000-0000-4000-8000-000000000002'),
  'synthetic_only', 'rejected promotion leaves usage_scope unchanged (no partial mutation)');
-- Regression: the rejected attempt never touches scientific content either.
SELECT is((SELECT release_hash FROM public.instrument_versions WHERE id='b2000000-0000-4000-8000-000000000002'),
  '6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97',
  'rejected promotion does not alter the COPSOQ source-lock hash (no methodology change)');
SELECT is((SELECT count(*)::int FROM public.instrument_items WHERE version_id='b2000000-0000-4000-8000-000000000002'),
  40, 'rejected promotion does not alter the 40-item registry (no scoring change)');

-- ── Full preparation chain still resolves to PILOT_APPROVED, not PILOT_READY ─
-- Instrument governance now fails closed (WAVE 31B), so even with retention
-- policy + DPO approval in place, the canonical instrument's continued
-- in_review/synthetic_only state keeps this short of PILOT_READY.
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000c1001","role":"authenticated"}';
INSERT INTO prep_ids VALUES ('activation', public.request_pilot_activation(
  '00000000-0000-4000-8000-0000000c3001', 'prep-consent-v1', 'prep-privacy-v1'));
RESET ROLE;

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000c1002","role":"authenticated"}';
SELECT public.approve_pilot_activation((SELECT id FROM prep_ids WHERE kind='activation'), '{"note":"ok"}'::jsonb);
RESET ROLE;

INSERT INTO prep_ids VALUES ('policy', public.create_retention_policy(
  '00000000-0000-4000-8000-0000000c0001', 'prep-policy-v1', interval '365 days', 'consentimento'));
UPDATE public.pilot_activations SET retention_policy_id = (SELECT id FROM prep_ids WHERE kind='policy')
  WHERE id = (SELECT id FROM prep_ids WHERE kind='activation');

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000c1001","role":"authenticated"}';
SELECT results_eq(
  $$SELECT runtime_state FROM public.get_pilot_runtime_state('00000000-0000-4000-8000-0000000c3001')$$,
  $$VALUES ('PILOT_APPROVED'::text)$$,
  'scenario F (WAVE 31B): approved + retention, but instrument governance fail-closed keeps this at PILOT_APPROVED, not PILOT_READY');
-- scenario G: without a scientifically-governed instrument, collection is
-- blocked on both the instrument gate and explicit activation.
SELECT results_eq(
  $$SELECT blocking_reasons FROM public.get_pilot_runtime_state('00000000-0000-4000-8000-0000000c3001')$$,
  $$VALUES (ARRAY['INSTRUMENT_NOT_PRODUCTION_APPROVED','INSTRUMENT_NOT_REAL_WORKER_APPROVED','ACTIVATION_REQUIRED']::text[])$$,
  'scenario G (WAVE 31B): PILOT_APPROVED reports the instrument governance blockers plus pending activation');
-- scenario I: get_pilot_runtime_state's declared return shape has no column
-- that could carry individual response content (answers, tokens, identity).
SELECT is(
  (SELECT count(*)::int FROM information_schema.columns
     WHERE table_schema='public' AND table_name='get_pilot_runtime_state'),
  0,
  'scenario I: get_pilot_runtime_state is a function, not a table (sanity: no column-level leak surface)');
SELECT ok(
  NOT (
    (SELECT pg_get_function_result('public.get_pilot_runtime_state(uuid)'::regprocedure)) ILIKE '%answers%'
    OR (SELECT pg_get_function_result('public.get_pilot_runtime_state(uuid)'::regprocedure)) ILIKE '%response_id%'
  ),
  'scenario I: declared return shape contains no individual-response columns');
SELECT is(
  (SELECT response_count FROM public.get_pilot_runtime_state('00000000-0000-4000-8000-0000000c3001')),
  0, 'scenario I: runtime state exposes only a count, zero real responses exist');
RESET ROLE;
-- scenario J: risk_engine remains false throughout this entire preparation chain
SELECT is((SELECT enabled FROM public.runtime_gates WHERE key='risk_engine'), false,
  'scenario J: risk_engine remains false after full pilot preparation');

SELECT * FROM finish();
ROLLBACK;
