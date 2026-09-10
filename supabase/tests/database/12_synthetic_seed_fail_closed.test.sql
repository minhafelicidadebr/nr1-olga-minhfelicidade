-- ============================================================================
-- Wave A (correção de pré-publicação) · 12 — BOOTSTRAP SINTÉTICO FAIL-CLOSED
-- ----------------------------------------------------------------------------
-- Prova que declarar o ambiente como sintético é ATÔMICO e FAIL-CLOSED, e que
-- o gate `synthetic_environment` nunca sobrevive a um bootstrap abortado.
--
-- Dois caminhos de falha são cobertos separadamente, porque provam coisas
-- diferentes:
--
--   BLOCO A — falha no PREFLIGHT (existe organização REAL).
--             Prova que a validação vem ANTES de qualquer escrita: o gate não
--             é sequer tocado.
--
--   BLOCO B — falha DEPOIS de o gate já ter sido alterado dentro da função.
--             Prova a subtransação: o UPDATE do gate é revertido. Este é o
--             caminho que o defeito original deixava aberto, e a única forma
--             honesta de testá-lo é forçar o seed a falhar depois do UPDATE.
--
-- PRÉ-REQUISITO: banco reconstruído com `supabase db reset --local`.
-- ============================================================================
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(13);

-- ── Estado de partida: gate desligado (como num backend real) ───────────────
UPDATE public.runtime_gates SET enabled = false WHERE key = 'synthetic_environment';

SELECT ok(NOT public.gate_enabled('synthetic_environment'),
  'ponto de partida: gate synthetic_environment DESLIGADO');

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO A: preflight bloqueia diante de organização REAL (4 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
-- Com o gate desligado, o default de data_classification é REAL — este INSERT
-- simula um backend de produção com tenant real.
INSERT INTO public.organizations (id, name)
VALUES ('00000000-0000-4000-8000-0000000fe001', 'Cliente Real Ltda');

SELECT is(
  (SELECT data_classification::text FROM public.organizations
    WHERE id = '00000000-0000-4000-8000-0000000fe001'),
  'REAL',
  'fixture: organizacao inserida com o gate desligado e REAL'
);

SELECT throws_ok(
  $$SELECT public.bootstrap_synthetic_environment()$$,
  'P0001', NULL,
  'bootstrap ABORTA diante de organizacao REAL'
);

-- A asserção central do defeito corrigido.
SELECT ok(NOT public.gate_enabled('synthetic_environment'),
  'apos abortar no preflight, o gate synthetic_environment NAO foi ativado');

SELECT is(
  (SELECT count(*)::int FROM public.organizations
    WHERE id = '00000000-0000-4000-8000-0000000fe001'),
  1,
  'a organizacao REAL permanece intacta (bootstrap nao e destrutivo)'
);

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO B: falha DEPOIS do UPDATE do gate → estado restaurado (3 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
DELETE FROM public.organizations WHERE id = '00000000-0000-4000-8000-0000000fe001';

-- Força `seed_synthetic_rc1()` a falhar em seu ÚLTIMO passo (INSERT em
-- subscriptions referenciando o plano 'trial'), removendo o plano. Assim o
-- preflight passa, o gate É atualizado, e só então o seed quebra — exatamente
-- o cenário que o seed.sql antigo não protegia.
DELETE FROM public.subscriptions;
DELETE FROM public.plans WHERE code = 'trial';

SELECT ok(NOT EXISTS (SELECT 1 FROM public.plans WHERE code = 'trial'),
  'fixture: plano trial removido para forcar falha pos-gate no seed');

SELECT throws_ok(
  $$SELECT public.bootstrap_synthetic_environment()$$,
  NULL, NULL,
  'bootstrap propaga a falha do seed (nao mascara o erro)'
);

-- A prova da subtransação: o UPDATE do gate feito dentro da função foi
-- revertido junto com o resto.
SELECT ok(NOT public.gate_enabled('synthetic_environment'),
  'apos falha POSTERIOR ao UPDATE, o gate foi REVERTIDO ao estado anterior');

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO C: bootstrap válido em ambiente sintético funciona (2 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
INSERT INTO public.plans (code, name, monthly_price_cents, limits, features)
VALUES ('trial','Trial (demo sintética)',0,
        '{"maxActiveCycles":1,"maxHeadcount":50,"maxEstablishments":1}'::jsonb,
        '{"documents":true,"ai":true,"benchmark":false,"executiveDashboard":false,"apiAccess":false}'::jsonb);

SELECT is(
  (SELECT (public.bootstrap_synthetic_environment() -> 'seed' ->> 'seeded')),
  'true',
  'bootstrap valido em ambiente sem tenant real executa o seed'
);

SELECT ok(public.gate_enabled('synthetic_environment'),
  'apos bootstrap bem-sucedido, o gate synthetic_environment esta LIGADO');

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO D: o seed nao cria dado real (3 assercoes)
-- ═══════════════════════════════════════════════════════════════════════════
SELECT is(
  (SELECT count(*)::int FROM public.organizations WHERE data_classification = 'REAL'),
  0,
  'nenhuma organizacao REAL existe apos o seed'
);

SELECT is(
  (SELECT count(*)::int FROM public.organizations WHERE cnpj IS NOT NULL),
  0,
  'o seed nao grava CNPJ (nenhum identificador real de empresa)'
);

SELECT is(
  (SELECT count(*)::int FROM auth.users WHERE email NOT LIKE '%.invalid'),
  0,
  'todos os e-mails semeados estao em dominio reservado .invalid (RFC 2606)'
);

SELECT finish();
ROLLBACK;
