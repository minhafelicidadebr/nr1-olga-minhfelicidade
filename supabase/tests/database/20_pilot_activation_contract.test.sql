BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(30);

-- ── Fixtures: two synthetic-classified orgs, one requester (owner), one DPO ──
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-0000000e1001', 'pilot-owner-a@test.invalid'),
  ('00000000-0000-4000-8000-0000000e1002', 'pilot-dpo-a@test.invalid'),
  ('00000000-0000-4000-8000-0000000e1003', 'pilot-owner-b@test.invalid'),
  ('00000000-0000-4000-8000-0000000e1004', 'pilot-manager-a@test.invalid');
INSERT INTO public.organizations (id, name) VALUES
  ('00000000-0000-4000-8000-0000000e0001', 'PXL Org A synthetic'),
  ('00000000-0000-4000-8000-0000000e0002', 'PXL Org B synthetic');
INSERT INTO public.profiles (id, organization_id) VALUES
  ('00000000-0000-4000-8000-0000000e1001', '00000000-0000-4000-8000-0000000e0001'),
  ('00000000-0000-4000-8000-0000000e1002', '00000000-0000-4000-8000-0000000e0001'),
  ('00000000-0000-4000-8000-0000000e1003', '00000000-0000-4000-8000-0000000e0002'),
  ('00000000-0000-4000-8000-0000000e1004', '00000000-0000-4000-8000-0000000e0001')
ON CONFLICT (id) DO UPDATE SET organization_id = EXCLUDED.organization_id;
INSERT INTO public.user_roles (user_id, organization_id, role) VALUES
  ('00000000-0000-4000-8000-0000000e1001','00000000-0000-4000-8000-0000000e0001','owner'),
  ('00000000-0000-4000-8000-0000000e1002','00000000-0000-4000-8000-0000000e0001','dpo'),
  ('00000000-0000-4000-8000-0000000e1003','00000000-0000-4000-8000-0000000e0002','owner'),
  ('00000000-0000-4000-8000-0000000e1004','00000000-0000-4000-8000-0000000e0001','manager')
ON CONFLICT DO NOTHING;
INSERT INTO public.cycles (id, organization_id, name, instrument, status, instrument_version_id, data_classification)
VALUES ('00000000-0000-4000-8000-0000000e3001','00000000-0000-4000-8000-0000000e0001',
  'PXL pilot cycle A','copsoq_short','open','b2000000-0000-4000-8000-000000000002','unclassified');

-- ── request_pilot_activation ──────────────────────────────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000e1004","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.request_pilot_activation('00000000-0000-4000-8000-0000000e3001','v1','v1')$$,
  'P0001', NULL, 'manager cannot request pilot activation (owner/admin only)');

SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000e1001","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.request_pilot_activation('00000000-0000-4000-8000-0000000e3001','','v1')$$,
  'P0001', NULL, 'empty consent version is rejected');

CREATE TEMP TABLE pxl_ids (kind text PRIMARY KEY, id uuid);
INSERT INTO pxl_ids VALUES ('activation', public.request_pilot_activation(
  '00000000-0000-4000-8000-0000000e3001', 'real-pilot-consent-v1', 'real-pilot-privacy-v1'));
SELECT isnt((SELECT id FROM pxl_ids WHERE kind='activation'), NULL::uuid, 'owner can request pilot activation');
SELECT is((SELECT status FROM public.pilot_activations WHERE id=(SELECT id FROM pxl_ids WHERE kind='activation')),
  'requested', 'new activation starts in requested status');

SELECT throws_ok(
  $$SELECT public.request_pilot_activation('00000000-0000-4000-8000-0000000e3001','v2','v2')$$,
  'P0001', NULL, 'a cycle cannot have two competing activation requests');

-- ── approve_pilot_activation: role gate ───────────────────────────────────────
SELECT throws_ok(format(
  $$SELECT public.approve_pilot_activation('%s','{"reviewed":"privacy-checklist-v1"}')$$,
  (SELECT id FROM pxl_ids WHERE kind='activation')),
  'P0001', NULL, 'owner alone cannot approve; dpo role is required');

RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000e1002","role":"authenticated"}';
SELECT throws_ok(format(
  $$SELECT public.approve_pilot_activation('%s','{}')$$, (SELECT id FROM pxl_ids WHERE kind='activation')),
  'P0001', NULL, 'approval requires non-empty evidence');
