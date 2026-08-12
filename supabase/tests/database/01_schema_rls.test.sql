-- ============================================================================
-- Onda 2D · 01 — Integridade de schema e RLS habilitada
-- ----------------------------------------------------------------------------
-- Prova que as tabelas críticas existem e que RLS está ATIVA em todas elas.
-- RLS desabilitada em qualquer tabela de tenant é falha de contenção (P0).
-- ============================================================================
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(46);

-- ── Tabelas críticas existem ────────────────────────────────────────────────
SELECT has_table('public', 'organizations', 'organizations existe');
SELECT has_table('public', 'profiles', 'profiles existe');
SELECT has_table('public', 'user_roles', 'user_roles existe');
SELECT has_table('public', 'units', 'units existe');
SELECT has_table('public', 'cycles', 'cycles existe');
SELECT has_table('public', 'responses', 'responses existe');
SELECT has_table('public', 'invitations', 'invitations existe');
SELECT has_table('public', 'risk_scores', 'risk_scores existe');
SELECT has_table('public', 'audit_events', 'audit_events existe');
SELECT has_table('public', 'leads', 'leads existe');
SELECT has_table('public', 'runtime_gates', 'runtime_gates existe');
SELECT has_table('public', 'contextual_risk_reviews', 'contextual_risk_reviews existe');
SELECT has_table('public', 'gro_responsibilities', 'gro_responsibilities existe (Onda 2)');
SELECT has_table('public', 'preliminary_risks', 'preliminary_risks existe (Onda 2)');
SELECT has_table('public', 'participation_plans', 'participation_plans existe (Onda 2)');

-- ── RLS habilitada em TODAS as tabelas de tenant ────────────────────────────
SELECT is(relrowsecurity, true, 'RLS ativa em ' || relname)
FROM pg_class
WHERE relnamespace = 'public'::regnamespace
  AND relkind = 'r'
  AND relname IN (
    'organizations','profiles','user_roles','units','cycles','responses',
    'invitations','risk_scores','audit_events','leads','runtime_gates',
    'contextual_risk_reviews','gro_responsibilities','preliminary_risks',
    'participation_plans','documents','action_items','org_controls',
    'membership_invites','subscriptions','subscription_events','plans',
    'platform_admins','estrategia_messages','kb_chunks','kb_documents',
    'ergonomic_assessments','risk_criteria_versions','sector_benchmarks',
    'instrument_versions','instrument_definitions'
  );

SELECT finish();
ROLLBACK;
