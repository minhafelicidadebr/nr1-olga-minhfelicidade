-- ============================================================================
-- Onda 2D · 02 — Privacidade das respostas individuais e anti-correlação
-- ----------------------------------------------------------------------------
-- Invariantes:
--   (a) `responses` NÃO possui coluna de vínculo com convite (anti-correlação);
--   (b) NENHUM usuário `authenticated` consegue SELECT em `responses`;
--   (c) `anon` também não consegue SELECT;
--   (d) leitura individual só existe para `service_role` (fora de RLS).
-- ============================================================================
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(9);

-- ── (a) Anti-correlação estrutural ──────────────────────────────────────────
SELECT hasnt_column('public', 'responses', 'invitation_id',
  'responses NAO tem invitation_id (anti-correlacao estrutural)');
SELECT hasnt_column('public', 'responses', 'user_id',
  'responses NAO tem user_id');
SELECT hasnt_column('public', 'responses', 'email',
  'responses NAO tem email');
SELECT hasnt_column('public', 'responses', 'ip_address',
  'responses NAO tem ip_address');

-- ── Fixtures sintéticas determinísticas ─────────────────────────────────────
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-0000000a1001', 'user-a@test.local');

INSERT INTO public.organizations (id, name) VALUES
  ('00000000-0000-4000-8000-0000000a0001', 'Org A (sintetica)');

-- `handle_new_user` (trigger em auth.users) ja criou o profile; vinculamos a org.
INSERT INTO public.profiles (id, organization_id) VALUES
  ('00000000-0000-4000-8000-0000000a1001', '00000000-0000-4000-8000-0000000a0001')
ON CONFLICT (id) DO UPDATE SET organization_id = EXCLUDED.organization_id;

INSERT INTO public.cycles (id, organization_id, name, instrument) VALUES
  ('00000000-0000-4000-8000-0000000a3001',
   '00000000-0000-4000-8000-0000000a0001', 'Ciclo sintetico', 'copsoq_short');

INSERT INTO public.responses (id, cycle_id, answers) VALUES
  ('00000000-0000-4000-8000-0000000a4001',
   '00000000-0000-4000-8000-0000000a3001', '{"q1":3}'::jsonb);

-- FIXTURE: concede GRANT dentro da transacao para provar que o bloqueio vem da
-- RLS (policy com qual = false) e NAO da simples ausencia de GRANT. Revertido
-- no ROLLBACK. Ver 00_grants_precondition.test.sql sobre a lacuna de GRANTs.
GRANT SELECT ON public.responses TO authenticated, anon, service_role;

-- ── (b) authenticated NAO le responses ──────────────────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-0000000a1001","role":"authenticated"}';

SELECT is(
  (SELECT count(*)::int FROM public.responses),
  0,
  'authenticated (membro da org) NAO le nenhuma resposta individual'
);

SELECT is(
  (SELECT count(*)::int FROM public.responses
   WHERE cycle_id = '00000000-0000-4000-8000-0000000a3001'),
  0,
  'authenticated NAO le respostas nem filtrando por cycle_id conhecido'
);

RESET ROLE;

-- ── (c) anon NAO le responses ───────────────────────────────────────────────
SET LOCAL ROLE anon;
SELECT is(
  (SELECT count(*)::int FROM public.responses),
  0,
  'anon NAO le nenhuma resposta individual'
);
RESET ROLE;

-- A policy de SELECT em responses e explicitamente negativa
SELECT is(
  (SELECT qual FROM pg_policies
   WHERE schemaname = 'public' AND tablename = 'responses'
     AND cmd = 'SELECT' LIMIT 1),
  'false',
  'policy de SELECT em responses tem qual = false (deny explicito)'
);

-- ── (d) CONTROLE POSITIVO ───────────────────────────────────────────────────
-- Sem esta asserção, as três contagens iguais a zero acima seriam vacuamente
-- verdadeiras: se o INSERT do fixture falhasse silenciosamente, a tabela
-- estaria vazia e os testes passariam sem provar nada sobre RLS.
-- `service_role` tem BYPASSRLS, então enxerga a linha. Isso prova que o dado
-- existe e que o zero visto por `authenticated`/`anon` é efeito da RLS.
SET LOCAL ROLE service_role;
SELECT is(
  (SELECT count(*)::int FROM public.responses
    WHERE id = '00000000-0000-4000-8000-0000000a4001'),
  1,
  'service_role (BYPASSRLS) le a resposta: o zero anterior vem da RLS, nao de tabela vazia'
);
RESET ROLE;

SELECT finish();
ROLLBACK;
