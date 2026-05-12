
-- ============ INVITATIONS ============
CREATE TABLE public.invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  cycle_id uuid NOT NULL REFERENCES public.cycles(id) ON DELETE CASCADE,
  unit_id uuid REFERENCES public.units(id) ON DELETE SET NULL,
  token text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(18), 'hex'),
  max_uses integer NOT NULL DEFAULT 500,
  uses integer NOT NULL DEFAULT 0,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid
);
CREATE INDEX idx_invitations_token ON public.invitations(token);
CREATE INDEX idx_invitations_cycle ON public.invitations(cycle_id);

ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;

CREATE POLICY invitations_select_org ON public.invitations
  FOR SELECT TO authenticated
  USING (organization_id = current_org());

CREATE POLICY invitations_write_managers ON public.invitations
  FOR ALL TO authenticated
  USING (has_any_role(auth.uid(), organization_id, ARRAY['owner','admin','manager']::app_role[]))
  WITH CHECK (has_any_role(auth.uid(), organization_id, ARRAY['owner','admin','manager']::app_role[]));

-- Public can read minimal invitation info via SECURITY DEFINER function only.

-- ============ RESPONSES (ANÔNIMAS) ============
CREATE TABLE public.responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cycle_id uuid NOT NULL REFERENCES public.cycles(id) ON DELETE CASCADE,
  unit_id uuid REFERENCES public.units(id) ON DELETE SET NULL,
  invitation_id uuid REFERENCES public.invitations(id) ON DELETE SET NULL,
  answers jsonb NOT NULL,
  submitted_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_responses_cycle ON public.responses(cycle_id);
CREATE INDEX idx_responses_unit ON public.responses(unit_id);

ALTER TABLE public.responses ENABLE ROW LEVEL SECURITY;

-- Ninguém lê respostas individuais (preserva anonimato). Apenas funções definer agregam.
CREATE POLICY responses_no_select ON public.responses
  FOR SELECT TO authenticated USING (false);

-- ============ RISK SCORES ============
CREATE TABLE public.risk_scores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  cycle_id uuid NOT NULL REFERENCES public.cycles(id) ON DELETE CASCADE,
  unit_id uuid REFERENCES public.units(id) ON DELETE SET NULL,
  dimension text NOT NULL,
  mean_score numeric(5,2) NOT NULL,
  probability smallint NOT NULL CHECK (probability BETWEEN 1 AND 5),
  severity smallint NOT NULL CHECK (severity BETWEEN 1 AND 5),
  risk_level smallint NOT NULL CHECK (risk_level BETWEEN 1 AND 25),
  n_responses integer NOT NULL,
  computed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_risk_cycle ON public.risk_scores(cycle_id);

ALTER TABLE public.risk_scores ENABLE ROW LEVEL SECURITY;

CREATE POLICY risk_select_org ON public.risk_scores
  FOR SELECT TO authenticated
  USING (organization_id = current_org());

-- ============ ACTION ITEMS ============
CREATE TABLE public.action_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  cycle_id uuid REFERENCES public.cycles(id) ON DELETE SET NULL,
  dimension text NOT NULL,
  control_level text NOT NULL CHECK (control_level IN ('elimination','substitution','engineering','administrative','ppe','support')),
  title text NOT NULL,
  description text,
  owner_name text,
  due_date date,
  status text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','in_progress','done','blocked')),
  evidence_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_actions_cycle ON public.action_items(cycle_id);

ALTER TABLE public.action_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY actions_select_org ON public.action_items
  FOR SELECT TO authenticated
  USING (organization_id = current_org());

CREATE POLICY actions_write_managers ON public.action_items
  FOR ALL TO authenticated
  USING (has_any_role(auth.uid(), organization_id, ARRAY['owner','admin','manager']::app_role[]))
  WITH CHECK (has_any_role(auth.uid(), organization_id, ARRAY['owner','admin','manager']::app_role[]));

CREATE TRIGGER trg_actions_updated BEFORE UPDATE ON public.action_items
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ============ ESTRATÉGIA MESSAGES ============
CREATE TABLE public.estrategia_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  user_id uuid NOT NULL,
  thread_id uuid NOT NULL DEFAULT gen_random_uuid(),
  role text NOT NULL CHECK (role IN ('user','assistant','system')),
  content text NOT NULL,
  sources jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_estrat_thread ON public.estrategia_messages(thread_id, created_at);

ALTER TABLE public.estrategia_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY estrat_select_self ON public.estrategia_messages
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() AND organization_id = current_org());

CREATE POLICY estrat_insert_self ON public.estrategia_messages
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND organization_id = current_org());

