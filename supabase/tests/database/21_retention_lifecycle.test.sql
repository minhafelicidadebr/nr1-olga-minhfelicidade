BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(23);

-- ── Fixtures ──────────────────────────────────────────────────────────────────
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-0000000a1001', 'retention-owner-a@test.invalid'),
  ('00000000-0000-4000-8000-0000000a1002', 'retention-owner-b@test.invalid'),
  ('00000000-0000-4000-8000-0000000a1003', 'retention-manager-a@test.invalid');
INSERT INTO public.organizations (id, name) VALUES
  ('00000000-0000-4000-8000-0000000a0001', 'RXL Org A synthetic'),
  ('00000000-0000-4000-8000-0000000a0002', 'RXL Org B synthetic');
INSERT INTO public.profiles (id, organization_id) VALUES
  ('00000000-0000-4000-8000-0000000a1001', '00000000-0000-4000-8000-0000000a0001'),
  ('00000000-0000-4000-8000-0000000a1002', '00000000-0000-4000-8000-0000000a0002'),
  ('00000000-0000-4000-8000-0000000a1003', '00000000-0000-4000-8000-0000000a0001')
ON CONFLICT (id) DO UPDATE SET organization_id = EXCLUDED.organization_id;
INSERT INTO public.user_roles (user_id, organization_id, role) VALUES
  ('00000000-0000-4000-8000-0000000a1001','00000000-0000-4000-8000-0000000a0001','owner'),
  ('00000000-0000-4000-8000-0000000a1002','00000000-0000-4000-8000-0000000a0002','owner'),
  ('00000000-0000-4000-8000-0000000a1003','00000000-0000-4000-8000-0000000a0001','manager')
ON CONFLICT DO NOTHING;
INSERT INTO public.cycles (id, organization_id, name, instrument, status, data_classification)
VALUES ('00000000-0000-4000-8000-0000000a3001','00000000-0000-4000-8000-0000000a0001',
  'RXL cycle A','copsoq_short','closed','synthetic');

-- Three response rows: one overdue+no-hold (purgeable), one overdue+legal_hold
-- (must survive), one not-yet-due (must survive).
INSERT INTO public.responses (id, cycle_id, answers, retention_until, legal_hold)
VALUES
  ('00000000-0000-4000-8000-0000000a7001','00000000-0000-4000-8000-0000000a3001','{"1A":1}'::jsonb, now() - interval '1 day', false),
  ('00000000-0000-4000-8000-0000000a7002','00000000-0000-4000-8000-0000000a3001','{"1A":2}'::jsonb, now() - interval '1 day', true),
  ('00000000-0000-4000-8000-0000000a7003','00000000-0000-4000-8000-0000000a3001','{"1A":3}'::jsonb, now() + interval '365 days', false);

-- ── create_retention_policy: role gate ────────────────────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a1003","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.create_retention_policy('00000000-0000-4000-8000-0000000a0001','v1',interval '365 days','NR-1')$$,
  'P0001', NULL, 'manager cannot create a retention policy (owner/admin/dpo only)');

SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a1001","role":"authenticated"}';
CREATE TEMP TABLE rxl_ids (kind text PRIMARY KEY, id uuid);
INSERT INTO rxl_ids VALUES ('policy', public.create_retention_policy(
  '00000000-0000-4000-8000-0000000a0001', 'rxl-policy-v1', interval '365 days',
  'consentimento do titular e obrigacao legal NR-1'));
SELECT isnt((SELECT id FROM rxl_ids WHERE kind='policy'), NULL::uuid, 'owner can create a retention policy');

-- ── preview_retention_purge: read-only, correct scope ────────────────────────
SELECT results_eq(
  $$SELECT response_id FROM public.preview_retention_purge('00000000-0000-4000-8000-0000000a0001') ORDER BY response_id$$,
  $$VALUES ('00000000-0000-4000-8000-0000000a7001'::uuid)$$,
  'preview lists only the overdue, non-held response');
-- responses has no direct client SELECT (anti-correlation RLS deny-all);
-- read it as the reset (superuser) role, matching test 19's established
-- pattern for risk_scores.
RESET ROLE;
SELECT is((SELECT deletion_status FROM public.responses WHERE id='00000000-0000-4000-8000-0000000a7001'),
  'active', 'preview performs no mutation');

RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a1002","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.preview_retention_purge('00000000-0000-4000-8000-0000000a0001')$$,
  'P0001', NULL, 'other tenant owner cannot preview a foreign org purge (RPC org check, not just RLS)');