SELECT public.approve_pilot_activation(
  (SELECT id FROM pxl_ids WHERE kind='activation'), '{"reviewed":"privacy-checklist-v1"}'::jsonb);
SELECT is((SELECT status FROM public.pilot_activations WHERE id=(SELECT id FROM pxl_ids WHERE kind='activation')),
  'approved', 'dpo approval transitions activation to approved');
SELECT is((SELECT approver_role FROM public.pilot_activations WHERE id=(SELECT id FROM pxl_ids WHERE kind='activation')),
  'dpo', 'approver_role is recorded as dpo');
SELECT throws_ok(format(
  $$SELECT public.approve_pilot_activation('%s','{"x":1}')$$, (SELECT id FROM pxl_ids WHERE kind='activation')),
  'P0001', NULL, 'an already-approved activation cannot be re-approved');

-- ── activate_pilot: instrument governance gate ────────────────────────────────
RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000e1001","role":"authenticated"}';
SELECT throws_ok(format(
  $$SELECT public.activate_pilot('%s')$$, (SELECT id FROM pxl_ids WHERE kind='activation')),
  'P0001', NULL, 'activation blocked without a retention policy attached');

RESET ROLE;
-- Attach a retention policy directly (as postgres, bypassing RLS is fine for fixture setup).
INSERT INTO public.retention_policies (id, organization_id, policy_version, retention_period, legal_basis, created_by)
VALUES ('00000000-0000-4000-8000-0000000e4001','00000000-0000-4000-8000-0000000e0001',
  'pilot-retention-v1', interval '365 days', 'consentimento do titular e obrigacao legal NR-1',
  '00000000-0000-4000-8000-0000000e1001');
UPDATE public.pilot_activations SET retention_policy_id = '00000000-0000-4000-8000-0000000e4001'
  WHERE id = (SELECT id FROM pxl_ids WHERE kind='activation');

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000e1001","role":"authenticated"}';
SELECT throws_ok(format(
  $$SELECT public.activate_pilot('%s')$$, (SELECT id FROM pxl_ids WHERE kind='activation')),
  'P0001', NULL, 'activation blocked while instrument remains in_review/synthetic_only');

RESET ROLE;
-- Promote the canonical instrument version to production_approved/real_worker_approved
-- ONLY for this static test fixture, never touching migration-owned defaults elsewhere.
UPDATE public.instrument_versions
   SET status = 'production_approved', usage_scope = 'real_worker_approved'
 WHERE id = 'b2000000-0000-4000-8000-000000000002';

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000e1001","role":"authenticated"}';
SELECT public.activate_pilot((SELECT id FROM pxl_ids WHERE kind='activation'));
SELECT is((SELECT status FROM public.pilot_activations WHERE id=(SELECT id FROM pxl_ids WHERE kind='activation')),
  'activated', 'activation succeeds once approved + retention policy + governed instrument align');
SELECT is((SELECT data_classification FROM public.cycles WHERE id='00000000-0000-4000-8000-0000000e3001'),
  'real_worker', 'activate_pilot flips only the targeted cycle to real_worker');
SELECT throws_ok(format(
  $$SELECT public.activate_pilot('%s')$$, (SELECT id FROM pxl_ids WHERE kind='activation')),
  'P0001', NULL, 'an already-activated contract cannot be re-activated');

-- ── Cross-tenant isolation on the activation contract itself ─────────────────
RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000e1003","role":"authenticated"}';
SELECT is((SELECT count(*)::int FROM public.pilot_activations), 0, 'other tenant cannot read the activation contract');
SELECT throws_ok(format(
  $$SELECT public.approve_pilot_activation('%s','{"x":1}')$$, (SELECT id FROM pxl_ids WHERE kind='activation')),
  'P0001', NULL, 'other tenant cannot approve a foreign activation');
SELECT throws_ok(format(
  $$SELECT public.revoke_pilot_activation('%s','not mine')$$, (SELECT id FROM pxl_ids WHERE kind='activation')),
  'P0001', NULL, 'other tenant cannot revoke a foreign activation');

-- ── submit_real_pilot_response: doubly-enforced gate ─────────────────────────
-- Submission RPCs are token-authenticated, not auth.uid()-authenticated
-- (respondents are not logged in), matching submit_canonical_response's own
-- convention in test 18: called as the default session role, no
-- SET LOCAL ROLE authenticated wrapper.
RESET ROLE;
INSERT INTO public.invitations (id, organization_id, cycle_id, token, max_uses)
VALUES ('00000000-0000-4000-8000-0000000e5001','00000000-0000-4000-8000-0000000e0001',
  '00000000-0000-4000-8000-0000000e3001','pxl-real-pilot-token',20);