-- ============ FUNÇÃO PÚBLICA: resolve token ============
CREATE OR REPLACE FUNCTION public.invitation_lookup(_token text)
RETURNS TABLE (
  invitation_id uuid,
  cycle_id uuid,
  cycle_name text,
  instrument cycle_instrument,
  unit_id uuid,
  unit_name text,
  organization_name text,
  uses_remaining integer,
  expired boolean
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    i.id, c.id, c.name, c.instrument,
    u.id, u.name, o.name,
    GREATEST(i.max_uses - i.uses, 0),
    (i.expires_at IS NOT NULL AND i.expires_at < now())
  FROM public.invitations i
  JOIN public.cycles c ON c.id = i.cycle_id
  JOIN public.organizations o ON o.id = i.organization_id
  LEFT JOIN public.units u ON u.id = i.unit_id
  WHERE i.token = _token
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.invitation_lookup(text) TO anon, authenticated;

-- ============ FUNÇÃO PÚBLICA: submit anônimo ============
CREATE OR REPLACE FUNCTION public.submit_response(_token text, _answers jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inv record;
  new_id uuid;
BEGIN
  SELECT * INTO inv FROM public.invitations WHERE token = _token FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_token';
  END IF;
  IF inv.expires_at IS NOT NULL AND inv.expires_at < now() THEN
    RAISE EXCEPTION 'expired';
  END IF;
  IF inv.uses >= inv.max_uses THEN
    RAISE EXCEPTION 'exhausted';
  END IF;

  INSERT INTO public.responses (cycle_id, unit_id, invitation_id, answers)
  VALUES (inv.cycle_id, inv.unit_id, inv.id, _answers)
  RETURNING id INTO new_id;

  UPDATE public.invitations SET uses = uses + 1 WHERE id = inv.id;
  RETURN new_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_response(text, jsonb) TO anon, authenticated;

-- ============ FUNÇÃO: compute_cycle_risk (k-anon ≥5) ============
-- Lê respostas (definer), agrega por dimensão e unidade, materializa risk_scores.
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
  SELECT organization_id INTO org FROM public.cycles WHERE id = _cycle_id;
  IF org IS NULL THEN RAISE EXCEPTION 'cycle_not_found'; END IF;

  -- Permission check: caller must be manager of the org
  IF NOT public.has_any_role(auth.uid(), org, ARRAY['owner','admin','manager']::app_role[]) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  DELETE FROM public.risk_scores WHERE cycle_id = _cycle_id;

  -- answers JSONB shape: { "<dimension>": <0-100 numeric>, ... }
  INSERT INTO public.risk_scores
    (organization_id, cycle_id, unit_id, dimension, mean_score, probability, severity, risk_level, n_responses)
  SELECT
    org,
    _cycle_id,
    r.unit_id,
    kv.key AS dimension,
    ROUND(AVG((kv.value)::numeric), 2) AS mean_score,
    -- probabilidade: 5 = 0-20 (péssimo), 1 = 81-100 (ótimo) — escala COPSOQ invertida
    LEAST(5, GREATEST(1, 6 - WIDTH_BUCKET(AVG((kv.value)::numeric), 0, 100, 5))) AS probability,
    -- severidade: heurística por dimensão (3 padrão; emocional/conflito = 4)
    CASE
      WHEN kv.key ILIKE '%emocional%' OR kv.key ILIKE '%conflito%' OR kv.key ILIKE '%assedio%' THEN 4
      WHEN kv.key ILIKE '%significado%' OR kv.key ILIKE '%reconhecimento%' THEN 3
      ELSE 3
    END AS severity,
    LEAST(5, GREATEST(1, 6 - WIDTH_BUCKET(AVG((kv.value)::numeric), 0, 100, 5)))
      *
    CASE
      WHEN kv.key ILIKE '%emocional%' OR kv.key ILIKE '%conflito%' OR kv.key ILIKE '%assedio%' THEN 4
      WHEN kv.key ILIKE '%significado%' OR kv.key ILIKE '%reconhecimento%' THEN 3
      ELSE 3
    END AS risk_level,
    COUNT(*)::int AS n_responses
  FROM public.responses r
  CROSS JOIN LATERAL jsonb_each_text(r.answers) AS kv(key, value)
  WHERE r.cycle_id = _cycle_id
    AND kv.value ~ '^[0-9]+(\.[0-9]+)?$'
  GROUP BY r.unit_id, kv.key
  HAVING COUNT(*) >= 5;  -- k-anonimato

  GET DIAGNOSTICS inserted_rows = ROW_COUNT;

  UPDATE public.cycles SET status = 'closed', updated_at = now() WHERE id = _cycle_id;
  RETURN inserted_rows;
END;
$$;

GRANT EXECUTE ON FUNCTION public.compute_cycle_risk(uuid) TO authenticated;
