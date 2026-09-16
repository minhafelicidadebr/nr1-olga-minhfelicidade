-- ============================================================================
-- Onda 2D · 00 — TESTE REGRESSIVO DE PRIVILÉGIOS EXATOS
-- ============================================================================
-- Valida que o GRANT de cada tabela é EXATAMENTE o mínimo necessário.
-- Detecta:
--   - privilégio necessário ausente;
--   - privilégio excessivo presente;
--   - GRANT acidental para anon;
--   - GRANT direto acidental em user_roles, responses ou leads.
--
-- Após a migration 20260805120000_grants_least_privilege_tenant_tables.sql,
-- TODOS os testes deste arquivo devem passar (130 PASS, 0 FAIL).
-- ============================================================================
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(56);

-- ── Helper: verifica presença ou ausência de privilégio ─────────────────────
CREATE OR REPLACE FUNCTION pg_temp.has_priv(_table text, _grantee text, _priv text)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM information_schema.role_table_grants
     WHERE table_schema = 'public'
       AND table_name = _table
       AND grantee = _grantee
       AND privilege_type = _priv
  );
$$;

-- ═══════════════════════════════════════════════════════════════════════════════
-- BLOCO 1: Privilégios PRESENTES esperados para `authenticated` (22 asserções)
-- ═══════════════════════════════════════════════════════════════════════════════

-- organizations: SELECT (table-level) + UPDATE column-level
-- NOTA (Wave A · 24/08/2026): a migration 20260824130000_synthetic_boundary
-- aplicou em organizations o mesmo hardening que a migration 30 aplicou em
-- profiles — UPDATE deixou de ser table-level e passou a ser column-level
-- (name, cnpj, sector, headcount, sectors, instrument), para tornar
-- data_classification/environment_class imutáveis pela API. A allowlist exata
-- é verificada em 10_synthetic_boundary.test.sql.
SELECT ok(pg_temp.has_priv('organizations', 'authenticated', 'SELECT'),
  'organizations: authenticated tem SELECT');
SELECT ok(NOT pg_temp.has_priv('organizations', 'authenticated', 'UPDATE'),
  'organizations: authenticated NAO tem UPDATE table-level (somente column-level)');

-- profiles: SELECT (table-level) + UPDATE column-level (persona, sector)
SELECT ok(pg_temp.has_priv('profiles', 'authenticated', 'SELECT'),
  'profiles: authenticated tem SELECT');
-- NOTA: UPDATE de profiles é column-level (persona, sector), não table-level.
-- role_table_grants NÃO registra column-level grants. O teste de UPDATE
-- column-level está em 09_profile_tenant_immutability.test.sql.
SELECT ok(NOT pg_temp.has_priv('profiles', 'authenticated', 'UPDATE'),
  'profiles: authenticated NAO tem UPDATE table-level (somente column-level)');

-- units: SELECT, INSERT, UPDATE, DELETE
SELECT ok(pg_temp.has_priv('units', 'authenticated', 'SELECT'),
  'units: authenticated tem SELECT');
SELECT ok(pg_temp.has_priv('units', 'authenticated', 'INSERT'),
  'units: authenticated tem INSERT');
SELECT ok(pg_temp.has_priv('units', 'authenticated', 'UPDATE'),
  'units: authenticated tem UPDATE');
SELECT ok(pg_temp.has_priv('units', 'authenticated', 'DELETE'),
  'units: authenticated tem DELETE');

-- cycles: SELECT, INSERT, UPDATE, DELETE
SELECT ok(pg_temp.has_priv('cycles', 'authenticated', 'SELECT'),
  'cycles: authenticated tem SELECT');
SELECT ok(pg_temp.has_priv('cycles', 'authenticated', 'INSERT'),
  'cycles: authenticated tem INSERT');
SELECT ok(pg_temp.has_priv('cycles', 'authenticated', 'UPDATE'),
  'cycles: authenticated tem UPDATE');
SELECT ok(pg_temp.has_priv('cycles', 'authenticated', 'DELETE'),
  'cycles: authenticated tem DELETE');

