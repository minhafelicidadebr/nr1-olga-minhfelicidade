-- ============================================================================
-- SYNTHETIC BOUNDARY — classificação de dados como regra de domínio nativa
-- ============================================================================
-- OBJETIVO (Wave A · RC1 Synthetic-Real)
--
-- Permitir que a MESMA aplicação, as MESMAS tabelas, as MESMAS policies de RLS
-- e as MESMAS RPCs hospedem tenants sintéticos (demonstração pública) e, no
-- futuro, tenants reais — sem banco paralelo, sem mock e sem arquitetura de
-- demo separada.
--
-- A única diferença deliberada entre a demonstração e a operação real é a
-- CLASSIFICAÇÃO DO DADO, e ela vive no domínio, não na UI.
--
-- MODELO
--   organizations.data_classification  SYNTHETIC | REAL
--   organizations.environment_class    DEMO | TEST | PRODUCTION
--
-- INVARIANTES IMPLEMENTADAS AQUI
--   I1. Classificação é imutável pela API: nenhum papel de cliente
--       (anon/authenticated) pode ler-escrever data_classification nem
--       environment_class. Duas camadas independentes: GRANT column-level e
--       trigger guard.
--   I2. Backend de demonstração é fail-closed: com o gate
--       `synthetic_environment` ligado, TODA organização nasce
--       SYNTHETIC/DEMO, inclusive por signup normal. Não existe caminho para
--       criar tenant REAL num backend de demonstração.
--   I3. Documentos herdam a classificação da organização no momento da
--       geração e ela é imutável. Habilita marca d'água
--       "DEMONSTRAÇÃO — DADOS SINTÉTICOS" sem lógica de UI adivinhando.
--   4. Billing real é bloqueado para tenant sintético: apenas planos de preço
--       zero (sandbox) podem ser provisionados.
--   I5. Analytics e IA podem excluir/reconhecer dado sintético por consulta
--       de servidor, não por convenção de nome.
--
-- FORA DE ESCOPO DESTA MIGRATION (Waves C/D)
--   - renderização da marca d'água no PDF;
--   - UI de badge sintético;
--   - camada de ferramentas da Sra. EstratégIA;
--   - reset/reseed operacional da demonstração.
--   O que existe aqui é a fundação de domínio que essas camadas consomem.
--
-- COMPATIBILIDADE
--   Aditiva. `data_classification` recebe DEFAULT 'REAL' para preservar a
--   semântica das linhas e dos testes existentes (organizações já criadas são
--   reais por definição). O caminho sancionado para criar tenant sintético é
--   explícito (seed/RPC) ou automático via gate de ambiente.
-- ============================================================================

-- ── Enums ───────────────────────────────────────────────────────────────────
DO $$ BEGIN
  CREATE TYPE public.data_classification AS ENUM ('SYNTHETIC', 'REAL');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.environment_class AS ENUM ('DEMO', 'TEST', 'PRODUCTION');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ── Colunas na organização (fonte única de verdade do tenant) ───────────────
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS data_classification public.data_classification
    NOT NULL DEFAULT 'REAL';

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS environment_class public.environment_class
    NOT NULL DEFAULT 'PRODUCTION';

CREATE INDEX IF NOT EXISTS organizations_data_classification_idx
  ON public.organizations (data_classification);

COMMENT ON COLUMN public.organizations.data_classification IS
  'SYNTHETIC = dados fictícios de demonstração. REAL = dados de operação. Imutável pela API.';
COMMENT ON COLUMN public.organizations.environment_class IS
  'DEMO | TEST | PRODUCTION. Imutável pela API.';

-- ── Gate de ambiente ────────────────────────────────────────────────────────
INSERT INTO public.runtime_gates (key, description) VALUES (
  'synthetic_environment',
  'Backend de demonstração: toda organização criada nasce SYNTHETIC/DEMO, inclusive por signup. Deve permanecer DESLIGADO em producao real.'
) ON CONFLICT (key) DO NOTHING;

-- ── I2: fail-closed no INSERT quando o ambiente é sintético ─────────────────
CREATE OR REPLACE FUNCTION public.org_apply_environment_classification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.gate_enabled('synthetic_environment') THEN
    NEW.data_classification := 'SYNTHETIC';
    NEW.environment_class   := 'DEMO';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_org_apply_environment_classification ON public.organizations;
