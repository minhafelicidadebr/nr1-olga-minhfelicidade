-- FIX regression: "Não foi possível gerar o convite" reproduced with a real
-- org owner performing exactly the client's insert. Root cause: invitations
-- never had a GRANT to authenticated (RLS alone is not sufficient). Proves
-- the fix unblocks the legitimate owner/admin/manager path while RLS still
-- blocks everyone else and no broader access was granted.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(9);

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-0000009e1001', 'inv-owner@test.invalid'),
  ('00000000-0000-4000-8000-0000009e1002', 'inv-viewer@test.invalid'),
  ('00000000-0000-4000-8000-0000009e1003', 'inv-other-owner@test.invalid');
INSERT INTO public.organizations (id, name) VALUES
  ('00000000-0000-4000-8000-0000009e0001', 'INV Org A'),
  ('00000000-0000-4000-8000-0000009e0002', 'INV Org B');
INSERT INTO public.profiles (id, organization_id) VALUES
  ('00000000-0000-4000-8000-0000009e1001', '00000000-0000-4000-8000-0000009e0001'),
  ('00000000-0000-4000-8000-0000009e1002', '00000000-0000-4000-8000-0000009e0001'),
  ('00000000-0000-4000-8000-0000009e1003', '00000000-0000-4000-8000-0000009e0002')
ON CONFLICT (id) DO UPDATE SET organization_id = EXCLUDED.organization_id;
INSERT INTO public.user_roles (user_id, organization_id, role) VALUES
  ('00000000-0000-4000-8000-0000009e1001','00000000-0000-4000-8000-0000009e0001','owner'),
  ('00000000-0000-4000-8000-0000009e1002','00000000-0000-4000-8000-0000009e0001','viewer'),
  ('00000000-0000-4000-8000-0000009e1003','00000000-0000-4000-8000-0000009e0002','owner');
INSERT INTO public.cycles (id, organization_id, name, instrument, status) VALUES
  ('00000000-0000-4000-8000-0000009e2001','00000000-0000-4000-8000-0000009e0001','INV cycle A','copsoq_short','open'),
  ('00000000-0000-4000-8000-0000009e2002','00000000-0000-4000-8000-0000009e0002','INV cycle B','copsoq_short','open');

-- ── Baseline grant checks (this is the actual bug: grant, not policy) ──────
SELECT ok(has_table_privilege('authenticated','public.invitations','SELECT'),
  'FIX: authenticated now has SELECT on invitations (was missing since table creation)');
SELECT ok(has_table_privilege('authenticated','public.invitations','INSERT'),
  'FIX: authenticated now has INSERT on invitations (was missing since table creation)');
SELECT ok(NOT has_table_privilege('authenticated','public.invitations','UPDATE'),
  'no UPDATE grant added — not proven needed by any shipped client code');
SELECT ok(NOT has_table_privilege('authenticated','public.invitations','DELETE'),
  'no DELETE grant added — not proven needed by any shipped client code');
SELECT ok(NOT has_table_privilege('anon','public.invitations','SELECT,INSERT,UPDATE,DELETE'),
  'anon still has zero direct table access to invitations');

-- ── The exact real-world repro: an owner performing the client insert ──────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000009e1001","role":"authenticated"}';
SELECT lives_ok(
  $$INSERT INTO public.invitations (organization_id, cycle_id, token, max_uses, created_by)
    VALUES ('00000000-0000-4000-8000-0000009e0001','00000000-0000-4000-8000-0000009e2001',
      'inv-fix-repro-token-1', 500, '00000000-0000-4000-8000-0000009e1001')$$,
  'FIX: an org owner can now generate an invitation for their own cycle (reproduced the exact client failure)');

-- ── RLS still enforces role: a viewer (no owner/admin/manager role) is blocked ──
RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000009e1002","role":"authenticated"}';
SELECT throws_ok(
  $$INSERT INTO public.invitations (organization_id, cycle_id, token, max_uses, created_by)
    VALUES ('00000000-0000-4000-8000-0000009e0001','00000000-0000-4000-8000-0000009e2001',
      'inv-fix-repro-token-2', 500, '00000000-0000-4000-8000-0000009e1002')$$,
  '42501', NULL, 'a viewer (grant present, but RLS role check fails) is still blocked — RLS unchanged');

-- ── RLS still enforces tenant isolation: another org's owner is blocked ────
RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000009e1003","role":"authenticated"}';
SELECT throws_ok(
  $$INSERT INTO public.invitations (organization_id, cycle_id, token, max_uses, created_by)
    VALUES ('00000000-0000-4000-8000-0000009e0001','00000000-0000-4000-8000-0000009e2001',
      'inv-fix-repro-token-3', 500, '00000000-0000-4000-8000-0000009e1003')$$,
  '42501', NULL, 'a different tenant''s owner cannot generate an invitation for a foreign cycle — tenant isolation unchanged');
RESET ROLE;
SELECT is((SELECT count(*)::int FROM public.invitations WHERE cycle_id='00000000-0000-4000-8000-0000009e2001'),
  1, 'exactly one invitation exists after the mixed authorized/unauthorized attempts');

SELECT * FROM finish();
ROLLBACK;