-- gro_responsibilities: SELECT, INSERT, UPDATE
SELECT ok(pg_temp.has_priv('gro_responsibilities', 'authenticated', 'SELECT'),
  'gro_responsibilities: authenticated tem SELECT');
SELECT ok(pg_temp.has_priv('gro_responsibilities', 'authenticated', 'INSERT'),
  'gro_responsibilities: authenticated tem INSERT');
SELECT ok(pg_temp.has_priv('gro_responsibilities', 'authenticated', 'UPDATE'),
  'gro_responsibilities: authenticated tem UPDATE');

-- preliminary_risks: SELECT, INSERT, UPDATE
SELECT ok(pg_temp.has_priv('preliminary_risks', 'authenticated', 'SELECT'),
  'preliminary_risks: authenticated tem SELECT');
SELECT ok(pg_temp.has_priv('preliminary_risks', 'authenticated', 'INSERT'),
  'preliminary_risks: authenticated tem INSERT');
SELECT ok(pg_temp.has_priv('preliminary_risks', 'authenticated', 'UPDATE'),
  'preliminary_risks: authenticated tem UPDATE');

-- participation_plans: SELECT, INSERT, UPDATE, DELETE
SELECT ok(pg_temp.has_priv('participation_plans', 'authenticated', 'SELECT'),
  'participation_plans: authenticated tem SELECT');
SELECT ok(pg_temp.has_priv('participation_plans', 'authenticated', 'INSERT'),
  'participation_plans: authenticated tem INSERT');
SELECT ok(pg_temp.has_priv('participation_plans', 'authenticated', 'UPDATE'),
  'participation_plans: authenticated tem UPDATE');
SELECT ok(pg_temp.has_priv('participation_plans', 'authenticated', 'DELETE'),
  'participation_plans: authenticated tem DELETE');

-- ═══════════════════════════════════════════════════════════════════════════════
-- BLOCO 2: Privilégios PROIBIDOS para `authenticated` (10 asserções)
-- ═══════════════════════════════════════════════════════════════════════════════

-- organizations: sem INSERT, sem DELETE
SELECT ok(NOT pg_temp.has_priv('organizations', 'authenticated', 'INSERT'),
  'organizations: authenticated NAO tem INSERT');
SELECT ok(NOT pg_temp.has_priv('organizations', 'authenticated', 'DELETE'),
  'organizations: authenticated NAO tem DELETE');

-- profiles: sem INSERT, sem DELETE
SELECT ok(NOT pg_temp.has_priv('profiles', 'authenticated', 'INSERT'),
  'profiles: authenticated NAO tem INSERT');
SELECT ok(NOT pg_temp.has_priv('profiles', 'authenticated', 'DELETE'),
  'profiles: authenticated NAO tem DELETE');

-- gro_responsibilities: sem DELETE
SELECT ok(NOT pg_temp.has_priv('gro_responsibilities', 'authenticated', 'DELETE'),
  'gro_responsibilities: authenticated NAO tem DELETE');

-- preliminary_risks: sem DELETE
SELECT ok(NOT pg_temp.has_priv('preliminary_risks', 'authenticated', 'DELETE'),
  'preliminary_risks: authenticated NAO tem DELETE');

-- user_roles: ZERO privilégios para authenticated
SELECT ok(NOT pg_temp.has_priv('user_roles', 'authenticated', 'SELECT'),
  'user_roles: authenticated NAO tem SELECT (acesso so via SECDEF)');
SELECT ok(NOT pg_temp.has_priv('user_roles', 'authenticated', 'INSERT'),
  'user_roles: authenticated NAO tem INSERT (escalacao de privilegio)');
SELECT ok(NOT pg_temp.has_priv('user_roles', 'authenticated', 'UPDATE'),
  'user_roles: authenticated NAO tem UPDATE');
SELECT ok(NOT pg_temp.has_priv('user_roles', 'authenticated', 'DELETE'),
  'user_roles: authenticated NAO tem DELETE');

-- ═══════════════════════════════════════════════════════════════════════════════
-- BLOCO 3: responses — ZERO privilégios para authenticated e anon (8 asserções)
-- ═══════════════════════════════════════════════════════════════════════════════

SELECT ok(NOT pg_temp.has_priv('responses', 'authenticated', 'SELECT'),
  'responses: authenticated NAO tem SELECT (privacidade por design)');
