BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(16);

-- ── Fixtures ──────────────────────────────────────────────────────────────────
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-0000000b1001', 'runtime-owner-a@test.invalid'),
  ('00000000-0000-4000-8000-0000000b1002', 'runtime-dpo-a@test.invalid');
INSERT INTO public.organizations (id, name) VALUES
  ('00000000-0000-4000-8000-0000000b0001', 'RTS Org A synthetic');
INSERT INTO public.profiles (id, organization_id) VALUES
  ('00000000-0000-4000-8000-0000000b1001', '00000000-0000-4000-8000-0000000b0001'),
  ('00000000-0000-4000-8000-0000000b1002', '00000000-0000-4000-8000-0000000b0001')
ON CONFLICT (id) DO UPDATE SET organization_id = EXCLUDED.organization_id;
INSERT INTO public.user_roles (user_id, organization_id, role) VALUES
  ('00000000-0000-4000-8000-0000000b1001','00000000-0000-4000-8000-0000000b0001','owner'),
  ('00000000-0000-4000-8000-0000000b1002','00000000-0000-4000-8000-0000000b0001','dpo')
ON CONFLICT DO NOTHING;

-- Cycle 1: pure synthetic, no instrument bound, no activation -> DEMO_SYNTHETIC
INSERT INTO public.cycles (id, organization_id, name, instrument, status, data_classification)
VALUES ('00000000-0000-4000-8000-0000000b3001','00000000-0000-4000-8000-0000000b0001',
  'RTS demo cycle','copsoq_short','open','synthetic');

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000b1001","role":"authenticated"}';

SELECT results_eq(
  $$SELECT runtime_state FROM public.get_pilot_runtime_state('00000000-0000-4000-8000-0000000b3001')$$,
  $$VALUES ('DEMO_SYNTHETIC'::text)$$,
  'synthetic cycle with no activation resolves to DEMO_SYNTHETIC');
SELECT is(
  (SELECT array_length(blocking_reasons, 1) FROM public.get_pilot_runtime_state('00000000-0000-4000-8000-0000000b3001')),
  NULL::int,
  'DEMO_SYNTHETIC reports zero blocking reasons');

RESET ROLE;
-- Cycle 2: unclassified/real intent but no activation requested yet -> PILOT_PREPARATION
INSERT INTO public.cycles (id, organization_id, name, instrument, status, data_classification,
  instrument_version_id)
VALUES ('00000000-0000-4000-8000-0000000b3002','00000000-0000-4000-8000-0000000b0001',
  'RTS prep cycle','copsoq_short','open','unclassified','b2000000-0000-4000-8000-000000000002');

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000b1001","role":"authenticated"}';
SELECT results_eq(
  $$SELECT runtime_state FROM public.get_pilot_runtime_state('00000000-0000-4000-8000-0000000b3002')$$,
  $$VALUES ('PILOT_PREPARATION'::text)$$,
  'unclassified cycle with no activation resolves to PILOT_PREPARATION');
SELECT ok(
  (SELECT 'ACTIVATION_REQUIRED' = ANY(blocking_reasons)
     FROM public.get_pilot_runtime_state('00000000-0000-4000-8000-0000000b3002')),
  'PILOT_PREPARATION reports ACTIVATION_REQUIRED among blockers');

-- Request activation -> PILOT_REQUESTED
CREATE TEMP TABLE rts_ids (kind text PRIMARY KEY, id uuid);
INSERT INTO rts_ids VALUES ('activation', public.request_pilot_activation(
  '00000000-0000-4000-8000-0000000b3002', 'rts-consent-v1', 'rts-privacy-v1'));
SELECT results_eq(
  $$SELECT runtime_state FROM public.get_pilot_runtime_state('00000000-0000-4000-8000-0000000b3002')$$,
  $$VALUES ('PILOT_REQUESTED'::text)$$,
  'requested activation resolves to PILOT_REQUESTED');
SELECT ok(
  (SELECT 'DPO_APPROVAL_REQUIRED' = ANY(blocking_reasons)
     FROM public.get_pilot_runtime_state('00000000-0000-4000-8000-0000000b3002')),
  'PILOT_REQUESTED reports DPO_APPROVAL_REQUIRED among blockers');
RESET ROLE;

-- Approve (dpo role) but prerequisites incomplete -> PILOT_APPROVED
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000b1002","role":"authenticated"}';
SELECT public.approve_pilot_activation((SELECT id FROM rts_ids WHERE kind='activation'), '{"note":"ok"}'::jsonb);
RESET ROLE;

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000b1001","role":"authenticated"}';
SELECT results_eq(
  $$SELECT runtime_state FROM public.get_pilot_runtime_state('00000000-0000-4000-8000-0000000b3002')$$,
  $$VALUES ('PILOT_APPROVED'::text)$$,
  'approved but incomplete prerequisites resolves to PILOT_APPROVED');
