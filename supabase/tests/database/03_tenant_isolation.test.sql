-- ============================================================================
-- Onda 2D · 03 — Isolamento entre organizações (tenant isolation)
-- ----------------------------------------------------------------------------
-- Cria duas organizações sintéticas (A e B) com um membro cada e prova que
-- o membro de A não lê, insere, altera nem apaga dados de B — inclusive em
-- tentativas adversariais que forjam o organization_id no payload.
-- ============================================================================
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(14);

-- ── Fixtures: duas orgs isoladas ────────────────────────────────────────────
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-0000000a1001', 'user-a@test.local'),
  ('00000000-0000-4000-8000-0000000b1001', 'user-b@test.local');

INSERT INTO public.organizations (id, name) VALUES
  ('00000000-0000-4000-8000-0000000a0001', 'Org A (sintetica)'),
  ('00000000-0000-4000-8000-0000000b0001', 'Org B (sintetica)');

-- `handle_new_user` (trigger em auth.users) ja criou os profiles; vinculamos as orgs.
INSERT INTO public.profiles (id, organization_id) VALUES
  ('00000000-0000-4000-8000-0000000a1001', '00000000-0000-4000-8000-0000000a0001'),
  ('00000000-0000-4000-8000-0000000b1001', '00000000-0000-4000-8000-0000000b0001')
ON CONFLICT (id) DO UPDATE SET organization_id = EXCLUDED.organization_id;

INSERT INTO public.units (id, organization_id, name) VALUES
  ('00000000-0000-4000-8000-0000000a2001', '00000000-0000-4000-8000-0000000a0001', 'Unidade A'),
  ('00000000-0000-4000-8000-0000000b2001', '00000000-0000-4000-8000-0000000b0001', 'Unidade B');

INSERT INTO public.cycles (id, organization_id, name, instrument) VALUES
  ('00000000-0000-4000-8000-0000000a3001', '00000000-0000-4000-8000-0000000a0001', 'Ciclo A', 'copsoq_short'),
  ('00000000-0000-4000-8000-0000000b3001', '00000000-0000-4000-8000-0000000b0001', 'Ciclo B', 'copsoq_short');

INSERT INTO public.preliminary_risks (id, organization_id, description) VALUES
  ('00000000-0000-4000-8000-0000000a5001', '00000000-0000-4000-8000-0000000a0001', 'Risco A'),
  ('00000000-0000-4000-8000-0000000b5001', '00000000-0000-4000-8000-0000000b0001', 'Risco B');

INSERT INTO public.participation_plans (id, organization_id, title) VALUES
  ('00000000-0000-4000-8000-0000000a6001', '00000000-0000-4000-8000-0000000a0001', 'Acao A'),
  ('00000000-0000-4000-8000-0000000b6001', '00000000-0000-4000-8000-0000000b0001', 'Acao B');

INSERT INTO public.gro_responsibilities (id, organization_id, role, person_name) VALUES
  ('00000000-0000-4000-8000-0000000a7001', '00000000-0000-4000-8000-0000000a0001', 'sponsor', 'Pessoa A'),
  ('00000000-0000-4000-8000-0000000b7001', '00000000-0000-4000-8000-0000000b0001', 'sponsor', 'Pessoa B');

-- FIXTURE: GRANTs concedidos dentro da transacao para que o isolamento testado
-- seja o da RLS, e nao o efeito colateral de GRANT ausente. Revertido no
-- ROLLBACK. Ver 00_grants_precondition.test.sql sobre a lacuna de GRANTs.
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.organizations, public.profiles, public.units, public.cycles,
  public.preliminary_risks, public.participation_plans,
  public.gro_responsibilities
TO authenticated;

-- ── Sessão do membro da Org A ───────────────────────────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-0000000a1001","role":"authenticated"}';

-- SELECT: enxerga apenas a própria organização
SELECT is((SELECT count(*)::int FROM public.organizations), 1,
  'membro de A ve exatamente 1 organizacao');
SELECT is((SELECT id FROM public.organizations LIMIT 1),
  '00000000-0000-4000-8000-0000000a0001'::uuid,
  'a organizacao visivel e a Org A');

SELECT is((SELECT count(*)::int FROM public.units), 1,
  'membro de A ve apenas 1 unidade');
SELECT is((SELECT count(*)::int FROM public.units
           WHERE organization_id = '00000000-0000-4000-8000-0000000b0001'), 0,
  'membro de A NAO ve unidades da Org B');

SELECT is((SELECT count(*)::int FROM public.cycles), 1,
  'membro de A ve apenas 1 ciclo');
SELECT is((SELECT count(*)::int FROM public.cycles
           WHERE organization_id = '00000000-0000-4000-8000-0000000b0001'), 0,
  'membro de A NAO ve ciclos da Org B');

SELECT is((SELECT count(*)::int FROM public.preliminary_risks), 1,
  'membro de A ve apenas 1 risco preliminar');
SELECT is((SELECT count(*)::int FROM public.participation_plans), 1,
  'membro de A ve apenas 1 plano de participacao');
SELECT is((SELECT count(*)::int FROM public.gro_responsibilities), 1,
  'membro de A ve apenas 1 responsabilidade GRO');

-- ── Adversarial: INSERT forjando organization_id de B ───────────────────────
SELECT throws_ok(
  $$INSERT INTO public.preliminary_risks (organization_id, description)
    VALUES ('00000000-0000-4000-8000-0000000b0001', 'Injecao cross-tenant')$$,
  '42501',
  NULL,
  'INSERT cross-tenant em preliminary_risks e bloqueado por RLS'
);

SELECT throws_ok(
  $$INSERT INTO public.participation_plans (organization_id, title)
    VALUES ('00000000-0000-4000-8000-0000000b0001', 'Injecao cross-tenant')$$,
  '42501',
  NULL,
  'INSERT cross-tenant em participation_plans e bloqueado por RLS'
);

-- ── Adversarial: UPDATE de linha da Org B (RLS filtra: 0 linhas afetadas) ───
UPDATE public.preliminary_risks
   SET description = 'SEQUESTRADO'
 WHERE id = '00000000-0000-4000-8000-0000000b5001';
SELECT is((SELECT count(*)::int FROM public.preliminary_risks
           WHERE description = 'SEQUESTRADO'), 0,
  'UPDATE cross-tenant nao altera nenhuma linha da Org B');

-- ── Adversarial: DELETE de linha da Org B ──────────────────────────────────
DELETE FROM public.participation_plans
 WHERE id = '00000000-0000-4000-8000-0000000b6001';
RESET ROLE;
SELECT is((SELECT count(*)::int FROM public.participation_plans
           WHERE id = '00000000-0000-4000-8000-0000000b6001'), 1,
  'DELETE cross-tenant NAO apagou a linha da Org B (verificado como postgres)');

-- ── Simetria: membro de B tambem nao ve dados de A ─────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-0000000b1001","role":"authenticated"}';
SELECT is((SELECT count(*)::int FROM public.preliminary_risks
           WHERE organization_id = '00000000-0000-4000-8000-0000000a0001'), 0,
  'membro de B NAO ve riscos da Org A (isolamento simetrico)');
RESET ROLE;

SELECT finish();
ROLLBACK;
