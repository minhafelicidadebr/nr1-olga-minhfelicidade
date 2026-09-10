-- ============================================================================
-- P0 — REVOGAR TRUNCATE / REFERENCES / TRIGGER DE anon E authenticated
-- ============================================================================
-- ACHADO (Track S, 27/08/2026) — descoberto pelo script de postflight remoto ao
-- contar TODOS os privilégios de tabela, e não apenas os quatro de DML.
--
--   Todas as 36 tabelas de `public` concediam a `anon` E a `authenticated`:
--       TRUNCATE, REFERENCES, TRIGGER
--   Total: 216 grants.
--
-- IMPACTO COMPROVADO EXPERIMENTALMENTE (não inferido):
--
--     SET LOCAL ROLE authenticated;
--     SET LOCAL "request.jwt.claims" = '{"sub":"<usuario de um tenant>", ...}';
--     TRUNCATE public.responses;
--     → TRUNCATE TABLE
--     → contagem de respostas: 0
--
--   **TRUNCATE IGNORA RLS POR COMPLETO.** Qualquer usuário autenticado, de
--   qualquer tenant, podia apagar em uma instrução:
--       responses   → todas as respostas de todos os tenants;
--       user_roles  → todas as atribuições de papel (colapso de autorização);
--       leads       → toda a base comercial;
--       e as outras 33 tabelas.
--
--   Isso derrota, de uma vez, o isolamento de tenant, a privacidade de
--   `responses` e a proteção de `user_roles` — os três invariantes centrais das
--   Waves A/A.1/A.2. Não é escalonamento de leitura: é destruição total.
--
-- CAUSA-RAIZ:
--   Uma entrada de `pg_default_acl` do Supabase concede `Dxtm`
--   (TRUNCATE, REFERENCES, TRIGGER, MAINTAIN) a `anon`/`authenticated` para
--   toda tabela criada em `public`. A migration `20260805120000` fez o trabalho
--   correto de privilégio mínimo para SELECT/INSERT/UPDATE/DELETE, e o teste
--   regressivo `00_grants_precondition` verificava exatamente esses quatro
--   tipos de privilégio — então TRUNCATE/REFERENCES/TRIGGER nunca foram
--   olhados. O controle existia, estava verde, e media a coisa errada.
--
-- POR QUE NENHUM DELES É NECESSÁRIO:
--   TRUNCATE   — nenhum código do produto truncа tabela; exclusão de dado é por
--                DELETE governado por RLS, ou não existe (evidência NR-1).
--   REFERENCES — criar FK referenciando a tabela é operação de schema, feita por
--                `postgres` nas migrations; o dono não precisa de GRANT.
--   TRIGGER    — criar trigger é operação de schema, idem. Manter o privilégio
--                dá a um usuário autenticado a capacidade de anexar trigger a
--                tabela de tenant, superfície de escalonamento sem uso legítimo.
--
-- ESTA MIGRATION É AUTOSSUFICIENTE E IDEMPOTENTE. Não altera migration
-- histórica, não remove privilégio de DML legítimo, não toca `service_role`.
-- ============================================================================

-- ── 1. Revogar nas tabelas existentes ───────────────────────────────────────
REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM authenticated;

-- MAINTAIN existe a partir do PostgreSQL 17 e também vem no `Dxtm`. Em versão
-- anterior o comando é sintaticamente inválido, então é aplicado sob guarda em
-- vez de assumir a versão do servidor.
DO $$
BEGIN
  EXECUTE 'REVOKE MAINTAIN ON ALL TABLES IN SCHEMA public FROM anon, authenticated';
EXCEPTION WHEN syntax_error OR feature_not_supported THEN
  RAISE NOTICE 'MAINTAIN nao suportado nesta versao do PostgreSQL; ignorado.';
END $$;

-- ── 2. Impedir a REGRESSÃO em tabelas futuras ───────────────────────────────
-- Diferente do caso de FUNÇÕES (ver PASSO 3 da migration 20260824120000, onde
-- `ALTER DEFAULT PRIVILEGES ... REVOKE ... FROM PUBLIC` é comprovadamente
-- ineficaz), para TABELAS isto FUNCIONA — porque aqui a concessão vem de uma
-- entrada explícita de `pg_default_acl`, e não do ACL padrão embutido.
--
-- Verificado experimentalmente antes de escrever esta migration:
--     ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
--       REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLES FROM anon, authenticated;
--     CREATE TABLE public.tmp_probe_tbl (id int);
--     → grants de anon/authenticated na tabela nova: NENHUM
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLES FROM anon, authenticated;

-- Tabela criada por `supabase_admin` (por exemplo, pelo painel do Supabase ou
-- por agente da plataforma) usa a entrada de default privileges DAQUELE papel.
-- Ajustá-la exige ser membro de `supabase_admin`, o que não é garantido em todo
-- ambiente — então é tentado sob guarda, e a falha é registrada como dívida em
-- vez de abortar a migration.
DO $$
BEGIN
  EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public '
       || 'REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLES FROM anon, authenticated';
EXCEPTION WHEN insufficient_privilege OR undefined_object THEN
  RAISE NOTICE 'Sem privilegio para alterar default privileges de supabase_admin; tabela criada por aquele papel ainda pode nascer com TRUNCATE/REFERENCES/TRIGGER. Registrado como divida.';
END $$;

-- ── 3. Nota sobre o que NÃO muda ────────────────────────────────────────────
-- `service_role` mantém seus privilégios (decisão D1 da Wave A: ele já ignora
-- RLS via BYPASSRLS, e a custódia da chave é o controle que importa).
-- Os GRANTs de DML de `20260805120000` / `20260824130000` permanecem intactos:
-- esta migration revoga apenas os três privilégios acima, nomeadamente.
--
-- Regressão coberta por `supabase/tests/database/16_truncate_privilege.test.sql`,
-- que verifica o catálogo para TODAS as tabelas e prova o comportamento real
-- (TRUNCATE por `authenticated` passa a ser negado).
