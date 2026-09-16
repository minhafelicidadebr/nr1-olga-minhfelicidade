BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(38);

SELECT is((SELECT status::text FROM public.instrument_versions WHERE id = 'b2000000-0000-4000-8000-000000000002'), 'in_review',
  'canonical version remains in_review');
SELECT is((SELECT usage_scope FROM public.instrument_versions WHERE id = 'b2000000-0000-4000-8000-000000000002'), 'synthetic_only',
  'canonical version is synthetic-only');
SELECT is((SELECT count(*)::int FROM public.instrument_items WHERE version_id = 'b2000000-0000-4000-8000-000000000002'), 40,
  'registry contains exactly 40 items');
SELECT is((SELECT count(*)::int FROM public.instrument_dimensions WHERE version_id = 'b2000000-0000-4000-8000-000000000002'), 23,
  'registry contains exactly 23 dimensions');
SELECT is((SELECT array_agg(item_id ORDER BY item_id) FROM public.instrument_items WHERE version_id = 'b2000000-0000-4000-8000-000000000002' AND reverse_scored), ARRAY['1B']::text[],
  'only 1B is reverse-coded');
SELECT is((SELECT enabled FROM public.runtime_gates WHERE key = 'risk_engine'), false,
  'risk_engine remains false');

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-0000000b1001', 'bxl-owner-a@test.local'),
  ('00000000-0000-4000-8000-0000000b1002', 'bxl-owner-b@test.local');
INSERT INTO public.organizations (id, name) VALUES
  ('00000000-0000-4000-8000-0000000b0001', 'BXL Org A synthetic'),
  ('00000000-0000-4000-8000-0000000b0002', 'BXL Org B synthetic');
INSERT INTO public.profiles (id, organization_id) VALUES
  ('00000000-0000-4000-8000-0000000b1001', '00000000-0000-4000-8000-0000000b0001'),
  ('00000000-0000-4000-8000-0000000b1002', '00000000-0000-4000-8000-0000000b0002')
ON CONFLICT (id) DO UPDATE SET organization_id = EXCLUDED.organization_id;
INSERT INTO public.user_roles (user_id, organization_id, role) VALUES
  ('00000000-0000-4000-8000-0000000b1001','00000000-0000-4000-8000-0000000b0001','owner'),
  ('00000000-0000-4000-8000-0000000b1002','00000000-0000-4000-8000-0000000b0002','owner')
ON CONFLICT DO NOTHING;
INSERT INTO public.cycles
  (id, organization_id, name, instrument, status, instrument_version_id, data_classification)
VALUES
  ('00000000-0000-4000-8000-0000000b3001','00000000-0000-4000-8000-0000000b0001','BXL canonical cycle A','copsoq_short','open','b2000000-0000-4000-8000-000000000002','synthetic'),
  ('00000000-0000-4000-8000-0000000b3002','00000000-0000-4000-8000-0000000b0002','BXL canonical cycle B','copsoq_short','open','b2000000-0000-4000-8000-000000000002','synthetic');
INSERT INTO public.invitations
  (id, organization_id, cycle_id, token, max_uses)
VALUES
  ('00000000-0000-4000-8000-0000000b5001','00000000-0000-4000-8000-0000000b0001','00000000-0000-4000-8000-0000000b3001','bxl-canonical-token-a',20);

CREATE TEMP TABLE bxl_payload AS
SELECT jsonb_object_agg(i.item_id, min_point.value) AS payload
FROM public.instrument_items i
JOIN public.instrument_scales s ON s.version_id = i.version_id AND s.scale_id = i.scale_id
CROSS JOIN LATERAL (
  SELECT min((point ->> 'value')::numeric) AS value
  FROM jsonb_array_elements(s.points) point
) min_point
WHERE i.version_id = 'b2000000-0000-4000-8000-000000000002';
SELECT throws_ok(
  $$SELECT public.submit_canonical_response('bxl-canonical-token-a',(SELECT payload FROM bxl_payload),false,'copsoq2-br-short-synthetic-consent-v1',now(),'copsoq2-br-short-privacy-v1','00000000-0000-4000-8000-0000000b6001')$$,
  'P0001', NULL, 'consent fails closed');
SELECT throws_ok(
  $$SELECT public.submit_canonical_response('bxl-canonical-token-a',(SELECT payload || '{"extra":0}'::jsonb FROM bxl_payload),true,'copsoq2-br-short-synthetic-consent-v1',now(),'copsoq2-br-short-privacy-v1','00000000-0000-4000-8000-0000000b6002')$$,
  'P0001', NULL, 'extra item rejects non-exact item set');