SELECT ok(
  (SELECT 'RETENTION_POLICY_REQUIRED' = ANY(blocking_reasons)
     FROM public.get_pilot_runtime_state('00000000-0000-4000-8000-0000000b3002')),
  'PILOT_APPROVED reports RETENTION_POLICY_REQUIRED among blockers');
SELECT ok(
  (SELECT 'INSTRUMENT_NOT_PRODUCTION_APPROVED' = ANY(blocking_reasons)
     FROM public.get_pilot_runtime_state('00000000-0000-4000-8000-0000000b3002')),
  'PILOT_APPROVED reports INSTRUMENT_NOT_PRODUCTION_APPROVED while instrument is in_review');
RESET ROLE;

-- Satisfy prerequisites -> PILOT_READY (still no collection)
INSERT INTO rts_ids VALUES ('policy', public.create_retention_policy(
  '00000000-0000-4000-8000-0000000b0001', 'rts-policy-v1', interval '365 days', 'consentimento'));
UPDATE public.pilot_activations SET retention_policy_id = (SELECT id FROM rts_ids WHERE kind='policy')
  WHERE id = (SELECT id FROM rts_ids WHERE kind='activation');
UPDATE public.instrument_versions SET status='production_approved', usage_scope='real_worker_approved'
  WHERE id = 'b2000000-0000-4000-8000-000000000002';

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000b1001","role":"authenticated"}';
SELECT results_eq(
  $$SELECT runtime_state FROM public.get_pilot_runtime_state('00000000-0000-4000-8000-0000000b3002')$$,
  $$VALUES ('PILOT_READY'::text)$$,
  'approved + retention + governed instrument resolves to PILOT_READY');
-- PILOT_READY means every governance prerequisite is satisfied but
-- collection is still NOT active (activate_pilot has not been called yet).
-- ACTIVATION_REQUIRED is therefore the one correct remaining blocker here.
SELECT results_eq(
  $$SELECT blocking_reasons FROM public.get_pilot_runtime_state('00000000-0000-4000-8000-0000000b3002')$$,
  $$VALUES (ARRAY['ACTIVATION_REQUIRED']::text[])$$,
  'PILOT_READY reports only ACTIVATION_REQUIRED (collection not yet active)');

-- Activate -> PILOT_ACTIVE
SELECT public.activate_pilot((SELECT id FROM rts_ids WHERE kind='activation'));
SELECT results_eq(
  $$SELECT runtime_state FROM public.get_pilot_runtime_state('00000000-0000-4000-8000-0000000b3002')$$,
  $$VALUES ('PILOT_ACTIVE'::text)$$,
  'activated contract resolves to PILOT_ACTIVE');
SELECT is(
  (SELECT response_count FROM public.get_pilot_runtime_state('00000000-0000-4000-8000-0000000b3002')),
  0,
  'PILOT_ACTIVE reports zero responses on a freshly activated cycle (no real data introduced)');

-- Revoke -> PILOT_REVOKED
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000b1002","role":"authenticated"}';
SELECT public.revoke_pilot_activation((SELECT id FROM rts_ids WHERE kind='activation'), 'encerrado para teste');
RESET ROLE;

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000b1001","role":"authenticated"}';
SELECT results_eq(
  $$SELECT runtime_state FROM public.get_pilot_runtime_state('00000000-0000-4000-8000-0000000b3002')$$,
  $$VALUES ('PILOT_REVOKED'::text)$$,
  'revoked contract resolves to PILOT_REVOKED');

-- Closed synthetic cycle with no activation -> PILOT_CLOSED
INSERT INTO public.cycles (id, organization_id, name, instrument, status, data_classification)
VALUES ('00000000-0000-4000-8000-0000000b3003','00000000-0000-4000-8000-0000000b0001',
  'RTS closed cycle','copsoq_short','archived','synthetic');
SELECT results_eq(
  $$SELECT runtime_state FROM public.get_pilot_runtime_state('00000000-0000-4000-8000-0000000b3003')$$,
  $$VALUES ('PILOT_CLOSED'::text)$$,
  'archived cycle with no activated contract resolves to PILOT_CLOSED');
RESET ROLE;

-- Cross-tenant: cycle from another org is not visible (forbidden, not leaked)
INSERT INTO public.organizations (id, name) VALUES ('00000000-0000-4000-8000-0000000b0002','RTS Org B synthetic');
INSERT INTO public.cycles (id, organization_id, name, instrument, status, data_classification)
VALUES ('00000000-0000-4000-8000-0000000b3009','00000000-0000-4000-8000-0000000b0002',
  'RTS foreign cycle','copsoq_short','open','synthetic');
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000b1001","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT * FROM public.get_pilot_runtime_state('00000000-0000-4000-8000-0000000b3009')$$,
  'P0001', NULL, 'other tenant cycle is not readable (forbidden_or_not_found)');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