CREATE TRIGGER trg_org_apply_environment_classification
  BEFORE INSERT ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.org_apply_environment_classification();

-- ── I1: classificação imutável — camada 1 (trigger guard) ───────────────────
-- Vale para qualquer caminho, inclusive se um GRANT for reintroduzido por
-- engano no futuro. `current_user` é `authenticated`/`anon` sob PostgREST e
-- `postgres` dentro de função SECURITY DEFINER pertencente a postgres.
CREATE OR REPLACE FUNCTION public.org_guard_classification()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF (NEW.data_classification IS DISTINCT FROM OLD.data_classification
      OR NEW.environment_class IS DISTINCT FROM OLD.environment_class)
     AND current_user IN ('authenticated', 'anon')
  THEN
    RAISE EXCEPTION 'data_classification_immutable: classificação de dados não pode ser alterada pela API'
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_org_guard_classification ON public.organizations;
CREATE TRIGGER trg_org_guard_classification
  BEFORE UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.org_guard_classification();

-- ── I1: classificação imutável — camada 2 (GRANT column-level) ──────────────
-- A migration 29 concedeu UPDATE de TABELA em organizations. Mesma classe de
-- defeito corrigida em profiles pela migration 30: a policy org_update_admins
-- restringe a LINHA, não as COLUNAS. Aplica-se aqui a mesma correção,
-- com a allowlist derivada do único call site de escrita do cliente
-- (src/routes/_authenticated.company.tsx: name, cnpj, sector, headcount,
-- sectors, instrument).
REVOKE UPDATE ON public.organizations FROM authenticated;
GRANT UPDATE (name, cnpj, sector, headcount, sectors, instrument)
  ON public.organizations TO authenticated;
-- Colunas propositalmente FORA da allowlist:
--   id, created_at, updated_at          — identidade/auditoria
--   plan, status, lead_id, contract_ref — funil comercial (backoffice)
--   invite_code                         — gerado por trigger
--   data_classification, environment_class — fronteira sintética

-- ── I5: leitores de classificação (servidor) ────────────────────────────────
CREATE OR REPLACE FUNCTION public.org_data_classification(_org uuid)
RETURNS public.data_classification
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT data_classification FROM public.organizations WHERE id = _org;
$$;

CREATE OR REPLACE FUNCTION public.current_org_is_synthetic()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(
    (SELECT o.data_classification = 'SYNTHETIC'
       FROM public.organizations o
      WHERE o.id = public.current_org()),
    false);
$$;

COMMENT ON FUNCTION public.current_org_is_synthetic() IS
  'Fronteira sintética legível pela aplicação e pela camada de IA. Fail-closed: sem org, retorna false (nada é apresentado como demonstração indevidamente) — a checagem de bloqueio de efeito real usa assert_real_side_effect_allowed.';

-- ── I4/efeitos externos: guarda única para efeito colateral real ────────────
-- Consumida por billing, e-mail, webhooks e integrações nas Waves seguintes.
-- Fail-closed: organização inexistente também bloqueia.
CREATE OR REPLACE FUNCTION public.assert_real_side_effect_allowed(_org uuid, _channel text)
RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_class public.data_classification;
BEGIN
  SELECT data_classification INTO v_class FROM public.organizations WHERE id = _org;
  IF v_class IS NULL THEN
    RAISE EXCEPTION 'synthetic_boundary: organizacao % inexistente; efeito real "%" bloqueado', _org, _channel
      USING ERRCODE = 'P0001';
  END IF;
  IF v_class = 'SYNTHETIC' THEN
    RAISE EXCEPTION 'synthetic_boundary: tenant sintetico nao dispara efeito real "%"', _channel
      USING ERRCODE = 'P0001';
  END IF;
END $$;

-- ── I3: documentos herdam a classificação e não a alteram ───────────────────
ALTER TABLE public.documents
  ADD COLUMN IF NOT EXISTS data_classification public.data_classification;

