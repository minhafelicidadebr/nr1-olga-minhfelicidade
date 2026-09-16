-- ============================================================================
-- Wave A · 11 — SYNTHETIC BOUNDARY
-- ----------------------------------------------------------------------------
-- Prova que a fronteira entre dado SINTÉTICO e dado REAL é uma regra de
-- domínio verificável, e não um badge de UI:
--
--   - classificação imutável pela API (GRANT column-level + trigger guard);
--   - ambiente sintético é fail-closed no INSERT;
--   - documentos herdam a classificação e não a alteram;
--   - efeito colateral real e billing pago bloqueados para tenant sintético;
--   - seed sintético inacessível a anon/authenticated;
--   - base atual sem dado real (NO_REAL_DATA);
--   - isolamento entre os dois tenants sintéticos semeados.
--
-- PRÉ-REQUISITO: banco reconstruído com `supabase db reset --local`
-- (migrations + supabase/seed.sql). Os blocos F e G leem o estado semeado.
-- ============================================================================
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(33);

-- IDs determinísticos do seed (20260824140000_synthetic_seed_rc1.sql)
-- Aurora    org 00000000-0000-4000-8000-00005a000001  owner ...5a100001
-- Horizonte org 00000000-0000-4000-8000-00005b000001  owner ...5b100001

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO A: esquema da fronteira (7 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
SELECT has_type('public', 'data_classification', 'tipo data_classification existe');
SELECT has_type('public', 'environment_class', 'tipo environment_class existe');

SELECT is(
  (SELECT array_agg(e.enumlabel::text ORDER BY e.enumsortorder)
     FROM pg_enum e WHERE e.enumtypid = 'public.data_classification'::regtype),
  ARRAY['SYNTHETIC','REAL']::text[],
  'data_classification tem exatamente SYNTHETIC e REAL'
);
SELECT is(
  (SELECT array_agg(e.enumlabel::text ORDER BY e.enumsortorder)
     FROM pg_enum e WHERE e.enumtypid = 'public.environment_class'::regtype),
  ARRAY['DEMO','TEST','PRODUCTION']::text[],
  'environment_class tem exatamente DEMO, TEST e PRODUCTION'
);

SELECT has_column('public', 'organizations', 'data_classification',
  'organizations.data_classification existe');
SELECT has_column('public', 'organizations', 'environment_class',
  'organizations.environment_class existe');
SELECT has_column('public', 'documents', 'data_classification',
  'documents.data_classification existe');

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO B: imutabilidade — camada GRANT column-level (4 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
SELECT is(
  (SELECT array_agg(column_name::text ORDER BY column_name::text)
     FROM information_schema.column_privileges
    WHERE table_schema = 'public' AND table_name = 'organizations'
      AND grantee = 'authenticated' AND privilege_type = 'UPDATE'),
  ARRAY['cnpj','headcount','instrument','name','sector','sectors']::text[],
  'UPDATE column-level em organizations e EXATAMENTE a allowlist do call site'
);

SELECT ok(
  NOT EXISTS (
    SELECT 1 FROM information_schema.role_table_grants
     WHERE table_schema = 'public' AND table_name = 'organizations'
       AND grantee = 'authenticated' AND privilege_type = 'UPDATE'),
  'organizations NAO tem GRANT UPDATE de tabela inteira'
);

SELECT ok(
  NOT EXISTS (
    SELECT 1 FROM information_schema.column_privileges
     WHERE table_schema = 'public' AND table_name = 'organizations'
       AND grantee = 'authenticated' AND privilege_type = 'UPDATE'
       AND column_name = 'data_classification'),
  'data_classification NAO esta na allowlist de UPDATE'
);
SELECT ok(
  NOT EXISTS (
    SELECT 1 FROM information_schema.column_privileges
     WHERE table_schema = 'public' AND table_name = 'organizations'
       AND grantee = 'authenticated' AND privilege_type = 'UPDATE'
       AND column_name = 'environment_class'),
  'environment_class NAO esta na allowlist de UPDATE'
);

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO C: imutabilidade — usuário real tentando alterar (2 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
-- O owner do tenant semeado satisfaz a policy org_update_admins; o bloqueio
-- vem da coluna, não da linha.
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-00005a100001","role":"authenticated"}';

SELECT throws_ok(
  $$UPDATE public.organizations SET data_classification = 'REAL'
     WHERE id = '00000000-0000-4000-8000-00005a000001'$$,
  '42501', NULL,
  'owner NAO altera data_classification (permission denied on column)'
);
SELECT throws_ok(
  $$UPDATE public.organizations SET environment_class = 'PRODUCTION'
     WHERE id = '00000000-0000-4000-8000-00005a000001'$$,
  '42501', NULL,
  'owner NAO altera environment_class (permission denied on column)'
);
RESET ROLE;

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO D: imutabilidade — camada trigger, independente de GRANT (2)
-- ═══════════════════════════════════════════════════════════════════════════
-- Simula regressão futura: alguém reconcede UPDATE de tabela inteira.
-- A fronteira deve continuar de pé pelo trigger guard.
GRANT UPDATE ON public.organizations TO authenticated;

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-00005a100001","role":"authenticated"}';

SELECT throws_ok(
  $$UPDATE public.organizations SET data_classification = 'REAL'
     WHERE id = '00000000-0000-4000-8000-00005a000001'$$,
  'P0001', NULL,
  'com GRANT table-level reintroduzido, o trigger guard ainda bloqueia'
);
RESET ROLE;

SELECT is(
  (SELECT data_classification::text FROM public.organizations
    WHERE id = '00000000-0000-4000-8000-00005a000001'),
  'SYNTHETIC',
  'classificacao permanece SYNTHETIC apos tentativas adversariais'
);
REVOKE UPDATE ON public.organizations FROM authenticated;

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO E: ambiente sintético é fail-closed no INSERT (4 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
SELECT ok(public.gate_enabled('synthetic_environment'),
  'gate synthetic_environment esta LIGADO neste banco de demonstracao');

-- Mesmo pedindo REAL/PRODUCTION explicitamente, o gate força SYNTHETIC/DEMO.
INSERT INTO public.organizations (id, name, data_classification, environment_class)
VALUES ('00000000-0000-4000-8000-00005f000001', 'Tentativa REAL', 'REAL', 'PRODUCTION');

SELECT is(
  (SELECT data_classification::text FROM public.organizations
    WHERE id = '00000000-0000-4000-8000-00005f000001'),
  'SYNTHETIC',
  'com o gate ligado, INSERT pedindo REAL nasce SYNTHETIC (fail-closed)'
);
SELECT is(
  (SELECT environment_class::text FROM public.organizations
    WHERE id = '00000000-0000-4000-8000-00005f000001'),
  'DEMO',
  'com o gate ligado, environment_class nasce DEMO'
);

-- Com o gate desligado (comportamento de producao), o default e REAL.
UPDATE public.runtime_gates SET enabled = false WHERE key = 'synthetic_environment';
INSERT INTO public.organizations (id, name)
VALUES ('00000000-0000-4000-8000-00005f000002', 'Org de producao');
SELECT is(
  (SELECT data_classification::text || '/' || environment_class::text
     FROM public.organizations WHERE id = '00000000-0000-4000-8000-00005f000002'),
  'REAL/PRODUCTION',
  'com o gate desligado, organizacao nasce REAL/PRODUCTION'
);

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO F: documentos herdam e não alteram a classificação (3 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
-- Documento em tenant sintético: mesmo declarando REAL, grava SYNTHETIC.
INSERT INTO public.documents
  (id, organization_id, kind, title, storage_path, sha256, data_classification)
VALUES ('00000000-0000-4000-8000-00005a400001',
        '00000000-0000-4000-8000-00005a000001', 'drps',
        'DRPS demo', 'x/y.pdf', repeat('a', 64), 'REAL');

SELECT is(
  (SELECT data_classification::text FROM public.documents
    WHERE id = '00000000-0000-4000-8000-00005a400001'),
  'SYNTHETIC',
  'documento de tenant sintetico e gravado como SYNTHETIC, ignorando o payload'
);

UPDATE public.documents SET data_classification = 'REAL'
 WHERE id = '00000000-0000-4000-8000-00005a400001';
SELECT is(
  (SELECT data_classification::text FROM public.documents
    WHERE id = '00000000-0000-4000-8000-00005a400001'),
  'SYNTHETIC',
  'UPDATE nao altera a classificacao do documento (imutavel)'
);

-- Documento em organização inexistente falha fechado.
SELECT throws_ok(
  $$INSERT INTO public.documents (organization_id, kind, title, storage_path, sha256)
    VALUES ('00000000-0000-4000-8000-0000deadbeef', 'drps', 'x', 'x', 'y')$$,
  'P0001', NULL,
  'documento sem organizacao resolvivel e rejeitado (fail-closed)'
);

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO G: efeito real e billing (4 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
SELECT throws_ok(
  $$SELECT public.assert_real_side_effect_allowed(
      '00000000-0000-4000-8000-00005a000001', 'email')$$,
  'P0001', NULL,
  'tenant sintetico NAO dispara efeito colateral real (email)'
);

SELECT lives_ok(
  $$SELECT public.assert_real_side_effect_allowed(
      '00000000-0000-4000-8000-00005f000002', 'email')$$,
  'tenant REAL pode disparar efeito colateral real'
);

SELECT throws_ok(
  $$SELECT public.assert_real_side_effect_allowed(
      '00000000-0000-4000-8000-0000deadbeef', 'webhook')$$,
  'P0001', NULL,
  'organizacao inexistente bloqueia efeito real (fail-closed)'
);

-- Billing: tenant sintético não provisiona plano pago.
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-00005a100001","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.provision_subscription(
      '00000000-0000-4000-8000-00005a000001', 'profissional')$$,
  'P0001', NULL,
  'tenant sintetico NAO provisiona plano pago'
);
RESET ROLE;

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO H: seed sintético não é acessível pela API (2 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
SELECT ok(NOT has_function_privilege('authenticated', 'public.seed_synthetic_rc1()', 'EXECUTE'),
  'authenticated NAO executa seed_synthetic_rc1');
SELECT ok(NOT has_function_privilege('anon', 'public.seed_synthetic_rc1()', 'EXECUTE'),
  'anon NAO executa seed_synthetic_rc1');

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO I: NO_REAL_DATA no estado semeado (3 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
-- Ignora as organizações criadas por este próprio teste (prefixo ...5f0000).
SELECT is(
  (SELECT count(*)::int FROM public.organizations
    WHERE data_classification = 'REAL'
      AND id NOT IN ('00000000-0000-4000-8000-00005f000001',
                     '00000000-0000-4000-8000-00005f000002')),
  0,
  'nenhuma organizacao REAL no banco (NO_REAL_DATA)'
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

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO J: isolamento entre os dois tenants sintéticos semeados (2 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-00005a100001","role":"authenticated"}';

SELECT is(
  (SELECT count(*)::int FROM public.organizations
    WHERE id = '00000000-0000-4000-8000-00005b000001'),
  0,
  'owner de Aurora NAO ve a organizacao Horizonte'
);
SELECT is(
  (SELECT count(*)::int FROM public.cycles
    WHERE organization_id = '00000000-0000-4000-8000-00005b000001'),
  0,
  'owner de Aurora NAO ve ciclos de Horizonte'
);
RESET ROLE;

SELECT finish();
ROLLBACK;
