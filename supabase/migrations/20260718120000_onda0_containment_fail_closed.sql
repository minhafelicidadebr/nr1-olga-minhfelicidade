-- ============================================================================
-- ONDA 0 — CONTENÇÃO FAIL-CLOSED (defesa em profundidade no banco)
-- ----------------------------------------------------------------------------
-- Este migration reforça, no próprio banco, os bloqueios P0 do PLANO §4.1:
--   (2) desabilitar compute_cycle_risk;
--   (9) desativar auto-atribuição pública de papel `manager` por código.
--
-- Não removemos as funções para preservar a interface e o histórico; em vez
-- disso, aplicamos guardas fail-closed. A operação real só volta a ser possível
-- após reconstrução governada (Instrument Registry + Risk Governance Engine) e
-- flip explícito do gate — ver PRODUCTION_READINESS.md.
-- ============================================================================

-- ── (2) Motor de risco automático: bloqueado por padrão ─────────────────────
-- A fórmula anterior derivava probabilidade de WIDTH_BUCKET(AVG(...)) e severidade
-- por substring do nome da dimensão — inválida como classificação de risco NR-1.
-- Passa a exigir o GUC `app.enable_risk_engine = 'on'` (não definido por padrão).
CREATE OR REPLACE FUNCTION public.compute_cycle_risk(_cycle_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  org uuid;
  inserted_rows integer := 0;
  gate text;
BEGIN
  -- Fail-closed: só executa se explicitamente habilitado no ambiente.
  gate := current_setting('app.enable_risk_engine', true);
  IF gate IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'risk_engine_disabled: motor de classificacao de risco desabilitado (Onda 0). Requer Risk Governance Engine e revisao humana.'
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

-- ── (9) Eliminar auto-atribuição de papel `manager` por código público ──────
-- A função passa a NUNCA conceder `manager` via self-service. Qualquer ingresso
-- por código recebe, no máximo, `viewer`. A elevação de papel exige convite com
-- papel pré-definido e aprovação do admin (Onda 2, PLANO §6.4).
CREATE OR REPLACE FUNCTION public.join_org_by_invite_code(
  _code text, _persona text, _sector text
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_org uuid;
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'auth_required'; END IF;
  IF _persona NOT IN ('manager','collaborator') THEN
    RAISE EXCEPTION 'invalid_persona';
  END IF;

  SELECT id INTO v_org FROM public.organizations
   WHERE upper(invite_code) = upper(_code) LIMIT 1;
  IF v_org IS NULL THEN RAISE EXCEPTION 'invalid_code'; END IF;

  UPDATE public.profiles
     SET organization_id = v_org,
         persona = _persona,
         sector = _sector,
         updated_at = now()
   WHERE id = v_uid;

  -- Fail-closed: ingresso por código público concede apenas `viewer`.
  -- (Antes: persona 'manager' recebia papel 'manager' sem aprovação.)
  INSERT INTO public.user_roles(user_id, organization_id, role)
  VALUES (v_uid, v_org, 'viewer'::app_role)
  ON CONFLICT (user_id, organization_id, role) DO NOTHING;

  RETURN v_org;
END$$;