CREATE OR REPLACE FUNCTION public.document_stamp_classification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_class public.data_classification;
BEGIN
  SELECT data_classification INTO v_class
    FROM public.organizations WHERE id = NEW.organization_id;
  IF v_class IS NULL THEN
    RAISE EXCEPTION 'document_classification_unresolved: organizacao % inexistente', NEW.organization_id
      USING ERRCODE = 'P0001';
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.data_classification := v_class;   -- sempre derivada, nunca informada
  ELSE
    NEW.data_classification := OLD.data_classification;  -- imutável
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_document_stamp_classification ON public.documents;
CREATE TRIGGER trg_document_stamp_classification
  BEFORE INSERT OR UPDATE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.document_stamp_classification();

-- Backfill das linhas existentes a partir da organização.
UPDATE public.documents d
   SET data_classification = o.data_classification
  FROM public.organizations o
 WHERE o.id = d.organization_id
   AND d.data_classification IS NULL;

COMMENT ON COLUMN public.documents.data_classification IS
  'Derivada da organização no INSERT e imutável. Consumida pela fábrica de documentos para marcar DEMONSTRAÇÃO — DADOS SINTÉTICOS.';

-- ── I4: billing real bloqueado para tenant sintético ────────────────────────
-- Reescreve provision_subscription preservando integralmente a lógica anterior
-- (auth_required / forbidden / fallback para trial / evento de provisionamento)
-- e adicionando a fronteira sintética.
CREATE OR REPLACE FUNCTION public.provision_subscription(_org uuid, _plan text DEFAULT 'trial')
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid   uuid := auth.uid();
  v_sub   uuid;
  v_plan  text := coalesce(_plan, 'trial');
  v_class public.data_classification;
  v_price integer;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'auth_required'; END IF;
  IF NOT public.has_any_role(v_uid, _org, ARRAY['owner','admin']::app_role[]) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.plans WHERE code = v_plan AND active) THEN
    v_plan := 'trial';
  END IF;

  -- Fronteira sintética: tenant de demonstração só provisiona plano sandbox
  -- (preço zero). Nenhuma cobrança real pode ser originada por dado fictício.
  SELECT data_classification INTO v_class FROM public.organizations WHERE id = _org;
  IF v_class IS NULL THEN
    RAISE EXCEPTION 'organization_not_found';
  END IF;
  IF v_class = 'SYNTHETIC' THEN
    SELECT monthly_price_cents INTO v_price FROM public.plans WHERE code = v_plan;
    IF coalesce(v_price, 0) > 0 THEN
      RAISE EXCEPTION 'synthetic_boundary: tenant sintetico nao provisiona plano pago (%)', v_plan
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  INSERT INTO public.subscriptions (organization_id, plan_code, status)
  VALUES (_org, v_plan, 'trial')
  ON CONFLICT (organization_id) DO UPDATE SET updated_at = now()
  RETURNING id INTO v_sub;

  INSERT INTO public.subscription_events (subscription_id, organization_id, event_type, data)
  VALUES (v_sub, _org, 'workspace_provisioned',
          jsonb_build_object('plan', v_plan, 'data_classification', v_class));

  RETURN v_sub;
END $$;

-- ── ACL das novas funções ───────────────────────────────────────────────────
-- Mesma disciplina da migration 20260824120000: nascem fechadas para
-- PUBLIC/anon/authenticated e abertas apenas onde há call site.
-- As trigger functions (org_apply_environment_classification,
-- org_guard_classification, document_stamp_classification) não são invocáveis
-- diretamente e não recebem ACL.
REVOKE ALL ON FUNCTION public.org_data_classification(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.current_org_is_synthetic() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.assert_real_side_effect_allowed(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.provision_subscription(uuid, text) FROM PUBLIC, anon, authenticated;

-- A UI precisa saber se está em tenant sintético para exibir o aviso.
GRANT EXECUTE ON FUNCTION public.current_org_is_synthetic() TO authenticated;
GRANT EXECUTE ON FUNCTION public.provision_subscription(uuid, text) TO authenticated;
-- org_data_classification e assert_real_side_effect_allowed são de servidor:
-- consumidas por service_role (analytics/integrações), nunca pelo cliente.
GRANT EXECUTE ON FUNCTION public.org_data_classification(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.assert_real_side_effect_allowed(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.current_org_is_synthetic() TO service_role;
GRANT EXECUTE ON FUNCTION public.provision_subscription(uuid, text) TO service_role;
