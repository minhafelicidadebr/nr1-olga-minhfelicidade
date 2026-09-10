-- ============================================================================
-- CONVERGÊNCIA DE LINHAGEM DE SEGURANÇA — EXECUTE ALLOWLIST + search_path
-- ============================================================================
-- CONTEXTO (Wave A · RC1 Synthetic-Real, 24/08/2026)
--
-- Duas linhagens de hardening existiam em paralelo no histórico do projeto:
--
--   L1 (presente neste repositório, migrations 29/30):
--       - GRANT de privilégio mínimo nas tabelas de tenant;
--       - profiles.organization_id imutável para `authenticated`
--         (UPDATE column-level restrito a persona/sector).
--
--   L2 (presente em snapshot posterior, ausente aqui):
--       - hardening de SECURITY DEFINER;
--       - allowlist de EXECUTE;
--       - search_path fixo.
--
-- DECISÃO: convergência forward-only. Nenhuma migration histórica é reescrita.
-- L1 é preservada integralmente (verificada por 00_grants_precondition e
-- 09_profile_tenant_immutability, 72 asserções). L2 é aplicada aqui.
--
-- ACHADO MATERIAL VERIFICADO NO BANCO LIMPO (24/08/2026):
--
--   Das 38 funções de aplicação em `public`, 37 eram executáveis por PUBLIC —
--   isto é, por `anon` — porque o PostgreSQL concede EXECUTE a PUBLIC por
--   padrão e apenas `create_sst_organization` tinha REVOKE explícito
--   (migration 20260516160759). Consequências comprovadas:
--
--     anon podia chamar admin_list_leads, create_membership_invite,
--     accept_membership_invite, provision_subscription, compute_cycle_risk,
--     compute_control_divergences, next_document_version, match_kb_chunks,
--     kb_chunks_pending_embeddings, verify_audit_chain, append_audit_event.
--
--   Várias dessas funções são SECURITY DEFINER e checam autorização
--   internamente (auth.uid(), has_any_role, is_platform_admin), portanto o
--   impacto real é limitado por defesa em profundidade — mas a superfície de
--   ataque existia e o GRANT era acidental, não decidido. A dívida estava
--   registrada na migration 29 ("EXECUTE em funções públicas herdado de
--   PUBLIC (default PostgreSQL): merece hardening próprio").
--
--   Além disso `audit_hash_body` era a única função de aplicação sem
--   search_path fixo.
--
-- ESCOPO DESTA MIGRATION:
--   1. search_path fixo em toda função de aplicação que ainda não o tinha.
--   2. REVOKE de EXECUTE de PUBLIC/anon/authenticated em todas as funções de
--      aplicação invocáveis.
--   3. Default privileges: funções futuras nascem fechadas para PUBLIC.
--   4. GRANT seletivo conforme allowlist derivada dos call sites reais.
--
-- NÃO ESTÁ NO ESCOPO (intencional):
--   - funções de extensão (a extensão `vector` vive em `public` com 118
--     funções; revogar EXECUTE nelas quebraria operadores e índices);
--   - funções que retornam `trigger` (crr_compute_levels, crr_guard_approval,
--     generate_invite_code, handle_new_user, touch_runtime_gate,
--     touch_updated_at). PostgreSQL não permite invocá-las diretamente
--     ("trigger functions can only be called as triggers") e o privilégio de
--     EXECUTE de função de trigger é verificado na criação do trigger, não a
--     cada linha. Revogar não aumenta segurança e arrisca quebrar o trigger
--     de auth.users (signup). Ficam fora, com asserção de que continuam
--     sendo apenas trigger functions;
--   - privilégios de service_role em ambiente remoto (proibido nesta wave).
-- ============================================================================

-- ── PASSO 1: search_path fixo em toda função de aplicação ───────────────────
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
      FROM pg_proc p
     WHERE p.pronamespace = 'public'::regnamespace
       AND p.prokind = 'f'
       AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
       AND (p.proconfig IS NULL
            OR NOT EXISTS (SELECT 1 FROM unnest(p.proconfig) c WHERE c LIKE 'search_path=%'))
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public', r.sig);
    RAISE NOTICE 'search_path fixado: %', r.sig;
  END LOOP;
END $$;

-- ── PASSO 2: fechar EXECUTE de todas as funções de aplicação ────────────────
-- Alvo: funções normais (prokind='f') de `public`, não pertencentes a extensão
-- e que não retornam `trigger`.
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
      FROM pg_proc p
     WHERE p.pronamespace = 'public'::regnamespace
       AND p.prokind = 'f'
       AND p.prorettype <> 'trigger'::regtype
       AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', r.sig);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon', r.sig);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM authenticated', r.sig);
    -- service_role: privilégio efetivo PRESERVADO exatamente como estava.
    -- Ele o herdava de PUBLIC; sem este GRANT o REVOKE acima o removeria e
    -- quebraria o backend (supabaseAdmin) sem ganho de segurança — service_role
    -- já ignora RLS via BYPASSRLS, logo restringir EXECUTE não reduz o que ele
    -- alcança. O controle que importa para service_role é a custódia da chave,
    -- não a ACL de função. Reduzir esse conjunto é decisão de outra onda, com
    -- inventário completo dos call sites de servidor.
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', r.sig);
  END LOOP;
