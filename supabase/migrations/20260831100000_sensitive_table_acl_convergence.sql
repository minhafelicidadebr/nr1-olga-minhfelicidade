-- ============================================================================
-- R4.1 — ACL CANÔNICA DE TABELAS SENSÍVEIS (migration 41)
-- ============================================================================
-- ACHADO: as migrations anteriores deliberadamente não concederam DML direto
-- em responses, user_roles e leads, mas o default ACL da plataforma deixou
-- SELECT/INSERT/UPDATE/DELETE efetivos para anon e authenticated.
--
-- CONTRATO CANÔNICO DERIVADO DOS CALL SITES:
--   responses  | anon/authenticated | nenhum DML direto; submit_response RPC
--   user_roles | anon/authenticated | nenhum DML direto; helpers/RPCs SECDEF
--   leads      | anon/authenticated | nenhum DML direto; submit_lead e
--              |                    | admin_list_leads RPCs SECDEF
--
-- O acesso do servidor/service_role é preservado: esta migration não revoga
-- privilégios de service_role e não altera funções, RLS ou políticas.
-- A migration 20260827130000 já remove TRUNCATE/REFERENCES/TRIGGER; esta
-- migration trata exclusivamente dos quatro privilégios DML abaixo.
-- ============================================================================

REVOKE SELECT, INSERT, UPDATE, DELETE
  ON TABLE public.responses, public.user_roles, public.leads
  FROM anon, authenticated;

COMMENT ON TABLE public.responses IS
  'Tabela sensível: sem DML direto para anon/authenticated; escrita somente via submit_response SECURITY DEFINER; leitura somente via agregados SECURITY DEFINER.';

COMMENT ON TABLE public.user_roles IS
  'Tabela sensível: sem DML direto para anon/authenticated; gestão somente via RPCs/helpers SECURITY DEFINER com validação de papel.';

COMMENT ON TABLE public.leads IS
  'Tabela sensível: sem DML direto para anon/authenticated; submissão e backoffice somente via RPCs SECURITY DEFINER.';