SELECT throws_ok(
  $$SELECT public.submit_canonical_response('bxl-canonical-token-a',(SELECT payload - '23' FROM bxl_payload),true,'copsoq2-br-short-synthetic-consent-v1',now(),'copsoq2-br-short-privacy-v1','00000000-0000-4000-8000-0000000b6003')$$,
  'P0001', NULL, 'incomplete answer set is rejected');
SELECT throws_ok(
  $$SELECT public.submit_canonical_response('bxl-canonical-token-a',(SELECT jsonb_set(payload,'{13}','4') FROM bxl_payload),true,'copsoq2-br-short-synthetic-consent-v1',now(),'copsoq2-br-short-privacy-v1','00000000-0000-4000-8000-0000000b6004')$$,
  'P0001', NULL, 'out-of-scale item value is rejected');

CREATE TEMP TABLE bxl_first_submission (response_id uuid);
INSERT INTO bxl_first_submission
SELECT public.submit_canonical_response(
  'bxl-canonical-token-a',(SELECT payload FROM bxl_payload),true,
  'copsoq2-br-short-synthetic-consent-v1',now(),'copsoq2-br-short-privacy-v1',
  '00000000-0000-4000-8000-0000000b6101');
SELECT isnt((SELECT response_id FROM bxl_first_submission), NULL::uuid,
  'valid canonical submission returns a UUID');
SELECT is(
  public.submit_canonical_response(
    'bxl-canonical-token-a',(SELECT payload FROM bxl_payload),true,
    'copsoq2-br-short-synthetic-consent-v1',now(),'copsoq2-br-short-privacy-v1',
    '00000000-0000-4000-8000-0000000b6101'),
  (SELECT response_id FROM bxl_first_submission),
  'idempotent retry returns the same UUID');
SELECT is((SELECT uses FROM public.invitations WHERE token = 'bxl-canonical-token-a'), 1,
  'idempotent retry increments invitation usage once');
SELECT ok((
  SELECT instrument_version_id = 'b2000000-0000-4000-8000-000000000002'
     AND consent_version = 'copsoq2-br-short-synthetic-consent-v1'
     AND privacy_notice_version = 'copsoq2-br-short-privacy-v1'
     AND consented_at IS NOT NULL
     AND collection_context = 'synthetic'
  FROM public.responses WHERE id = (SELECT response_id FROM bxl_first_submission)
), 'response persists versioned consent and synthetic context');
SELECT is((SELECT count(*)::int FROM public.responses WHERE cycle_id = '00000000-0000-4000-8000-0000000b3001'), 1,
  'retry does not duplicate the individual response');

DO $fixture$
BEGIN
  PERFORM public.submit_canonical_response('bxl-canonical-token-a',(SELECT payload FROM bxl_payload),true,'copsoq2-br-short-synthetic-consent-v1',now(),'copsoq2-br-short-privacy-v1','00000000-0000-4000-8000-0000000b6102');
  PERFORM public.submit_canonical_response('bxl-canonical-token-a',(SELECT payload FROM bxl_payload),true,'copsoq2-br-short-synthetic-consent-v1',now(),'copsoq2-br-short-privacy-v1','00000000-0000-4000-8000-0000000b6103');
  PERFORM public.submit_canonical_response('bxl-canonical-token-a',(SELECT payload FROM bxl_payload),true,'copsoq2-br-short-synthetic-consent-v1',now(),'copsoq2-br-short-privacy-v1','00000000-0000-4000-8000-0000000b6104');
END
$fixture$;

-- Migration 43 revokes client EXECUTE to prevent repeated/differencing queries.
-- The migration owner still exercises the B-XL aggregate contract here while
-- auth.uid/current_org are supplied by claims; clients consume frozen signals.
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000b1001","role":"authenticated"}';
SELECT is((SELECT count(*)::int FROM public.copsoq_br_short_cycle_aggregate('00000000-0000-4000-8000-0000000b3001')), 0,
  'n=4 returns no rows and no hidden count');

DO $fixture$
BEGIN
  PERFORM public.submit_canonical_response('bxl-canonical-token-a',(SELECT payload FROM bxl_payload),true,'copsoq2-br-short-synthetic-consent-v1',now(),'copsoq2-br-short-privacy-v1','00000000-0000-4000-8000-0000000b6105');
