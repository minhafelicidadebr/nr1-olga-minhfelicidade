-- ============================================================================
-- Onda 2D · 05 — k-anonimato (n >= 5) e gate fail-closed do motor de risco
-- ----------------------------------------------------------------------------
-- Invariantes:
--   (a) `compute_cycle_risk` recusa execução quando o gate está desligado;
--   (b) com o gate ligado, unidade com n < 5 respostas NÃO gera risk_scores;
--   (c) com n >= 5, o agregado é produzido;
--   (d) `cycle_response_counts` é escopado por organização.
-- ============================================================================
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(6);

-- ── Fixtures ────────────────────────────────────────────────────────────────
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-0000000a1001', 'owner-a@test.local');

INSERT INTO public.organizations (id, name) VALUES
  ('00000000-0000-4000-8000-0000000a0001', 'Org A (sintetica)');

-- `handle_new_user` (trigger em auth.users) ja criou o profile; vinculamos a org.
INSERT INTO public.profiles (id, organization_id) VALUES
  ('00000000-0000-4000-8000-0000000a1001', '00000000-0000-4000-8000-0000000a0001')
ON CONFLICT (id) DO UPDATE SET organization_id = EXCLUDED.organization_id;

INSERT INTO public.user_roles (user_id, organization_id, role) VALUES
  ('00000000-0000-4000-8000-0000000a1001',
   '00000000-0000-4000-8000-0000000a0001', 'owner')
ON CONFLICT (user_id, organization_id, role) DO NOTHING;

INSERT INTO public.units (id, organization_id, name) VALUES
  ('00000000-0000-4000-8000-0000000a2001',
   '00000000-0000-4000-8000-0000000a0001', 'Unidade Pequena');

INSERT INTO public.cycles (id, organization_id, name, instrument) VALUES
  ('00000000-0000-4000-8000-0000000a3001',
   '00000000-0000-4000-8000-0000000a0001', 'Ciclo k-anon', 'copsoq_short');

-- (a) Gate desligado (estado seed) => recusa fail-closed
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-0000000a1001","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.compute_cycle_risk('00000000-0000-4000-8000-0000000a3001')$$,
  'P0001',
  NULL,
  'compute_cycle_risk recusa execucao com gate risk_engine desligado (fail-closed)'
);
RESET ROLE;

-- Liga o gate apenas dentro desta transacao (rollback no final)
UPDATE public.runtime_gates SET enabled = true WHERE key = 'risk_engine';

-- (b) 4 respostas => abaixo do limiar => nenhum agregado
INSERT INTO public.responses (cycle_id, unit_id, answers)
SELECT '00000000-0000-4000-8000-0000000a3001',
       '00000000-0000-4000-8000-0000000a2001',
       '{"exigencias_emocionais":70}'::jsonb
FROM generate_series(1, 4);

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-0000000a1001","role":"authenticated"}';
SELECT is(
  public.compute_cycle_risk('00000000-0000-4000-8000-0000000a3001'),
  0,
  'com n = 4 respostas, nenhum risk_score e gerado (supressao k-anon)'
);
RESET ROLE;

SELECT is(
  (SELECT count(*)::int FROM public.risk_scores
    WHERE cycle_id = '00000000-0000-4000-8000-0000000a3001'),
  0,
  'risk_scores permanece vazio para grupo com n = 4'
);

-- (c) 5a resposta => atinge o limiar => agregado gerado
INSERT INTO public.responses (cycle_id, unit_id, answers) VALUES
  ('00000000-0000-4000-8000-0000000a3001',
   '00000000-0000-4000-8000-0000000a2001',
   '{"exigencias_emocionais":70}'::jsonb);

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-0000000a1001","role":"authenticated"}';
SELECT cmp_ok(
  public.compute_cycle_risk('00000000-0000-4000-8000-0000000a3001'),
  '>', 0,
  'com n = 5 respostas, o agregado passa a ser gerado'
);
RESET ROLE;

SELECT is(
  (SELECT bool_and(n_responses >= 5) FROM public.risk_scores
    WHERE cycle_id = '00000000-0000-4000-8000-0000000a3001'),
  true,
  'todo risk_score persistido tem n_responses >= 5'
);

-- (d) Contagem agregada e escopada por organizacao
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-0000000a1001","role":"authenticated"}';
SELECT is(
  (SELECT n_responses FROM public.cycle_response_counts()
    WHERE cycle_id = '00000000-0000-4000-8000-0000000a3001'),
  5,
  'cycle_response_counts retorna a contagem agregada da propria organizacao'
);
RESET ROLE;

SELECT finish();
ROLLBACK;
