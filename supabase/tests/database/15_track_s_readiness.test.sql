-- ============================================================================
-- Track S · 15 — PRONTIDÃO DO AMBIENTE SINTÉTICO
-- ----------------------------------------------------------------------------
-- Prova os invariantes que um backend de demonstração precisa satisfazer ANTES
-- de existir. Tudo aqui roda contra o replay local da mesma cadeia de
-- migrations que será aplicada no ambiente remoto do Track S.
--
--   BLOCO A — três tenants sintéticos determinísticos, zero dado real
--   BLOCO B — o caminho REAL de signup também nasce SYNTHETIC/DEMO
--   BLOCO C — matriz de isolamento com três tenants
--   BLOCO D — billing pago bloqueado em tenant sintético
--   BLOCO E — risk_engine fail-closed (reafirmação no contexto Track S)
--
-- PRÉ-REQUISITO: `supabase db reset --local`.
-- ============================================================================
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(23);

-- IDs determinísticos:
--   Aurora    org ...5a000001  owner ...5a100001
--   Horizonte org ...5b000001  owner ...5b100001
--   Nexa      org ...5c000001  owner ...5c100001

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO A: três tenants sintéticos, zero dado real (7 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
SELECT is(
  (SELECT count(*)::int FROM public.organizations
    WHERE data_classification = 'SYNTHETIC'),
  3,
  'exatamente 3 organizacoes sinteticas semeadas'
);

SELECT is(
  (SELECT array_agg(name ORDER BY name) FROM public.organizations
    WHERE id IN ('00000000-0000-4000-8000-00005a000001',
                 '00000000-0000-4000-8000-00005b000001',
                 '00000000-0000-4000-8000-00005c000001')),
  ARRAY[
    'Aurora Logística S.A. (demonstração sintética)',
    'Horizonte Saúde Integrada (demonstração sintética)',
    'Nexa Digital (demonstração sintética)'
  ]::text[],
  'os tres tenants determinísticos estao presentes e identificados como demonstracao'
);

SELECT is(
  (SELECT count(*)::int FROM public.organizations WHERE data_classification = 'REAL'),
  0,
  'NENHUMA organizacao REAL existe neste banco (NO_REAL_DATA)'
);

SELECT is(
  (SELECT count(*)::int FROM public.organizations WHERE environment_class <> 'DEMO'),
  0,
  'toda organizacao esta em environment_class = DEMO'
);

SELECT is(
  (SELECT count(*)::int FROM public.organizations WHERE cnpj IS NOT NULL),
  0,
  'nenhum CNPJ gravado (nenhum identificador real de empresa)'
);

SELECT is(
  (SELECT count(*)::int FROM auth.users WHERE email NOT LIKE '%.invalid'),
  0,
  'todos os e-mails estao em dominio reservado .invalid (RFC 2606)'
);

-- Domínio suficiente para provar o SaaS, sem resultado científico fabricado.
SELECT ok(
  (SELECT count(*) FROM public.units) >= 7
  AND (SELECT count(*) FROM public.cycles) >= 3
  AND (SELECT count(*) FROM public.responses) = 0,
  'unidades e ciclos semeados, e ZERO respostas — nenhum resultado cientifico fabricado'
);

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO B: o caminho REAL de signup nasce SYNTHETIC/DEMO (4 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
-- Testar o trigger com INSERT direto não é suficiente: o que importa é que a
-- RPC que o produto realmente usa (`create_sst_organization`, chamada por
-- src/lib/signup.ts) também não consiga criar tenant REAL num ambiente de
-- demonstração. Sem isto, um cadastro comum no RC1 público criaria um tenant
-- marcado como real.
SELECT ok(public.gate_enabled('synthetic_environment'),
  'gate synthetic_environment esta LIGADO (ambiente de demonstracao)');

INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change,
  email_change_token_new, email_change_token_current,
  phone_change, phone_change_token, reauthentication_token
) VALUES (
  '00000000-0000-0000-0000-000000000000',
  '00000000-0000-4000-8000-00005d100001', 'authenticated', 'authenticated',
  'novo.prospect@demo.invalid', 'x', now(), now(), now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  '{"full_name":"Prospect Fictício"}'::jsonb,
  '', '', '', '', '', '', '', ''
);

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-00005d100001","role":"authenticated"}';

SELECT lives_ok(
  $$SELECT public.create_sst_organization('Empresa do Prospect', NULL, 'Serviços', 'copsoq_short')$$,
  'create_sst_organization (caminho real de signup) executa no ambiente sintetico'
);
RESET ROLE;

SELECT is(
  (SELECT data_classification::text FROM public.organizations
    WHERE name = 'Empresa do Prospect'),
  'SYNTHETIC',
  'organizacao criada pelo caminho REAL de signup nasce SYNTHETIC'
);
SELECT is(
  (SELECT environment_class::text FROM public.organizations
    WHERE name = 'Empresa do Prospect'),
  'DEMO',
  'organizacao criada pelo caminho REAL de signup nasce DEMO'
);

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO C: matriz de isolamento com três tenants (6 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
-- Com dois tenants prova-se A↛B e B↛A. Com três prova-se também que a
-- coexistência de um terceiro não vaza para nenhum dos outros.
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-00005a100001","role":"authenticated"}';
SELECT is((SELECT count(*)::int FROM public.organizations), 1,
  'owner de Aurora ve exatamente 1 organizacao');
SELECT is((SELECT count(*)::int FROM public.units), 3,
  'owner de Aurora ve apenas as 3 unidades de Aurora');
RESET ROLE;

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-00005b100001","role":"authenticated"}';
SELECT is((SELECT count(*)::int FROM public.organizations), 1,
  'owner de Horizonte ve exatamente 1 organizacao');
SELECT is((SELECT count(*)::int FROM public.units), 2,
  'owner de Horizonte ve apenas as 2 unidades de Horizonte');
RESET ROLE;

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-00005c100001","role":"authenticated"}';
SELECT is((SELECT count(*)::int FROM public.organizations), 1,
  'owner de Nexa ve exatamente 1 organizacao');
SELECT is(
  (SELECT count(*)::int FROM public.cycles
    WHERE organization_id IN ('00000000-0000-4000-8000-00005a000001',
                              '00000000-0000-4000-8000-00005b000001')),
  0,
  'owner de Nexa NAO ve ciclos de Aurora nem de Horizonte'
);
RESET ROLE;

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO D: billing pago bloqueado em tenant sintético (3 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
SELECT is(
  (SELECT count(*)::int FROM public.subscriptions s
     JOIN public.plans p ON p.code = s.plan_code
    WHERE p.monthly_price_cents > 0),
  0,
  'nenhuma assinatura sintetica aponta para plano de preco maior que zero'
);

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-00005c100001","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.provision_subscription(
      '00000000-0000-4000-8000-00005c000001', 'profissional')$$,
  'P0001', NULL,
  'tenant sintetico NAO provisiona plano pago'
);
SELECT lives_ok(
  $$SELECT public.provision_subscription(
      '00000000-0000-4000-8000-00005c000001', 'trial')$$,
  'tenant sintetico provisiona plano sandbox (preco zero) normalmente'
);
RESET ROLE;

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO E: risk_engine fail-closed no contexto Track S (3 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
-- Nenhum seed pode ligar o motor de risco.
SELECT is(
  (SELECT enabled FROM public.runtime_gates WHERE key = 'risk_engine'),
  false,
  'risk_engine permanece DESLIGADO apos migrations + seed do Track S'
);

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-00005c100001","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.compute_cycle_risk('00000000-0000-4000-8000-00005c300001')$$,
  'P0001', NULL,
  'compute_cycle_risk ABORTA no tenant sintetico (motor legado nao classifica risco)'
);
RESET ROLE;

SELECT is(
  (SELECT count(*)::int FROM public.risk_scores),
  0,
  'nenhum risk_score existe no ambiente Track S'
);

SELECT finish();
ROLLBACK;
