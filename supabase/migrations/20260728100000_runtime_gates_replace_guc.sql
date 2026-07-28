-- ============================================================================
-- RUNTIME GATES — substitui o gate por GUC por um gate em tabela
-- ----------------------------------------------------------------------------
-- MOTIVO (defeito de projeto encontrado em 28/07/2026):
-- A migration 20260718120000_onda0_containment_fail_closed.sql implementou o
-- gate do motor de risco via GUC customizado (`current_setting('app.enable_
-- risk_engine')`), a ser ligado com `ALTER DATABASE ... SET`.
--
-- Em Postgres gerenciado (Supabase / Lovable Cloud) isso NÃO é acionável:
-- desde o PostgreSQL 15, definir parâmetro customizado em nível de banco ou de
-- papel exige superusuário, e o banco pertence a `supabase_admin`. Tanto
-- `ALTER DATABASE postgres SET app.enable_risk_engine` quanto
-- `ALTER ROLE authenticator SET ...` falham com
-- `42501: permission denied to set parameter "app.enable_risk_engine"`.
--
-- Consequência: o gate tinha apenas um estado alcançável (desligado). Isso não
-- é fail-closed, é fail-permanent — o motor de risco não poderia ser habilitado
-- nem em piloto autorizado, nem em produção, nem para teste operacional.
--
-- CORREÇÃO: o gate passa a viver em `public.runtime_gates`, com:
--   - padrão `enabled = false` (fail-closed preservado);
--   - RLS SEM policy de escrita para `authenticated` — nenhum cliente da API
--     pode ligar o gate, mesmo sendo owner. O flip só acontece por quem tem
--     acesso direto ao banco (SQL Editor / service_role), que é o perfil de
--     quem legitimamente autoriza a operação;
--   - trilha de quem ligou e quando (`updated_by`, `updated_at`).
--
-- O contrato de erro é preservado: `compute_cycle_risk` continua levantando
-- `risk_engine_disabled` com ERRCODE P0001 quando o gate está desligado, de
-- modo que `src/routes/_authenticated.risk.tsx` e a flag de cliente
-- `flags.riskEngine` seguem funcionando sem alteração.
--
-- NÃO MUDA a fórmula de cálculo. A crítica do ADR-0003 à derivação automática
-- de probabilidade por WIDTH_BUCKET e severidade por substring permanece
-- válida e fora do escopo desta migration — o corpo do SELECT é reproduzido
-- literalmente da versão vigente.
-- ============================================================================

-- ── Tabela de gates ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.runtime_gates (
  key         text PRIMARY KEY,
  enabled     boolean NOT NULL DEFAULT false,
  description text NOT NULL DEFAULT '',
  updated_by  uuid,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.runtime_gates (key, description)
VALUES (
  'risk_engine',
  'Habilita compute_cycle_risk. Exige decisao explicita: a formula automatica nao substitui Contextual Risk Review (ADR-0003).'
)
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.touch_runtime_gate()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at := now();
  IF NEW.updated_by IS NULL THEN NEW.updated_by := auth.uid(); END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_touch_runtime_gate ON public.runtime_gates;
CREATE TRIGGER trg_touch_runtime_gate
  BEFORE UPDATE ON public.runtime_gates
  FOR EACH ROW EXECUTE FUNCTION public.touch_runtime_gate();

-- ── RLS: leitura para autenticados, escrita apenas via acesso direto ────────
ALTER TABLE public.runtime_gates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS runtime_gates_read ON public.runtime_gates;
CREATE POLICY runtime_gates_read ON public.runtime_gates
  FOR SELECT TO authenticated USING (true);

-- Intencional: nenhuma policy de INSERT/UPDATE/DELETE. Com RLS habilitado e
-- sem policy permissiva, a escrita via API é negada por padrão (fail-closed).
-- Ligar o gate requer SQL Editor ou service_role.

-- ── Leitor do gate ──────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.gate_enabled(_key text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce((SELECT enabled FROM public.runtime_gates WHERE key = _key), false);
$$;

GRANT EXECUTE ON FUNCTION public.gate_enabled(text) TO authenticated;

-- ── compute_cycle_risk com o novo gate ──────────────────────────────────────
CREATE OR REPLACE FUNCTION public.compute_cycle_risk(_cycle_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  org uuid;
  inserted_rows integer := 0;
BEGIN
  -- Fail-closed: gate em tabela (antes: GUC app.enable_risk_engine, inacessivel
  -- em Postgres gerenciado). Mesma excecao e mesmo ERRCODE de antes.
  IF NOT public.gate_enabled('risk_engine') THEN
    RAISE EXCEPTION 'risk_engine_disabled: motor de classificacao de risco desabilitado. Requer Risk Governance Engine e revisao humana.'
      USING ERRCODE = 'P0001';
  END IF;

  SELECT organization_id INTO org FROM public.cycles WHERE id = _cycle_id;
  IF org IS NULL THEN RAISE EXCEPTION 'cycle_not_found'; END IF;

  IF NOT public.has_any_role(auth.uid(), org, ARRAY['owner','admin','manager']::app_role[]) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  DELETE FROM public.risk_scores WHERE cycle_id = _cycle_id;

  INSERT INTO public.risk_scores
    (organization_id, cycle_id, unit_id, dimension, mean_score, probability, severity, risk_level, n_responses)
  SELECT
    org, _cycle_id, r.unit_id, kv.key,
    ROUND(AVG((kv.value)::numeric), 2),
    LEAST(5, GREATEST(1, 6 - WIDTH_BUCKET(AVG((kv.value)::numeric), 0, 100, 5))),
    CASE
      WHEN kv.key ILIKE '%emocional%' OR kv.key ILIKE '%conflito%' OR kv.key ILIKE '%assedio%' THEN 4
      ELSE 3
    END,
    LEAST(5, GREATEST(1, 6 - WIDTH_BUCKET(AVG((kv.value)::numeric), 0, 100, 5)))
      * CASE
          WHEN kv.key ILIKE '%emocional%' OR kv.key ILIKE '%conflito%' OR kv.key ILIKE '%assedio%' THEN 4
          ELSE 3
        END,
    COUNT(*)::int
  FROM public.responses r
  CROSS JOIN LATERAL jsonb_each_text(r.answers) AS kv(key, value)
  WHERE r.cycle_id = _cycle_id
    AND kv.value ~ '^[0-9]+(\.[0-9]+)?$'
  GROUP BY r.unit_id, kv.key
  HAVING COUNT(*) >= 5;

  GET DIAGNOSTICS inserted_rows = ROW_COUNT;
  UPDATE public.cycles SET status = 'closed', updated_at = now() WHERE id = _cycle_id;
  RETURN inserted_rows;
END;
$$;
