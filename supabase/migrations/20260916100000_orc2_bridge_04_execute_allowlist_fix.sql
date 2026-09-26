-- ============================================================================
-- ORC2_BRIDGE_04_EXECUTE_ALLOWLIST_FIX — forward-only correction
-- ============================================================================
-- ACHADO (H2, 16/09/2026, descoberto por 10_execute_allowlist.test.sql em
-- execução local de bateria completa — CI anterior nunca chegou a este
-- arquivo porque 19_operational_gro_evidence_chain abortava antes por outro
-- motivo, já corrigido separadamente):
--
--   `ORC2_BRIDGE_01_SECURITY` (20260915120000) inclui, no array de RPCs de
--   aplicação concedidas a `authenticated`:
--       'public.is_platform_admin(uuid)'
--       'public.kb_chunks_pending_embeddings()'
--
--   Isso contradiz a decisão explícita já registrada em
--   `20260824120000_secdef_execute_allowlist_convergence.sql`, bloco (e):
--
--     "SEM GRANT para cliente — deliberado (invocáveis apenas por dentro de
--      SECURITY DEFINER pertencente a postgres, ou por acesso direto ao
--      banco): is_platform_admin(uuid), audit_hash_body(...)"
--
--   e bloco (d), que documenta `kb_chunks_pending_embeddings` como uma das
--   três funções de retrieval que "NÃO são concedidas a anon nem a
--   authenticated" — reservadas a `service_role`/`supabaseAdmin`.
--
-- CAUSA-RAIZ PROVÁVEL: `is_platform_admin` já havia sido re-concedida a
-- `authenticated` de forma independente pela própria linhagem de migrations
-- do Lovable (`20260908234810`, não autorada pelo ORC-1/ORC-2). O bridge 01
-- foi escrito para ser um no-op seguro sobre um estado desconhecido do
-- projeto público e, ao incluir essas duas assinaturas na allowlist
-- consolidada, reafirmou acidentalmente uma concessão que já era dívida
-- registrada, em vez de corrigi-la.
--
-- IMPACTO: `is_platform_admin(uuid)` e `kb_chunks_pending_embeddings()` são
-- SECURITY DEFINER; `is_platform_admin` verifica apenas pertencimento a
-- `platform_admins` e não vaza dados por si só (mitigação por profundidade),
-- mas a superfície de EXECUTE direto por `authenticated` é, de novo, um
-- privilégio acidental — exatamente a classe de problema que a migration
-- 20260824120000 foi escrita para eliminar. `kb_chunks_pending_embeddings`
-- não deve ser invocável fora do pipeline de embeddings do servidor.
--
-- ESCOPO: revoga EXECUTE dessas duas funções de `authenticated` (e de
-- `PUBLIC`/`anon` por segurança, caso tenham herdado concessão por qualquer
-- outro caminho), preservando `service_role`. Não altera nenhuma migration
-- histórica, não remove dados, não afeta nenhuma RPC atualmente chamada pelo
-- frontend publicado (nenhum call site em `src/` invoca estas duas funções
-- fora do backend/servidor — ver scripts/smoke-wave-a.mjs, que já espera
-- `authenticated NAO executa` para ambas).
-- ============================================================================

BEGIN;

DO $$
BEGIN
  IF to_regprocedure('public.is_platform_admin(uuid)') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.is_platform_admin(uuid) FROM PUBLIC, anon, authenticated';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.is_platform_admin(uuid) TO service_role';
  END IF;
  IF to_regprocedure('public.kb_chunks_pending_embeddings()') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.kb_chunks_pending_embeddings() FROM PUBLIC, anon, authenticated';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.kb_chunks_pending_embeddings() TO service_role';
  END IF;
END $$;

-- ── POSTCONDITION ────────────────────────────────────────────────────────────
DO $$
BEGIN
  IF has_function_privilege('authenticated', 'public.is_platform_admin(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'orc2_bridge_04_postcondition_failed: authenticated still executes is_platform_admin';
  END IF;
  IF has_function_privilege('authenticated', 'public.kb_chunks_pending_embeddings()', 'EXECUTE') THEN
    RAISE EXCEPTION 'orc2_bridge_04_postcondition_failed: authenticated still executes kb_chunks_pending_embeddings';
  END IF;
END $$;

COMMIT;
