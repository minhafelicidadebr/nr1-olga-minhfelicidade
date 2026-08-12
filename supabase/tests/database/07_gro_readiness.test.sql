-- ============================================================================
-- Onda 2D · 07 — Invariantes das migrations da Onda 2 (GRO readiness + funil)
-- ----------------------------------------------------------------------------
-- Cobre o que as migrations 20260731100000 (org lifecycle) e 20260731110000
-- (GRO readiness) introduziram, incluindo constraints e defaults.
-- ============================================================================
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(16);

-- ── Funil comercial: enum e colunas ─────────────────────────────────────────
SELECT has_type('public', 'org_status', 'enum org_status existe');
SELECT is(
  (SELECT array_agg(enumlabel::text ORDER BY enumsortorder)
     FROM pg_enum WHERE enumtypid = 'public.org_status'::regtype),
  ARRAY['lead','qualified','proposal_issued','contract_pending','contracted',
        'payment_pending','entitled','workspace_provisioned','onboarding',
        'operational','suspended','terminated'],
  'org_status contem os 12 estados do funil na ordem esperada'
);
SELECT has_column('public', 'organizations', 'status',
  'organizations.status existe');
SELECT col_type_is('public', 'organizations', 'status', 'org_status',
  'organizations.status e do tipo org_status');
SELECT col_not_null('public', 'organizations', 'status',
  'organizations.status e NOT NULL');
SELECT has_column('public', 'organizations', 'lead_id',
  'organizations.lead_id existe (vinculo com o lead de origem)');
SELECT has_column('public', 'organizations', 'contract_ref',
  'organizations.contract_ref existe');

-- ── Unidades: campos de escopo GRO ──────────────────────────────────────────
SELECT has_column('public', 'units', 'responsible_name',
  'units.responsible_name existe');
SELECT has_column('public', 'units', 'responsible_email',
  'units.responsible_email existe');
SELECT has_column('public', 'units', 'activity_description',
  'units.activity_description existe');

-- ── gro_responsibilities: um papel por organizacao ──────────────────────────
SELECT col_is_unique('public', 'gro_responsibilities',
  ARRAY['organization_id', 'role'],
  'gro_responsibilities e unica por (organization_id, role)');

INSERT INTO public.organizations (id, name) VALUES
  ('00000000-0000-4000-8000-0000000a0001', 'Org GRO');

INSERT INTO public.gro_responsibilities (organization_id, role, person_name)
VALUES ('00000000-0000-4000-8000-0000000a0001', 'sponsor', 'Primeiro');

SELECT throws_ok(
  $$INSERT INTO public.gro_responsibilities (organization_id, role, person_name)
    VALUES ('00000000-0000-4000-8000-0000000a0001', 'sponsor', 'Duplicado')$$,
  '23505',
  NULL,
  'papel GRO duplicado na mesma organizacao e rejeitado'
);

-- ── preliminary_risks: defaults de contencao ────────────────────────────────
INSERT INTO public.preliminary_risks (id, organization_id, description) VALUES
  ('00000000-0000-4000-8000-0000000a5001',
   '00000000-0000-4000-8000-0000000a0001', 'Perigo evidente sintetico');

SELECT is(
  (SELECT status FROM public.preliminary_risks
    WHERE id = '00000000-0000-4000-8000-0000000a5001'),
  'open',
  'preliminary_risks nasce com status = open'
);
SELECT is(
  (SELECT source FROM public.preliminary_risks
    WHERE id = '00000000-0000-4000-8000-0000000a5001'),
  'observacao',
  'preliminary_risks nasce com source = observacao'
);

-- ── participation_plans: defaults ───────────────────────────────────────────
INSERT INTO public.participation_plans (id, organization_id, title) VALUES
  ('00000000-0000-4000-8000-0000000a6001',
   '00000000-0000-4000-8000-0000000a0001', 'Reuniao sintetica');

SELECT is(
  (SELECT status FROM public.participation_plans
    WHERE id = '00000000-0000-4000-8000-0000000a6001'),
  'planned',
  'participation_plans nasce com status = planned'
);
SELECT is(
  (SELECT channel FROM public.participation_plans
    WHERE id = '00000000-0000-4000-8000-0000000a6001'),
  'reuniao',
  'participation_plans nasce com channel = reuniao'
);

SELECT finish();
ROLLBACK;
