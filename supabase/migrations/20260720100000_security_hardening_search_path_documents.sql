-- ============================================================================
-- ENDURECIMENTO DE SEGURANCA — search_path mutavel e policies de documents
-- ----------------------------------------------------------------------------
-- Corrige os itens reais apontados pelo scanner de seguranca (Lovable Basic
-- Security Scan, 20/07/2026):
--
--   1) "Function Search Path Mutable": funcoes SECURITY DEFINER / trigger sem
--      `SET search_path` fixo sao vulneraveis a search path hijacking (um
--      atacante com permissao de criar objetos em outro schema poderia
--      sombrear tabelas/funcoes referenciadas sem schema qualificado). Fixamos
--      `search_path = public` em todas as funcoes que ainda nao tinham.
--
--   2) "No controlled update/delete policies for stored documents": a tabela
--      `documents` tinha apenas policies de SELECT/INSERT. Com RLS habilitado,
--      a AUSENCIA de policy de UPDATE/DELETE ja bloqueia essas operacoes por
--      padrao do Postgres (fail-closed) — nao e uma vulnerabilidade ativa, mas
--      adicionamos policies explicitas para managers, deixando a intencao
--      auditavel em vez de depender do comportamento implicito.
--
-- Os demais avisos do scanner (respostas ilegíveis mesmo por membros
-- legitimos; KB/catalogo legivel por qualquer autenticado; funcoes SECURITY
-- DEFINER executaveis por anon/authenticated) sao comportamento INTENCIONAL
-- documentado nas Ondas 0-2 (anti-correlacao, k-anonimato, conteudo de
-- referencia nao-sensivel, pontos de entrada publicos do fluxo do
-- respondente) e nao sao alterados aqui.
-- ============================================================================

-- ── (1) search_path fixo em funcoes que ainda nao tinham ────────────────────

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE OR REPLACE FUNCTION public.crr_compute_levels()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.proposed_probability IS NOT NULL AND NEW.proposed_severity IS NOT NULL THEN
    NEW.initial_risk := NEW.proposed_probability * NEW.proposed_severity;
  END IF;
  IF NEW.residual_probability IS NOT NULL AND NEW.residual_severity IS NOT NULL THEN
    NEW.residual_risk := NEW.residual_probability * NEW.residual_severity;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.crr_guard_approval()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.status = 'approved' AND (OLD.status IS DISTINCT FROM 'approved') THEN
    IF coalesce(btrim(NEW.reviewer_name), '') = ''
       OR coalesce(btrim(NEW.activity), '') = ''
       OR coalesce(btrim(NEW.hazard_source), '') = ''
       OR coalesce(btrim(NEW.exposed_group), '') = ''
       OR coalesce(btrim(NEW.potential_harm), '') = ''
       OR NEW.proposed_probability IS NULL OR NEW.proposed_severity IS NULL
       OR NEW.residual_probability IS NULL OR NEW.residual_severity IS NULL THEN
      RAISE EXCEPTION 'approval_requires_human_review: revisor e contexto obrigatorios';
    END IF;
    NEW.reviewed_at := now();
  END IF;
  RETURN NEW;
END $$;

-- ── (2) Policies explicitas de UPDATE/DELETE para documents ─────────────────
-- Mesma regra ja usada para INSERT: apenas owner/admin/manager da organizacao.
DROP POLICY IF EXISTS documents_update_managers ON public.documents;
CREATE POLICY documents_update_managers ON public.documents
  FOR UPDATE TO authenticated
  USING (has_any_role(auth.uid(), organization_id, ARRAY['owner','admin','manager']::app_role[]))
  WITH CHECK (has_any_role(auth.uid(), organization_id, ARRAY['owner','admin','manager']::app_role[]));

DROP POLICY IF EXISTS documents_delete_managers ON public.documents;
CREATE POLICY documents_delete_managers ON public.documents
  FOR DELETE TO authenticated
  USING (has_any_role(auth.uid(), organization_id, ARRAY['owner','admin','manager']::app_role[]));
