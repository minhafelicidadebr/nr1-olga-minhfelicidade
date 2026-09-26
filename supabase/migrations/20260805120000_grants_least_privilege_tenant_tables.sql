-- ============================================================================
-- GRANTS DE PRIVILÉGIO MÍNIMO — Tabelas de tenant
-- ============================================================================
-- ACHADO (Onda 2D, 05/08/2026):
--
--   clean local rebuild: privilégios ausentes — COMPROVADO
--   remote privilege origin: NÃO RECONCILIADO NESTA ONDA
--   probable schema drift: SIM
--
-- As 28 migrations anteriores contêm apenas 8 statements GRANT sobre tabelas
-- (control_catalog, org_controls, audit_events). As tabelas centrais de
-- tenant nunca receberam GRANT versionado. Um banco recriado do zero produz
-- "permission denied" para o papel `authenticated` em todas as operações
-- diretas (o erro é de privilégio, não de policy).
--
-- Esta migration concede o PRIVILÉGIO MÍNIMO necessário para que o código do
-- aplicativo funcione com o papel `authenticated`, conforme auditoria de uso
-- (scripts/audit-table-usage.sh, 05/08/2026) e análise de policies RLS.
--
-- REGRAS OBSERVADAS:
--   - Somente `authenticated`. Zero GRANTs para `anon`, `public` ou
--     `service_role` (o service_role ignora RLS via BYPASSRLS mas não deve
--     depender de GRANT explícito — se isso mudar, avaliar em outra onda).
--   - Nenhum GRANT ALL.
--   - Tabelas com acesso exclusivo por SECURITY DEFINER (user_roles,
--     responses, leads) NÃO recebem GRANT.
--   - DELETE concedido somente onde o código client-side executa `.delete()`.
--   - INSERT concedido somente onde o código client-side executa `.insert()`.
--
-- DÍVIDA REGISTRADA (não resolver nesta migration):
--   - cycles DELETE: pode causar cascade em responses (FK ON DELETE SET NULL
--     em responses.cycle_id). Comportamento atual do produto — aceito.
--   - participation_plans DELETE: pode apagar evidência de ação concluída.
--     Futura regra de produto deve impedir DELETE quando status='done'.
--   - EXECUTE em funções públicas herdado de PUBLIC (default PostgreSQL):
--     merece hardening próprio (REVOKE + GRANT seletivo). Não misturar com
--     esta correção de GRANT.
-- ============================================================================

-- ── organizations: SELECT + UPDATE (sem INSERT, sem DELETE) ──────────────────
-- INSERT é exclusivo de create_sst_organization (SECDEF).
-- DELETE não existe no produto; cascade destruiria units/cycles/responses.
GRANT SELECT, UPDATE ON public.organizations TO authenticated;

-- ── profiles: SELECT + UPDATE (sem INSERT, sem DELETE) ───────────────────────
-- INSERT é executado pelo trigger handle_new_user (SECDEF em auth.users).
-- DELETE é por cascade de auth.users.
GRANT SELECT, UPDATE ON public.profiles TO authenticated;

-- ── units: SELECT + INSERT + UPDATE + DELETE ─────────────────────────────────
-- Policy units_write_admins restringe escrita a owner/admin/manager.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.units TO authenticated;

-- ── cycles: SELECT + INSERT + UPDATE + DELETE ────────────────────────────────
-- Policy cycles_write_managers restringe escrita a owner/admin/manager.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cycles TO authenticated;

-- ── gro_responsibilities: SELECT + INSERT + UPDATE (sem DELETE) ──────────────
-- A UI faz upsert (INSERT + UPDATE). DELETE não existe — responsabilidades
-- são sobrescritas, não removidas.
GRANT SELECT, INSERT, UPDATE ON public.gro_responsibilities TO authenticated;

-- ── preliminary_risks: SELECT + INSERT + UPDATE (sem DELETE) ─────────────────
-- Riscos evidentes são encerrados por transição de status, não removidos.
-- DELETE removeria evidência exigida pela NR-1.
GRANT SELECT, INSERT, UPDATE ON public.preliminary_risks TO authenticated;

-- ── participation_plans: SELECT + INSERT + UPDATE + DELETE ───────────────────
-- O botão de lixeira na UI executa .delete(). Ver dívida acima sobre ações
-- com status='done'.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.participation_plans TO authenticated;

-- ── OMISSÕES DELIBERADAS (não são esquecimento) ─────────────────────────────
-- user_roles: acesso exclusivo por has_role/has_any_role (SECDEF) e pelas
--   RPCs de ingresso. GRANT direto seria vetor de escalação de privilégio.
-- responses: privacidade por design. Policy responses_no_select (qual=false)
--   nega SELECT; escrita exclusiva de submit_response (SECDEF).
-- leads: deny-by-default (zero policies). Inserção por submit_lead (SECDEF);
--   leitura por admin_list_leads (SECDEF + platform_admins allowlist).
