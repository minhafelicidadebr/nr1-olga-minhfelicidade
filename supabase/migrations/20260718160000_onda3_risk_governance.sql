-- ============================================================================
-- ONDA 3 — RISK GOVERNANCE (revisão contextual humana) + AEP/AET
-- ----------------------------------------------------------------------------
-- Ref.: ADR-0003, PLANO §7.2 (Contextual Risk Review) e §7.3 (AEP/AET).
-- O risco NÃO é derivado automaticamente do score. Ele nasce de uma revisão
-- humana versionada e aprovada. `compute_cycle_risk` permanece fail-closed
-- (migrations da Onda 0). Os níveis initial/residual são o P×S informado por
-- pessoas — nunca a média do instrumento.
-- ============================================================================

DO $$ BEGIN
  CREATE TYPE public.risk_review_status AS ENUM ('draft','in_review','approved','rejected');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.control_effectiveness AS ENUM ('none','low','medium','high');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ── Critérios versionados (matriz/faixas) ───────────────────────────────────
CREATE TABLE IF NOT EXISTS public.risk_criteria_versions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version     text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT '',
  bands       jsonb NOT NULL,
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.risk_criteria_versions (version, description, bands)
VALUES ('1.0.0',
  'Faixas AIHA-like de apoio à decisão humana.',
  '[{"max":4,"label":"Trivial"},{"max":8,"label":"Tolerável"},{"max":12,"label":"Moderado"},{"max":16,"label":"Substancial"},{"max":25,"label":"Intolerável"}]'::jsonb)
ON CONFLICT (version) DO NOTHING;

-- ── Revisão contextual de risco ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.contextual_risk_reviews (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id        uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  cycle_id               uuid REFERENCES public.cycles(id) ON DELETE SET NULL,
  unit_id                uuid REFERENCES public.units(id) ON DELETE SET NULL,
  dimension              text NOT NULL,

  signal_score           numeric(5,2),           -- referência (não determina risco)

  qualitative            text NOT NULL DEFAULT '',
  activity               text NOT NULL DEFAULT '',
  hazard_source          text NOT NULL DEFAULT '',
  exposed_group          text NOT NULL DEFAULT '',
  potential_harm         text NOT NULL DEFAULT '',
  existing_controls      text NOT NULL DEFAULT '',
  control_effectiveness  public.control_effectiveness NOT NULL DEFAULT 'none',

  proposed_probability   smallint CHECK (proposed_probability BETWEEN 1 AND 5),
  proposed_severity      smallint CHECK (proposed_severity BETWEEN 1 AND 5),
  initial_risk           smallint,               -- computado por trigger (P×S humano)

  residual_probability   smallint CHECK (residual_probability BETWEEN 1 AND 5),
  residual_severity      smallint CHECK (residual_severity BETWEEN 1 AND 5),
  residual_risk          smallint,               -- computado por trigger (P×S humano)

  criteria_version       text NOT NULL DEFAULT '1.0.0' REFERENCES public.risk_criteria_versions(version),
  status                 public.risk_review_status NOT NULL DEFAULT 'draft',
  reviewer_name          text,
  reviewed_at            timestamptz,
  decision_notes         text NOT NULL DEFAULT '',
  version                integer NOT NULL DEFAULT 1,
  created_by             uuid,
  created_at             timestamptz NOT NULL DEFAULT now(),
  updated_at             timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_crr_org_cycle ON public.contextual_risk_reviews(organization_id, cycle_id);

-- Computa initial/residual como P×S dos valores HUMANOS (não do instrumento).
CREATE OR REPLACE FUNCTION public.crr_compute_levels()
RETURNS trigger LANGUAGE plpgsql AS $$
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

DROP TRIGGER IF EXISTS trg_crr_levels ON public.contextual_risk_reviews;
CREATE TRIGGER trg_crr_levels
  BEFORE INSERT OR UPDATE ON public.contextual_risk_reviews
  FOR EACH ROW EXECUTE FUNCTION public.crr_compute_levels();

-- Impede aprovar sem revisor e contexto mínimo (barra "laudo automático").
CREATE OR REPLACE FUNCTION public.crr_guard_approval()
RETURNS trigger LANGUAGE plpgsql AS $$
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

DROP TRIGGER IF EXISTS trg_crr_guard ON public.contextual_risk_reviews;
CREATE TRIGGER trg_crr_guard
  BEFORE UPDATE ON public.contextual_risk_reviews
  FOR EACH ROW EXECUTE FUNCTION public.crr_guard_approval();

-- ── AEP/AET (Análise Ergonômica Preliminar / do Trabalho) ───────────────────
CREATE TABLE IF NOT EXISTS public.ergonomic_assessments (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  unit_id          uuid REFERENCES public.units(id) ON DELETE SET NULL,
  kind             text NOT NULL CHECK (kind IN ('AEP','AET')),
  trigger_reason   text NOT NULL DEFAULT '',
  status           text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','in_progress','done','referred')),
  responsible_name text,
  linked_review_id uuid REFERENCES public.contextual_risk_reviews(id) ON DELETE SET NULL,
  notes            text NOT NULL DEFAULT '',
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ergo_org ON public.ergonomic_assessments(organization_id);

-- ── RLS ─────────────────────────────────────────────────────────────────────
ALTER TABLE public.risk_criteria_versions   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contextual_risk_reviews  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ergonomic_assessments    ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS crit_read ON public.risk_criteria_versions;
CREATE POLICY crit_read ON public.risk_criteria_versions
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS crr_read ON public.contextual_risk_reviews;
CREATE POLICY crr_read ON public.contextual_risk_reviews
  FOR SELECT TO authenticated USING (organization_id = current_org());

DROP POLICY IF EXISTS crr_write ON public.contextual_risk_reviews;
CREATE POLICY crr_write ON public.contextual_risk_reviews
  FOR ALL TO authenticated
  USING (has_any_role(auth.uid(), organization_id, ARRAY['owner','admin','manager']::app_role[]))
  WITH CHECK (has_any_role(auth.uid(), organization_id, ARRAY['owner','admin','manager']::app_role[]));

DROP POLICY IF EXISTS ergo_read ON public.ergonomic_assessments;
CREATE POLICY ergo_read ON public.ergonomic_assessments
  FOR SELECT TO authenticated USING (organization_id = current_org());

DROP POLICY IF EXISTS ergo_write ON public.ergonomic_assessments;
CREATE POLICY ergo_write ON public.ergonomic_assessments
  FOR ALL TO authenticated
  USING (has_any_role(auth.uid(), organization_id, ARRAY['owner','admin','manager']::app_role[]))
  WITH CHECK (has_any_role(auth.uid(), organization_id, ARRAY['owner','admin','manager']::app_role[]));
