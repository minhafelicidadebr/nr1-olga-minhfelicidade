-- FIX regression: SST signup's headcount and multi-select sectors must be
-- persisted by create_sst_organization, not silently dropped. Proven gap:
-- headcount stayed at column default 0, and sectors (text[]) stayed empty
-- while only the singular sector (text) column got a comma-joined string.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(8);

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-0000001a1001', 'sst-signup-fix@test.invalid');

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000001a1001","role":"authenticated"}';

-- Backward compatibility: the original 4-positional-arg call site (test 15,
-- and any external caller that predates this wave) must still work exactly
-- as before, with headcount/sectors defaulting safely.
SELECT lives_ok(
  $$SELECT public.create_sst_organization('Legacy 4-arg caller Org', NULL, 'Serviços', 'copsoq_short')$$,
  'create_sst_organization remains callable with the original 4 positional args'
);

RESET ROLE;
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-0000001a1002', 'sst-signup-fix-2@test.invalid');
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000001a1002","role":"authenticated"}';

CREATE TEMP TABLE ssh_ids (kind text PRIMARY KEY, id uuid);
GRANT ALL ON ssh_ids TO authenticated;
INSERT INTO ssh_ids VALUES ('org', (SELECT id FROM public.create_sst_organization(
  'Instituto Felicidade para Todos', NULL, 'Serviços', 'copsoq_short', 120,
  ARRAY['Tecnologia','Saúde']::text[])));
RESET ROLE;

SELECT is((SELECT headcount FROM public.organizations WHERE id=(SELECT id FROM ssh_ids WHERE kind='org')),
  120, 'FIX: headcount from signup is persisted, not left at the column default of 0');
SELECT is((SELECT sectors FROM public.organizations WHERE id=(SELECT id FROM ssh_ids WHERE kind='org')),
  ARRAY['Tecnologia','Saúde']::text[],
  'FIX: multi-select sectors are persisted into organizations.sectors (the array /company reads), not dropped');
SELECT is((SELECT sector FROM public.organizations WHERE id=(SELECT id FROM ssh_ids WHERE kind='org')),
  'Serviços', 'the singular sector text column is unaffected by the new sectors array param');

-- Negative headcount must never produce a negative/garbage display value.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-0000001a1003', 'sst-signup-fix-3@test.invalid');
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000001a1003","role":"authenticated"}';
INSERT INTO ssh_ids VALUES ('org2', (SELECT id FROM public.create_sst_organization(
  'Clamp Test Org', NULL, NULL, 'copsoq_short', -5, NULL)));
RESET ROLE;
SELECT is((SELECT headcount FROM public.organizations WHERE id=(SELECT id FROM ssh_ids WHERE kind='org2')),
  0, 'a negative headcount is clamped to zero, never stored as negative');
SELECT is((SELECT sectors FROM public.organizations WHERE id=(SELECT id FROM ssh_ids WHERE kind='org2')),
  ARRAY[]::text[], 'omitting sectors leaves the array empty, not null');

-- Regression: authorization boundary around this RPC is unchanged.
SELECT ok(NOT has_function_privilege('anon',
  'public.create_sst_organization(text,text,text,cycle_instrument,integer,text[])','EXECUTE'),
  'anon still cannot execute create_sst_organization after the signature change');
SELECT ok(has_function_privilege('service_role',
  'public.create_sst_organization(text,text,text,cycle_instrument,integer,text[])','EXECUTE'),
  'service_role keeps EXECUTE after the DROP+CREATE (explicit decision, see 10_execute_allowlist)');

SELECT * FROM finish();
ROLLBACK;
