-- ============================================================================
-- P0 · 16 — TRUNCATE / REFERENCES / TRIGGER negados a anon e authenticated
-- ----------------------------------------------------------------------------
-- Teste regressivo do achado do Track S: todas as 36 tabelas de `public`
-- concediam TRUNCATE, REFERENCES e TRIGGER a `anon` e `authenticated` (216
-- grants), por conta de uma entrada de `pg_default_acl` do Supabase.
--
-- TRUNCATE ignora RLS. Comprovado antes da correção: um usuário autenticado
-- de um tenant apagou TODAS as respostas de TODOS os tenants com uma instrução.
--
-- Este arquivo verifica o catálogo de forma ABRANGENTE (todas as tabelas, não
-- uma lista escolhida a dedo) e prova o COMPORTAMENTO. A lição do defeito é
-- justamente essa: `00_grants_precondition` estava verde porque enumerava
-- apenas os quatro privilégios de DML.
--
-- PRÉ-REQUISITO: `supabase db reset --local`.
-- ============================================================================
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(14);

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO A: catálogo — abrangente, não por lista (5 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
-- Universo: TABELAS da aplicação. Exclui relações pertencentes a extensão —
-- a própria pgTAP cria as views `tap_funky` e `pg_all_foreign_keys` em `public`
-- dentro desta transação, e elas nascem com esses privilégios. Sem o filtro, a
-- asserção mediria o arnês de teste em vez do schema do produto (mesma
-- disciplina aplicada em 10_execute_allowlist para funções).
CREATE OR REPLACE VIEW pg_temp.app_table_grants AS
  SELECT g.table_name, g.grantee, g.privilege_type
    FROM information_schema.role_table_grants g
    JOIN pg_class c ON c.relname = g.table_name
                   AND c.relnamespace = 'public'::regnamespace
                   AND c.relkind = 'r'
   WHERE g.table_schema = 'public'
     AND g.grantee IN ('anon', 'authenticated')
     AND NOT EXISTS (
       SELECT 1 FROM pg_depend d WHERE d.objid = c.oid AND d.deptype = 'e');

SELECT is(
  (SELECT count(*)::int FROM pg_temp.app_table_grants
    WHERE privilege_type = 'TRUNCATE'),
  0,
  'ZERO grants de TRUNCATE para anon/authenticated em qualquer tabela da aplicacao'
);

SELECT is(
  (SELECT count(*)::int FROM pg_temp.app_table_grants
    WHERE privilege_type = 'REFERENCES'),
  0,
  'ZERO grants de REFERENCES para anon/authenticated'
);

SELECT is(
  (SELECT count(*)::int FROM pg_temp.app_table_grants
    WHERE privilege_type = 'TRIGGER'),
  0,
  'ZERO grants de TRIGGER para anon/authenticated'
);

-- Prova pela função de privilégio, que enxerga também herança de papel —
-- caminho que `information_schema` pode não refletir.
SELECT is(
  (SELECT count(*)::int FROM pg_class c
     JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r'
      AND NOT EXISTS (
        SELECT 1 FROM pg_depend d WHERE d.objid = c.oid AND d.deptype = 'e')
      AND (has_table_privilege('authenticated', c.oid, 'TRUNCATE')
        OR has_table_privilege('anon', c.oid, 'TRUNCATE'))),
  0,
  'nenhuma tabela da aplicacao e truncavel por anon nem por authenticated (via has_table_privilege)'
);

-- O universo testado não é vazio — sem isto, as asserções acima passariam num
-- schema sem tabelas.
SELECT ok(
  (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r') >= 30,
  'o universo verificado contem ao menos 30 tabelas (assercoes acima nao sao vacuas)'
);

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO B: comportamento — TRUNCATE realmente negado (4 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
INSERT INTO public.responses (cycle_id, unit_id, answers)
VALUES ('00000000-0000-4000-8000-00005a300001', NULL, '{"vc_01":50}'::jsonb);

SELECT is((SELECT count(*)::int FROM public.responses), 1,
  'fixture: existe 1 resposta antes da tentativa');

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-00005a100001","role":"authenticated"}';

SELECT throws_ok(
  'TRUNCATE public.responses',
  '42501', NULL,
  'authenticated NAO consegue truncar responses (o vetor de destruicao total)'
);
SELECT throws_ok(
  'TRUNCATE public.user_roles',
  '42501', NULL,
  'authenticated NAO consegue truncar user_roles (colapso de autorizacao)'
);
SELECT throws_ok(
  'TRUNCATE public.organizations',
  '42501', NULL,
  'authenticated NAO consegue truncar organizations'
);
RESET ROLE;

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO C: o dado sobreviveu e o DML legítimo não foi afetado (3 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
SELECT is((SELECT count(*)::int FROM public.responses), 1,
  'a resposta permanece apos as tentativas de TRUNCATE');

-- A correção não pode ter removido privilégio de DML legítimo.
SELECT ok(
  has_table_privilege('authenticated', 'public.units', 'SELECT')
  AND has_table_privilege('authenticated', 'public.units', 'INSERT')
  AND has_table_privilege('authenticated', 'public.units', 'UPDATE')
  AND has_table_privilege('authenticated', 'public.units', 'DELETE'),
  'DML legitimo em units segue concedido a authenticated (revogacao foi cirurgica)'
);

SELECT ok(
  has_table_privilege('authenticated', 'public.organizations', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'public.organizations', 'DELETE'),
  'organizations mantem SELECT e continua sem DELETE para authenticated'
);

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO D: tabela FUTURA nasce sem esses privilégios (2 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
-- Prova que o ALTER DEFAULT PRIVILEGES da migration é efetivo — ao contrário do
-- caso de FUNÇÕES, onde a mesma construção é comprovadamente inócua.
CREATE TABLE public.tmp_regression_probe (id int);

SELECT is(
  (SELECT count(*)::int FROM information_schema.role_table_grants
    WHERE table_schema = 'public' AND table_name = 'tmp_regression_probe'
      AND grantee IN ('anon', 'authenticated')),
  0,
  'tabela nova NAO nasce com nenhum grant para anon/authenticated'
);
SELECT ok(
  NOT has_table_privilege('authenticated', 'public.tmp_regression_probe', 'TRUNCATE'),
  'tabela nova NAO nasce truncavel por authenticated'
);

DROP TABLE public.tmp_regression_probe;

SELECT finish();
ROLLBACK;
