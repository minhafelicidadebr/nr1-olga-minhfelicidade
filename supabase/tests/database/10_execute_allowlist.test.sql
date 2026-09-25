-- ============================================================================
-- Wave A · 10 — EXECUTE ALLOWLIST (convergência de linhagem de segurança)
-- ----------------------------------------------------------------------------
-- Prova que a superfície de execução de funções é uma ALLOWLIST DECIDIDA, e
-- não o default do PostgreSQL (que concede EXECUTE a PUBLIC).
--
-- Antes da migration 20260824120000, 37 das 38 funções de aplicação eram
-- executáveis por `anon`. Este arquivo é o teste regressivo dessa correção.
--
-- Escopo do universo testado: funções de `public`, prokind='f', que NÃO
-- pertencem a extensão (a extensão `vector` vive em public) e que NÃO retornam
-- `trigger` (funções de trigger não podem ser invocadas diretamente).
-- ============================================================================
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(24);

-- ── Universo de funções de aplicação invocáveis ─────────────────────────────
CREATE OR REPLACE VIEW pg_temp.app_fn AS
  SELECT p.oid, p.proname, p.oid::regprocedure::text AS sig
    FROM pg_proc p
   WHERE p.pronamespace = 'public'::regnamespace
     AND p.prokind = 'f'
     AND p.prorettype <> 'trigger'::regtype
     AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e');

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO 1: PUBLIC não executa nada (2 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
-- NOTA: este bloco é o mecanismo REAL de prevenção de regressão.
-- `ALTER DEFAULT PRIVILEGES ... REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC` não
-- fecha funções futuras (o ACL padrão embutido, que concede EXECUTE a PUBLIC,
-- é a base do merge — verificado empiricamente; ver PASSO 3 da migration
-- 20260824120000). Portanto a garantia é este teste: qualquer função nova
-- criada sem REVOKE explícito derruba o gate.
SELECT ok((SELECT count(*) FROM pg_temp.app_fn) >= 30,
  'universo de funcoes de aplicacao foi resolvido (>= 30 funcoes)');

SELECT is(
  (SELECT count(*)::int FROM pg_temp.app_fn f
    WHERE has_function_privilege('public', f.oid, 'EXECUTE')),
  0,
  'ZERO funcoes de aplicacao executaveis por PUBLIC'
);

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO 2: superfície anon é exatamente a allowlist pública (2 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
-- REAL-PILOT-ACTIVATION: submit_real_pilot_response adiciona-se
-- deliberadamente a esta allowlist. E o caminho publico de submissao
-- para um ciclo cuja pilot_activations chegou a status=activated —
-- autenticacao por token de convite, igual a submit_canonical_response,
-- nao por sessao.
-- SCIENTIFIC_REVIEW_LINKS (SRL-1): scientific_review_lookup e
-- submit_scientific_review adicionam-se deliberadamente a esta allowlist.
-- E o caminho publico do link de revisao cientifica externa — autenticacao
-- por token bearer (hash-only, nunca persistido em claro), sem sessao, sem
-- acesso a dashboard/tenant/worker data. Nenhuma outra funcao nova desta
-- wave e anon-executavel: create/revoke/list/register_scientific_review_*
-- exigem authenticated + platform-admin, avaliado dentro da funcao.
SELECT is(
  (SELECT array_agg(DISTINCT f.proname::text ORDER BY f.proname::text)
     FROM pg_temp.app_fn f
    WHERE has_function_privilege('anon', f.oid, 'EXECUTE')),
  ARRAY['find_org_by_invite_code','invitation_lookup','scientific_review_lookup',
        'submit_canonical_response','submit_lead','submit_real_pilot_response',
        'submit_response','submit_scientific_review']::text[],
  'anon executa EXATAMENTE as 8 funcoes da superficie publica'
);

SELECT is(
  (SELECT count(*)::int FROM pg_temp.app_fn f
    WHERE has_function_privilege('anon', f.oid, 'EXECUTE')
      AND f.proname NOT IN ('find_org_by_invite_code','invitation_lookup',
                            'scientific_review_lookup','submit_canonical_response',
                            'submit_lead','submit_real_pilot_response',
                            'submit_response','submit_scientific_review')),
  0,
  'nenhuma funcao fora da superficie publica e executavel por anon'
);

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO 3: anon não alcança funções sensíveis, uma a uma (8 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
SELECT ok(NOT has_function_privilege('anon', 'public.compute_cycle_risk(uuid)', 'EXECUTE'),
  'anon NAO executa compute_cycle_risk');
SELECT ok(NOT has_function_privilege('anon', 'public.admin_list_leads(integer)', 'EXECUTE'),
  'anon NAO executa admin_list_leads');
SELECT ok(NOT has_function_privilege('anon', 'public.create_membership_invite(uuid,text,public.app_role,integer)', 'EXECUTE'),
  'anon NAO executa create_membership_invite');
SELECT ok(NOT has_function_privilege('anon', 'public.accept_membership_invite(text)', 'EXECUTE'),
  'anon NAO executa accept_membership_invite');
SELECT ok(NOT has_function_privilege('anon', 'public.provision_subscription(uuid,text)', 'EXECUTE'),
  'anon NAO executa provision_subscription');
SELECT ok(NOT has_function_privilege('anon', 'public.append_audit_event(text,text,text,jsonb)', 'EXECUTE'),
  'anon NAO executa append_audit_event');
SELECT ok(NOT has_function_privilege('anon', 'public.next_document_version(uuid,public.document_kind,uuid)', 'EXECUTE'),
  'anon NAO executa next_document_version');
SELECT ok(NOT has_function_privilege('anon', 'public.match_kb_chunks(public.vector,integer)', 'EXECUTE'),
  'anon NAO executa match_kb_chunks');

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO 4: authenticated não ganha funções de servidor/internas (5 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
SELECT ok(NOT has_function_privilege('authenticated', 'public.seed_synthetic_rc1()', 'EXECUTE'),
  'authenticated NAO executa seed_synthetic_rc1');
SELECT ok(NOT has_function_privilege('authenticated', 'public.is_platform_admin(uuid)', 'EXECUTE'),
  'authenticated NAO executa is_platform_admin (so por dentro de SECDEF)');
SELECT ok(NOT has_function_privilege('authenticated',
    'public.audit_hash_body(text,uuid,uuid,text,text,text,jsonb,timestamptz)', 'EXECUTE'),
  'authenticated NAO executa audit_hash_body (interna do hash-chain)');
SELECT ok(NOT has_function_privilege('authenticated', 'public.match_kb_chunks(public.vector,integer)', 'EXECUTE'),
  'authenticated NAO executa match_kb_chunks (retrieval e de servidor)');
SELECT ok(NOT has_function_privilege('authenticated', 'public.kb_chunks_pending_embeddings()', 'EXECUTE'),
  'authenticated NAO executa kb_chunks_pending_embeddings');

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO 4b: decisão explícita sobre service_role (2 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
-- service_role herdava EXECUTE de PUBLIC. A migration de convergência
-- PRESERVA seu privilégio efetivo em vez de revogá-lo: ele já ignora RLS via
-- BYPASSRLS, então restringir ACL de função não reduziria seu alcance, apenas
-- quebraria o backend. O controle real é a custódia da chave.
-- Estas asserções tornam a decisão visível e regressiva (se alguém revogar por
-- engano, o teste aponta a mudança de contrato em vez de o app falhar em prod).
SELECT is(
  (SELECT count(*)::int FROM pg_temp.app_fn f
    WHERE NOT has_function_privilege('service_role', f.oid, 'EXECUTE')),
  0,
  'service_role mantem EXECUTE em todas as funcoes de aplicacao (decisao explicita)'
);
SELECT ok(has_function_privilege('service_role', 'public.seed_synthetic_rc1()', 'EXECUTE'),
  'service_role executa seed_synthetic_rc1 (caminho de reseed da demonstracao)');

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO 5: dependências de RLS preservadas (3 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
-- Regressão crítica: policies avaliam estas funções com o privilégio do
-- chamador. Revogá-las quebraria TODO o acesso do app.
SELECT ok(has_function_privilege('authenticated', 'public.current_org()', 'EXECUTE'),
  'authenticated EXECUTA current_org (dependencia de policy de RLS)');
SELECT ok(has_function_privilege('authenticated',
    'public.has_any_role(uuid,uuid,public.app_role[])', 'EXECUTE'),
  'authenticated EXECUTA has_any_role (dependencia de policy de RLS)');
SELECT is(
  (SELECT count(*)::int
     FROM pg_policies pol
     JOIN pg_proc p ON p.pronamespace = 'public'::regnamespace
    WHERE pol.schemaname = 'public'
      AND (COALESCE(pol.qual,'') || ' ' || COALESCE(pol.with_check,'')) LIKE '%' || p.proname || '(%'
      AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')),
  0,
  'toda funcao referenciada em policy de RLS e executavel por authenticated'
);

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO 6: search_path e funções de trigger (2 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
-- Cobertura mais ampla que 04 (que exigia search_path apenas nas SECDEF).
SELECT is(
  (SELECT count(*)::int
     FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace
      AND p.prokind = 'f'
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
      AND (p.proconfig IS NULL
           OR NOT EXISTS (SELECT 1 FROM unnest(p.proconfig) c WHERE c LIKE 'search_path=%'))),
  0,
  'TODA funcao de aplicacao (SECDEF ou nao) tem search_path fixo'
);

-- As funções deixadas fora do REVOKE continuam sendo apenas trigger functions.
SELECT is(
  (SELECT array_agg(p.proname::text ORDER BY p.proname::text)
     FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace
      AND p.prorettype = 'trigger'::regtype
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')),
  ARRAY['crr_compute_levels','crr_guard_approval','document_stamp_classification',
        'generate_invite_code','handle_new_user','org_apply_environment_classification',
        'org_guard_classification','touch_public_lead_chat_session','touch_runtime_gate',
        'touch_updated_at']::text[],
  'conjunto de trigger functions e o esperado (nao invocaveis diretamente)'
);

SELECT finish();
ROLLBACK;