END
$fixture$;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000b1001","role":"authenticated"}';
SELECT is((SELECT count(*)::int FROM public.copsoq_br_short_cycle_aggregate('00000000-0000-4000-8000-0000000b3001')), 23,
  'n=5 exposes all 23 cycle-level dimensions');
SELECT is((SELECT bool_and(n_responses = 5) FROM public.copsoq_br_short_cycle_aggregate('00000000-0000-4000-8000-0000000b3001')), true,
  'visible aggregate reports only the non-suppressed cohort size');
SELECT is((SELECT mean_score FROM public.copsoq_br_short_cycle_aggregate('00000000-0000-4000-8000-0000000b3001') WHERE dimension_key = 'demandas_quantitativas'), 0::numeric,
  'sum aggregate uses canonical source-coded values');
SELECT is((SELECT count(*)::int FROM public.copsoq_br_short_cycle_aggregate('00000000-0000-4000-8000-0000000b3001') WHERE signal_kind = 'offensive_occurrence' AND mean_score IS NULL), 4,
  'offensive dimensions have occurrence signals and no numeric score');

SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000b1002","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT * FROM public.copsoq_br_short_cycle_aggregate('00000000-0000-4000-8000-0000000b3001')$$,
  'P0001', NULL, 'other tenant cannot aggregate the cycle');
RESET "request.jwt.claims";

SELECT is((SELECT pronargs::int FROM pg_proc WHERE oid = 'public.copsoq_br_short_cycle_aggregate(uuid)'::regprocedure), 1,
  'aggregate has only cycle argument and no differencing filters');
SELECT ok(NOT has_table_privilege('anon','public.responses','SELECT,INSERT,UPDATE,DELETE'),
  'anon has no individual response DML');
SELECT ok(NOT has_table_privilege('authenticated','public.responses','SELECT,INSERT,UPDATE,DELETE'),
  'authenticated has no individual response DML');
SELECT ok(NOT has_table_privilege('anon','public.canonical_response_submissions','SELECT,INSERT,UPDATE,DELETE'),
  'anon has no idempotency-map DML');
SELECT ok(NOT has_table_privilege('authenticated','public.canonical_response_submissions','SELECT,INSERT,UPDATE,DELETE'),
  'authenticated has no idempotency-map DML');
SELECT ok(has_function_privilege('anon','public.submit_canonical_response(text,jsonb,boolean,text,timestamptz,text,uuid)','EXECUTE'),
  'anon can execute canonical submission RPC');
SELECT ok(has_function_privilege('authenticated','public.submit_canonical_response(text,jsonb,boolean,text,timestamptz,text,uuid)','EXECUTE'),
  'authenticated can execute canonical submission RPC');
SELECT ok(NOT has_function_privilege('anon','public.copsoq_br_short_cycle_aggregate(uuid)','EXECUTE'),
  'anon cannot execute aggregate RPC');
SELECT ok(NOT has_function_privilege('authenticated','public.copsoq_br_short_cycle_aggregate(uuid)','EXECUTE'),
  'authenticated cannot repeatedly query raw aggregate after O-XL cohort freeze');
SELECT ok((SELECT prosecdef FROM pg_proc WHERE oid = 'public.submit_canonical_response(text,jsonb,boolean,text,timestamptz,text,uuid)'::regprocedure),
  'canonical submission is SECURITY DEFINER');
SELECT ok((SELECT prosecdef FROM pg_proc WHERE oid = 'public.copsoq_br_short_cycle_aggregate(uuid)'::regprocedure),
  'canonical aggregate is SECURITY DEFINER');
SELECT hasnt_column('public','responses','invitation_id','responses retains no invitation_id');
SELECT hasnt_column('public','responses','user_id','responses retains no user_id');
SELECT hasnt_column('public','responses','email','responses retains no email');
SELECT hasnt_column('public','responses','ip_address','responses retains no IP address');
SELECT is((SELECT count(*)::int FROM public.risk_scores WHERE cycle_id = '00000000-0000-4000-8000-0000000b3001'), 0,
  'canonical path does not seed final risk_scores');
SELECT is((SELECT status::text FROM public.instrument_versions WHERE id = 'b2000000-0000-4000-8000-000000000002'), 'in_review',
  'synthetic E2E does not promote instrument approval');

SELECT * FROM finish();
ROLLBACK;
