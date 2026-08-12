-- ============================================================================
-- Onda 2D · 06 — RBAC: owner/admin vs manager/viewer/respondent
-- ----------------------------------------------------------------------------
-- Prova que a policy de escrita em `organizations` exige papel owner/admin e
-- que papéis de menor privilégio não conseguem alterar a organização, ainda
-- que pertençam a ela (RLS + has_any_role).
-- ============================================================================
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(8);

-- ── Enum de papéis conforme modelo ──────────────────────────────────────────
SELECT has_type('public', 'app_role', 'enum app_role existe');
SELECT is(
  (SELECT array_agg(enumlabel::text ORDER BY enumsortorder)
     FROM pg_enum WHERE enumtypid = 'public.app_role'::regtype),
  ARRAY['owner','admin','dpo','manager','viewer','respondent'],
  'app_role contem exatamente os 6 papeis esperados'
);

-- ── Fixtures: 1 org, 3 usuarios com papeis distintos ────────────────────────
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-0000000a1001', 'owner@test.local'),
  ('00000000-0000-4000-8000-0000000a1002', 'viewer@test.local'),
  ('00000000-0000-4000-8000-0000000a1003', 'respondent@test.local');

INSERT INTO public.organizations (id, name) VALUES
  ('00000000-0000-4000-8000-0000000a0001', 'Org RBAC');

-- `handle_new_user` (trigger em auth.users) ja criou os profiles; vinculamos a org.
INSERT INTO public.profiles (id, organization_id) VALUES
  ('00000000-0000-4000-8000-0000000a1001', '00000000-0000-4000-8000-0000000a0001'),
  ('00000000-0000-4000-8000-0000000a1002', '00000000-0000-4000-8000-0000000a0001'),
  ('00000000-0000-4000-8000-0000000a1003', '00000000-0000-4000-8000-0000000a0001')
ON CONFLICT (id) DO UPDATE SET organization_id = EXCLUDED.organization_id;

INSERT INTO public.user_roles (user_id, organization_id, role) VALUES
  ('00000000-0000-4000-8000-0000000a1001', '00000000-0000-4000-8000-0000000a0001', 'owner'),
  ('00000000-0000-4000-8000-0000000a1002', '00000000-0000-4000-8000-0000000a0001', 'viewer'),
  ('00000000-0000-4000-8000-0000000a1003', '00000000-0000-4000-8000-0000000a0001', 'respondent')
ON CONFLICT (user_id, organization_id, role) DO NOTHING;

-- FIXTURE: GRANTs dentro da transacao para que o RBAC testado seja o da policy
-- (has_any_role), nao a ausencia de GRANT. Revertido no ROLLBACK.
GRANT SELECT, UPDATE ON public.organizations TO authenticated;
GRANT SELECT ON public.profiles, public.user_roles TO authenticated;

-- ── has_any_role reflete o modelo ───────────────────────────────────────────
SELECT is(
  public.has_any_role('00000000-0000-4000-8000-0000000a1001',
                      '00000000-0000-4000-8000-0000000a0001',
                      ARRAY['owner','admin']::app_role[]),
  true, 'owner satisfaz has_any_role(owner,admin)');

SELECT is(
  public.has_any_role('00000000-0000-4000-8000-0000000a1002',
                      '00000000-0000-4000-8000-0000000a0001',
                      ARRAY['owner','admin']::app_role[]),
  false, 'viewer NAO satisfaz has_any_role(owner,admin)');

SELECT is(
  public.has_any_role('00000000-0000-4000-8000-0000000a1003',
                      '00000000-0000-4000-8000-0000000a0001',
                      ARRAY['owner','admin','manager']::app_role[]),
  false, 'respondent NAO satisfaz has_any_role(owner,admin,manager)');

-- ── owner consegue atualizar a organizacao ─────────────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-0000000a1001","role":"authenticated"}';
UPDATE public.organizations SET name = 'Org RBAC (owner editou)'
 WHERE id = '00000000-0000-4000-8000-0000000a0001';
SELECT is(
  (SELECT name FROM public.organizations
    WHERE id = '00000000-0000-4000-8000-0000000a0001'),
  'Org RBAC (owner editou)',
  'owner consegue atualizar a propria organizacao'
);
RESET ROLE;

-- ── viewer NAO consegue atualizar (RLS filtra: 0 linhas) ───────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-0000000a1002","role":"authenticated"}';
UPDATE public.organizations SET name = 'VIEWER NAO DEVERIA CONSEGUIR'
 WHERE id = '00000000-0000-4000-8000-0000000a0001';
RESET ROLE;
SELECT isnt(
  (SELECT name FROM public.organizations
    WHERE id = '00000000-0000-4000-8000-0000000a0001'),
  'VIEWER NAO DEVERIA CONSEGUIR',
  'viewer NAO consegue atualizar a organizacao'
);

-- ── respondent tambem nao ───────────────────────────────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-0000000a1003","role":"authenticated"}';
UPDATE public.organizations SET name = 'RESPONDENT NAO DEVERIA CONSEGUIR'
 WHERE id = '00000000-0000-4000-8000-0000000a0001';
RESET ROLE;
SELECT isnt(
  (SELECT name FROM public.organizations
    WHERE id = '00000000-0000-4000-8000-0000000a0001'),
  'RESPONDENT NAO DEVERIA CONSEGUIR',
  'respondent NAO consegue atualizar a organizacao'
);

SELECT finish();
ROLLBACK;