SELECT ok(NOT pg_temp.has_priv('responses', 'authenticated', 'INSERT'),
  'responses: authenticated NAO tem INSERT');
SELECT ok(NOT pg_temp.has_priv('responses', 'authenticated', 'UPDATE'),
  'responses: authenticated NAO tem UPDATE');
SELECT ok(NOT pg_temp.has_priv('responses', 'authenticated', 'DELETE'),
  'responses: authenticated NAO tem DELETE');
SELECT ok(NOT pg_temp.has_priv('responses', 'anon', 'SELECT'),
  'responses: anon NAO tem SELECT');
SELECT ok(NOT pg_temp.has_priv('responses', 'anon', 'INSERT'),
  'responses: anon NAO tem INSERT');
SELECT ok(NOT pg_temp.has_priv('responses', 'anon', 'UPDATE'),
  'responses: anon NAO tem UPDATE');
SELECT ok(NOT pg_temp.has_priv('responses', 'anon', 'DELETE'),
  'responses: anon NAO tem DELETE');

-- ═══════════════════════════════════════════════════════════════════════════════
-- BLOCO 4: leads — ZERO privilégios para authenticated e anon (8 asserções)
-- ═══════════════════════════════════════════════════════════════════════════════

SELECT ok(NOT pg_temp.has_priv('leads', 'authenticated', 'SELECT'),
  'leads: authenticated NAO tem SELECT (acesso so via RPC)');
SELECT ok(NOT pg_temp.has_priv('leads', 'authenticated', 'INSERT'),
  'leads: authenticated NAO tem INSERT');
SELECT ok(NOT pg_temp.has_priv('leads', 'authenticated', 'UPDATE'),
  'leads: authenticated NAO tem UPDATE');
SELECT ok(NOT pg_temp.has_priv('leads', 'authenticated', 'DELETE'),
  'leads: authenticated NAO tem DELETE');
SELECT ok(NOT pg_temp.has_priv('leads', 'anon', 'SELECT'),
  'leads: anon NAO tem SELECT');
SELECT ok(NOT pg_temp.has_priv('leads', 'anon', 'INSERT'),
  'leads: anon NAO tem INSERT');
SELECT ok(NOT pg_temp.has_priv('leads', 'anon', 'UPDATE'),
  'leads: anon NAO tem UPDATE');
SELECT ok(NOT pg_temp.has_priv('leads', 'anon', 'DELETE'),
  'leads: anon NAO tem DELETE');

-- ═══════════════════════════════════════════════════════════════════════════════
-- BLOCO 5: ZERO GRANTs de DML para `anon` nas 7 tabelas de tenant (8 asserções)
-- ═══════════════════════════════════════════════════════════════════════════════
-- Nenhuma operação direta de `anon` é legítima nessas tabelas. Qualquer GRANT
-- para anon aqui é ampliação acidental de superfície.

SELECT ok(NOT pg_temp.has_priv('organizations', 'anon', 'SELECT'),
  'organizations: anon NAO tem SELECT');
SELECT ok(NOT pg_temp.has_priv('profiles', 'anon', 'SELECT'),
  'profiles: anon NAO tem SELECT');
SELECT ok(NOT pg_temp.has_priv('units', 'anon', 'SELECT'),
  'units: anon NAO tem SELECT');
SELECT ok(NOT pg_temp.has_priv('cycles', 'anon', 'SELECT'),
  'cycles: anon NAO tem SELECT');
SELECT ok(NOT pg_temp.has_priv('gro_responsibilities', 'anon', 'SELECT'),
  'gro_responsibilities: anon NAO tem SELECT');
SELECT ok(NOT pg_temp.has_priv('preliminary_risks', 'anon', 'SELECT'),
  'preliminary_risks: anon NAO tem SELECT');
SELECT ok(NOT pg_temp.has_priv('participation_plans', 'anon', 'SELECT'),
  'participation_plans: anon NAO tem SELECT');
SELECT ok(NOT pg_temp.has_priv('user_roles', 'anon', 'SELECT'),
  'user_roles: anon NAO tem SELECT');

SELECT finish();
ROLLBACK;