-- ── set_legal_hold ────────────────────────────────────────────────────────────
RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a1003","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.set_legal_hold(ARRAY['00000000-0000-4000-8000-0000000a7003'::uuid], true)$$,
  'P0001', NULL, 'manager cannot set legal hold (owner/admin/dpo only)');

SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a1001","role":"authenticated"}';
SELECT is(public.set_legal_hold(ARRAY['00000000-0000-4000-8000-0000000a7003'::uuid], true), 1,
  'owner can place a legal hold and it affects exactly one row');

-- ── execute_retention_purge: confirm required, legal_hold respected ──────────
SELECT throws_ok(
  $$SELECT public.execute_retention_purge('00000000-0000-4000-8000-0000000a0001', false)$$,
  'P0001', NULL, 'purge requires explicit confirmation');
SELECT throws_ok(
  $$SELECT public.execute_retention_purge('00000000-0000-4000-8000-0000000a0001', NULL)$$,
  'P0001', NULL, 'purge rejects a NULL confirmation the same as false');

SELECT is(public.execute_retention_purge('00000000-0000-4000-8000-0000000a0001', true), 1,
  'purge affects exactly the one overdue, non-held, active response');

-- responses has no direct client SELECT; inspect post-purge state as the
-- reset (superuser) role, matching the pattern used above and in test 19.
RESET ROLE;
SELECT is((SELECT answers FROM public.responses WHERE id='00000000-0000-4000-8000-0000000a7001'),
  '{}'::jsonb, 'purged response has its answer payload cleared');
SELECT is((SELECT deletion_status FROM public.responses WHERE id='00000000-0000-4000-8000-0000000a7001'),
  'deleted', 'purged response is marked deletion_status=deleted');
SELECT isnt((SELECT deleted_at FROM public.responses WHERE id='00000000-0000-4000-8000-0000000a7001'), NULL,
  'purged response records a deleted_at timestamp');
SELECT is((SELECT count(*)::int FROM public.responses WHERE id='00000000-0000-4000-8000-0000000a7001'), 1,
  'the response row itself is preserved, not deleted, for count/audit integrity');

SELECT is((SELECT answers FROM public.responses WHERE id='00000000-0000-4000-8000-0000000a7002'),
  '{"1A": 2}'::jsonb, 'legal-hold response survives purge untouched');
SELECT is((SELECT deletion_status FROM public.responses WHERE id='00000000-0000-4000-8000-0000000a7002'),
  'active', 'legal-hold response remains active');
SELECT is((SELECT answers FROM public.responses WHERE id='00000000-0000-4000-8000-0000000a7003'),
  '{"1A": 3}'::jsonb, 'not-yet-due response survives purge untouched');

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a1001","role":"authenticated"}';
-- Re-running purge is idempotent: nothing left to purge for this org.
SELECT is(public.execute_retention_purge('00000000-0000-4000-8000-0000000a0001', true), 0,
  'repeated purge with nothing overdue affects zero rows');
RESET ROLE;

-- ── Audit lineage is preserved, never purged ─────────────────────────────────
SELECT ok((SELECT count(*)::int FROM public.audit_events
  WHERE event_type IN ('retention_policy.created','retention.legal_hold_set','retention.purge_executed')) >= 3,
  'retention lifecycle events are written to the immutable audit chain');

-- ── Cross-tenant isolation ────────────────────────────────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a1002","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.execute_retention_purge('00000000-0000-4000-8000-0000000a0001', true)$$,
  'P0001', NULL, 'other tenant owner cannot purge a foreign org');
SELECT throws_ok(
  $$SELECT public.set_legal_hold(ARRAY['00000000-0000-4000-8000-0000000a7003'::uuid], false)$$,
  'P0001', NULL, 'other tenant owner cannot change legal hold on a foreign response');
RESET ROLE;

-- ── Regression: responses table anti-correlation/RLS boundary unaffected ────
SELECT ok(NOT has_table_privilege('anon','public.responses','SELECT,INSERT,UPDATE,DELETE'),
  'anon retains zero DML on responses after retention columns were added');
SELECT ok(NOT has_table_privilege('authenticated','public.responses','SELECT,INSERT,UPDATE,DELETE'),
  'authenticated retains zero DML on responses after retention columns were added');

SELECT * FROM finish();
ROLLBACK;
