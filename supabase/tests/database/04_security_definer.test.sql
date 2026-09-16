-- ============================================================================
-- Onda 2D · 04 — Funções SECURITY DEFINER: privilégio e search_path fixo
-- ----------------------------------------------------------------------------
-- Uma função SECURITY DEFINER sem `search_path` fixo é vetor de escalação de
-- privilégio (o chamador pode plantar um objeto homônimo num schema que
-- venha antes no path). Toda função SECDEF deste projeto deve fixar o path.
-- ============================================================================
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(12);

-- ── Toda função SECDEF do schema public tem search_path fixo ────────────────
SELECT is(
  (SELECT count(*)::int
     FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace
      AND p.prosecdef
      AND NOT EXISTS (
        SELECT 1 FROM pg_depend d
         WHERE d.objid = p.oid AND d.deptype = 'e')
      AND (p.proconfig IS NULL
           OR NOT EXISTS (
             SELECT 1 FROM unnest(p.proconfig) c
              WHERE c LIKE 'search_path=%'))),
  0,
  'nenhuma funcao SECURITY DEFINER do app sem search_path fixo'
);

-- ── Funções sensíveis são de fato SECURITY DEFINER ─────────────────────────
-- NOTA: `pg_depend deptype='e'` exclui funcoes pertencentes a extensoes.
-- Sem isso, o proprio pgTAP (que define `has_role(name)`, nao SECDEF) colide
-- com a funcao homonima do aplicativo e falseia o resultado.
SELECT is(
  (SELECT bool_and(p.prosecdef)
     FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace
      AND NOT EXISTS (
        SELECT 1 FROM pg_depend d
         WHERE d.objid = p.oid AND d.deptype = 'e')
      AND p.proname IN (
        'current_org','has_any_role','has_role',
        'submit_response','submit_lead','invitation_lookup',
        'compute_cycle_risk','append_audit_event','verify_audit_chain',
        'cycle_response_counts','dashboard_response_count',
        'gate_enabled','is_platform_admin','am_i_platform_admin',
        'admin_list_leads','join_org_by_invite_code','accept_membership_invite'
      )),
  true,
  'todas as funcoes sensiveis do app sao SECURITY DEFINER'
);

-- ── Presença individual das funções críticas de contenção ──────────────────
SELECT has_function('public', 'gate_enabled', ARRAY['text'],
  'gate_enabled existe (gate acionavel do motor de risco)');
SELECT has_function('public', 'compute_cycle_risk', ARRAY['uuid'],
  'compute_cycle_risk existe');
SELECT has_function('public', 'submit_response', ARRAY['text', 'jsonb'],
  'submit_response existe com assinatura (token, answers)');
SELECT has_function('public', 'invitation_lookup', ARRAY['text'],
  'invitation_lookup existe (lookup reduzido, sem PII)');
SELECT has_function('public', 'verify_audit_chain', ARRAY[]::text[],
  'verify_audit_chain existe');
SELECT has_function('public', 'current_org', ARRAY[]::text[],
  'current_org existe');

-- ── Gate do motor de risco existe como dado, nao como GUC ──────────────────
SELECT has_table('public', 'runtime_gates',
  'runtime_gates existe (gate acionavel, nao GUC de superusuario)');
SELECT has_column('public', 'runtime_gates', 'enabled',
  'runtime_gates.enabled existe');

-- ── runtime_gates: RLS sem policy de escrita para authenticated ────────────
SELECT is(
  (SELECT count(*)::int FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'runtime_gates'
      AND cmd IN ('INSERT','UPDATE','DELETE','ALL')),
  0,
  'runtime_gates NAO tem policy de escrita (somente leitura via RLS)'
);

-- ── leads: deny-by-default (nenhuma policy para anon/authenticated) ─────────
SELECT is(
  (SELECT count(*)::int FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'leads'),
  0,
  'leads nao tem policy alguma (deny-by-default; acesso so via RPC/service_role)'
);

SELECT finish();
ROLLBACK;