END $$;

-- ── PASSO 3: como impedir a REGRESSÃO em migrations futuras ─────────────────
--
-- ACHADO TÉCNICO (verificado neste banco, PostgreSQL 17 do Supabase local):
--   `ALTER DEFAULT PRIVILEGES ... REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC`
--   NÃO fecha funções futuras. Comprovação executada:
--
--     ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
--       GRANT EXECUTE ON FUNCTIONS TO anon;              -- entrada armazenada
--     CREATE FUNCTION public.tmp_probe4() ...            -- função nova
--     -- proacl resultante: {=X/postgres, postgres=X/postgres, anon=X/postgres}
--     --                     ^^^^^^^^^^^ PUBLIC continua presente
--
--   `get_user_default_acl` faz merge das entradas de pg_default_acl SOBRE o
--   ACL padrão embutido (`acldefault`), que concede EXECUTE a PUBLIC. As
--   entradas de default privileges só ADICIONAM concessões; não removem a
--   concessão embutida a PUBLIC. Portanto essa cláusula seria um controle
--   declarativo sem efeito — exatamente o que este projeto não aceita.
--
-- MECANISMO REAL DE PROTEÇÃO CONTRA REGRESSÃO:
--   `supabase/tests/database/10_execute_allowlist.test.sql` afirma que ZERO
--   funções de aplicação são executáveis por PUBLIC e que a superfície `anon`
--   é exatamente a allowlist pública. Qualquer migration futura que crie uma
--   função sem fechá-la quebra o gate de testes. O controle é executável, e
--   não uma declaração de intenção.

-- ── PASSO 4: allowlist ──────────────────────────────────────────────────────
-- (a) SUPERFÍCIE PÚBLICA (anon + authenticated)
--     Fluxo do respondente e captação de lead. Cada função valida token/payload
--     internamente e não devolve PII (ver 08_public_functions.test.sql).
GRANT EXECUTE ON FUNCTION public.invitation_lookup(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_response(text, jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_lead(text, text, integer, text, text, text, text)
  TO anon, authenticated;
-- Lookup pré-login do signup do gestor (src/routes/signup.manager.tsx):
-- devolve apenas name + sectors, sem PII.
GRANT EXECUTE ON FUNCTION public.find_org_by_invite_code(text) TO anon, authenticated;

-- (b) DEPENDÊNCIAS DE RLS
--     Expressões de policy são avaliadas com os privilégios do chamador.
--     Sem estes dois GRANTs, toda policy que usa current_org()/has_any_role()
--     falha com "permission denied for function" e o app quebra por completo.
GRANT EXECUTE ON FUNCTION public.current_org() TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_any_role(uuid, uuid, public.app_role[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, uuid, public.app_role) TO authenticated;

-- (c) RPCs DE APLICAÇÃO (authenticated) — derivadas dos call sites reais
GRANT EXECUTE ON FUNCTION public.create_sst_organization(text, text, text, public.cycle_instrument) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_org_by_invite_code(text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_membership_invite(uuid, text, public.app_role, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_membership_invite(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_membership_invites(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.am_i_platform_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_leads(integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.append_audit_event(text, text, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_audit_chain() TO authenticated;
GRANT EXECUTE ON FUNCTION public.gate_enabled(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.compute_cycle_risk(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.compute_control_divergences(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.dashboard_response_count() TO authenticated;
GRANT EXECUTE ON FUNCTION public.cycle_response_counts() TO authenticated;
GRANT EXECUTE ON FUNCTION public.instrument_version_approved(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.instrument_version_item_ids(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.instrument_version_status(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.provision_subscription(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_entitlements() TO authenticated;
GRANT EXECUTE ON FUNCTION public.next_document_version(uuid, public.document_kind, uuid) TO authenticated;

-- (d) SERVIDOR (service_role) — já coberto pelo PASSO 2 (privilégio preservado).
--     Consumidores conhecidos: retrieval da base de conhecimento
--     (match_kb_chunks, search_kb_chunks_text, kb_chunks_pending_embeddings)
--     chamado por supabaseAdmin em src/lib/estrategia.functions.ts. Estas três
--     NÃO são concedidas a anon nem a authenticated.

-- (e) SEM GRANT para cliente — deliberado (invocáveis apenas por dentro de
--     SECURITY DEFINER pertencente a postgres, ou por acesso direto ao banco):
--       is_platform_admin(uuid)   — usada dentro de am_i_platform_admin/admin_list_leads
--       audit_hash_body(...)      — usada dentro de append_audit_event

COMMENT ON FUNCTION public.current_org() IS
  'Tenant do usuário corrente. EXECUTE para authenticated é OBRIGATÓRIO: policies de RLS a chamam com os privilégios do chamador.';
