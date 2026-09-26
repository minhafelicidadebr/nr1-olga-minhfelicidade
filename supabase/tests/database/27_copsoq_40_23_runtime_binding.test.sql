-- MICRO-WAVE 26: proves the Brazilian short canonical (40 items / 23
-- dimensions) can be explicitly bound to cycles.instrument_version_id by the
-- same identity the frontend now uses (COPSOQ2_BR_SHORT_VERSION_ID), and that
-- nothing about its governance status changes as a side effect of binding a
-- cycle to it. Frontend fix lives in _authenticated.cycles.tsx (NewCyclePanel);
-- this test proves the DB-side identity the fix binds to is stable and
-- correctly scoped, without touching promotion/approval/scoring.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(9);

-- ── A: canonical version id resolves to the Brazilian short manifest ───────
SELECT is((SELECT status::text FROM public.instrument_versions
  WHERE id='b2000000-0000-4000-8000-000000000002'), 'in_review',
  'A: canonical Brazilian short version id resolves and remains in_review');

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-0000001b1001', 'binding-owner@test.invalid');
INSERT INTO public.organizations (id, name) VALUES
  ('00000000-0000-4000-8000-0000001b0001', 'Binding Test Org');
INSERT INTO public.profiles (id, organization_id) VALUES
  ('00000000-0000-4000-8000-0000001b1001', '00000000-0000-4000-8000-0000001b0001')
ON CONFLICT (id) DO UPDATE SET organization_id = EXCLUDED.organization_id;
INSERT INTO public.user_roles (user_id, organization_id, role) VALUES
  ('00000000-0000-4000-8000-0000001b1001','00000000-0000-4000-8000-0000001b0001','owner');

-- ── B: a cycle explicitly configured for the Brazilian short canonical ─────
-- carries the correct instrument_version_id (mirrors NewCyclePanel's insert
-- payload for the synthetic-demo path exactly).
INSERT INTO public.cycles (id, organization_id, name, instrument, status, instrument_version_id, data_classification)
VALUES ('00000000-0000-4000-8000-0000001b2001','00000000-0000-4000-8000-0000001b0001',
  'Binding test cycle','copsoq_short','open','b2000000-0000-4000-8000-000000000002','synthetic');
SELECT is((SELECT instrument_version_id FROM public.cycles WHERE id='00000000-0000-4000-8000-0000001b2001'),
  'b2000000-0000-4000-8000-000000000002'::uuid,
  'B: cycle explicitly configured for copsoq_short carries the correct canonical instrument_version_id');

-- ── C: the bound version resolves to the real 40/23 manifest, not the demo ──
SELECT ok((SELECT d.code FROM public.instrument_versions v
  JOIN public.instrument_definitions d ON d.id=v.definition_id
  WHERE v.id=(SELECT instrument_version_id FROM public.cycles WHERE id='00000000-0000-4000-8000-0000001b2001')
  ) = 'copsoq2_br_short',
  'C: the bound version resolves to copsoq2_br_short, never silently to demo_percepcao');

-- ── D: 40 items / 23 dimensions intact ──────────────────────────────────────
SELECT is((SELECT count(*)::int FROM public.instrument_items
  WHERE version_id='b2000000-0000-4000-8000-000000000002'), 40,
  'D: canonical instrument still has exactly 40 items');
SELECT is((SELECT count(DISTINCT dimension_key)::int FROM public.instrument_items
  WHERE version_id='b2000000-0000-4000-8000-000000000002'), 23,
  'D: canonical instrument still has exactly 23 dimensions');

-- ── E/F: governance status unchanged by binding a cycle to it ──────────────
SELECT is((SELECT status::text FROM public.instrument_versions
  WHERE id='b2000000-0000-4000-8000-000000000002'), 'in_review',
  'E: status remains in_review after a cycle is bound to it');
SELECT is((SELECT usage_scope FROM public.instrument_versions
  WHERE id='b2000000-0000-4000-8000-000000000002'), 'synthetic_only',
  'F: usage_scope remains synthetic_only after a cycle is bound to it');

-- ── G: source-lock hash is untouched ────────────────────────────────────────
SELECT is((SELECT release_hash FROM public.instrument_versions
  WHERE id='b2000000-0000-4000-8000-000000000002'),
  '6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97',
  'G: source-lock hash is unchanged by binding a cycle to the canonical version');

-- ── H/I: no promotion occurred; global safety gates unchanged ───────────────
SELECT is((SELECT enabled FROM public.runtime_gates WHERE key='risk_engine'), false,
  'H/I: risk_engine remains false; no promotion side effect from this binding');

SELECT * FROM finish();
ROLLBACK;
