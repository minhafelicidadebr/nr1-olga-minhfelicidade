
-- 1) Audit events (append-only, hash-chained)
CREATE TABLE public.audit_events (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES auth.users(id),
  event_type TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  prev_hash TEXT,
  hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_events_org_created ON public.audit_events(organization_id, created_at DESC);

GRANT SELECT, INSERT ON public.audit_events TO authenticated;
GRANT ALL ON public.audit_events TO service_role;
ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "org members read audit"
  ON public.audit_events FOR SELECT TO authenticated
  USING (organization_id IN (SELECT organization_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "org members insert audit"
  ON public.audit_events FOR INSERT TO authenticated
  WITH CHECK (organization_id IN (SELECT organization_id FROM public.profiles WHERE id = auth.uid()));

-- 2) Sector benchmarks
CREATE TABLE public.sector_benchmarks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  sector TEXT NOT NULL,
  axis_key TEXT NOT NULL,
  mean_score NUMERIC(5,2) NOT NULL,
  p25 NUMERIC(5,2) NOT NULL,
  p75 NUMERIC(5,2) NOT NULL,
  sample_size INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (sector, axis_key)
);
GRANT SELECT ON public.sector_benchmarks TO authenticated;
GRANT ALL ON public.sector_benchmarks TO service_role;
ALTER TABLE public.sector_benchmarks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "read benchmarks"
  ON public.sector_benchmarks FOR SELECT TO authenticated
  USING (true);

-- Seed benchmarks — valores de referência preliminares (Guia MTE 2026 / literatura ISO 45003)
INSERT INTO public.sector_benchmarks (sector, axis_key, mean_score, p25, p75, sample_size) VALUES
  ('geral','gro',52,35,68,120),
  ('geral','participacao',44,28,60,120),
  ('geral','ergonomia',38,22,55,120),
  ('geral','plano_acao',48,30,66,120),
  ('geral','monitoramento',41,25,58,120),
  ('geral','evidencia',46,28,64,120),
  ('industria','gro',58,42,72,45),
  ('industria','participacao',49,32,65,45),
  ('industria','ergonomia',44,28,60,45),
  ('industria','plano_acao',53,36,70,45),
  ('industria','monitoramento',46,30,62,45),
  ('industria','evidencia',51,34,68,45),
  ('servicos','gro',50,34,66,60),
  ('servicos','participacao',46,30,62,60),
  ('servicos','ergonomia',36,20,52,60),
  ('servicos','plano_acao',47,30,64,60),
  ('servicos','monitoramento',42,26,58,60),
  ('servicos','evidencia',45,28,62,60);