CREATE TEMP TABLE pxl_payload AS
  SELECT jsonb_object_agg(item_id, 0) AS payload
  FROM public.instrument_items WHERE version_id = 'b2000000-0000-4000-8000-000000000002';

SELECT isnt(public.submit_real_pilot_response('pxl-real-pilot-token',(SELECT payload FROM pxl_payload),
  true,'real-pilot-consent-v1',now(),'real-pilot-privacy-v1','00000000-0000-4000-8000-0000000e6001'),
  NULL::uuid, 'activated real-worker cycle accepts a governed real-pilot submission');
SELECT is((SELECT collection_context FROM public.responses
  WHERE cycle_id='00000000-0000-4000-8000-0000000e3001'), 'real_worker',
  'real-pilot response is tagged collection_context=real_worker, not synthetic');

SELECT throws_ok(
  $$SELECT public.submit_real_pilot_response('pxl-real-pilot-token','{}'::jsonb,
    true,'wrong-consent-version',now(),'real-pilot-privacy-v1','00000000-0000-4000-8000-0000000e6002')$$,
  'P0001', NULL, 'wrong consent version is rejected even on an activated cycle');

-- Revert classification to prove the second gate (activation row) is checked independently.
UPDATE public.cycles SET data_classification = 'unclassified' WHERE id = '00000000-0000-4000-8000-0000000e3001';
SELECT throws_ok(
  $$SELECT public.submit_real_pilot_response('pxl-real-pilot-token',(SELECT payload FROM pxl_payload),
    true,'real-pilot-consent-v1',now(),'real-pilot-privacy-v1','00000000-0000-4000-8000-0000000e6003')$$,
  'P0001', NULL, 'classification alone is not sufficient: reverting it blocks new submissions');
UPDATE public.cycles SET data_classification = 'real_worker' WHERE id = '00000000-0000-4000-8000-0000000e3001';

-- ── revoke_pilot_activation reverses classification ──────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000e1002","role":"authenticated"}';
SELECT throws_ok(format(
  $$SELECT public.revoke_pilot_activation('%s','')$$, (SELECT id FROM pxl_ids WHERE kind='activation')),
  'P0001', NULL, 'revocation requires a non-empty reason');
SELECT public.revoke_pilot_activation((SELECT id FROM pxl_ids WHERE kind='activation'), 'pilot suspended for review');
SELECT is((SELECT status FROM public.pilot_activations WHERE id=(SELECT id FROM pxl_ids WHERE kind='activation')),
  'revoked', 'dpo can revoke an activated contract');
RESET ROLE;
SELECT is((SELECT data_classification FROM public.cycles WHERE id='00000000-0000-4000-8000-0000000e3001'),
  'unclassified', 'revocation reverts the cycle classification, closing real-worker collection');

-- Submission is token-authenticated; no role switch needed, matching the
-- convention above and test 18's own calls to submit_canonical_response.
SELECT throws_ok(
  $$SELECT public.submit_real_pilot_response('pxl-real-pilot-token',
    (SELECT payload FROM pxl_payload),
    true,'real-pilot-consent-v1',now(),'real-pilot-privacy-v1','00000000-0000-4000-8000-0000000e6005')$$,
  'P0001', NULL, 'submissions are blocked immediately after revocation');

-- ── Regression: synthetic path is untouched by this migration ────────────────
SELECT ok(has_function_privilege('anon','public.submit_canonical_response(text,jsonb,boolean,text,timestamptz,text,uuid)','EXECUTE'),
  'submit_canonical_response remains callable by anon (unmodified by this wave)');
SELECT ok(NOT has_table_privilege('anon','public.pilot_activations','SELECT,INSERT,UPDATE,DELETE'),
  'anon has no direct access to the pilot activation contract');
SELECT ok(NOT has_table_privilege('authenticated','public.pilot_activations','INSERT,UPDATE,DELETE'),
  'authenticated has no direct DML on the pilot activation contract (RPC-mediated only)');
SELECT is((SELECT enabled FROM public.runtime_gates WHERE key='risk_engine'), false,
  'risk_engine remains disabled after pilot activation contract lands');

SELECT * FROM finish();
ROLLBACK;
