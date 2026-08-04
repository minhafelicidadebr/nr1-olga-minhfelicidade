-- ============================================================================
-- ONDA 2 — GRO READINESS: Responsabilidades, levantamento preliminar e
--           plano de participação dos trabalhadores
-- ----------------------------------------------------------------------------
-- Ref.: PLANO-KIRO-LANCAMENTO §6 Onda 2 (Readiness e planejamento do GRO).
-- Todos DDLs são aditivos (IF NOT EXISTS / ADD COLUMN IF NOT EXISTS).
-- Nenhuma coluna existente é alterada ou removida.
-- ============================================================================

-- ── 1. Coluna de responsável e atividade na unidade ──────────────────────────
ALTER TABLE public.units
  ADD COLUMN IF NOT EXISTS responsible_name text,
  ADD COLUMN IF NOT EXISTS responsible_email text,
  ADD COLUMN IF NOT EXISTS activity_description text,
  ADD COLUMN IF NOT EXISTS headcount integer;

COMMENT ON COLUMN public.units.responsible_name IS 'Responsável pelo GRO nesta unidade';
COMMENT ON COLUMN public.units.responsible_email IS 'E-mail do responsável GRO da unidade';
COMMENT ON COLUMN public.units.activity_description IS 'Descrição das atividades/processos desta unidade';
COMMENT ON COLUMN public.units.headcount IS 'Número de trabalhadores elegíveis nesta unidade';

-- ── 2. Responsabilidades do GRO a nível de organização ──────────────────────
CREATE TABLE IF NOT EXISTS public.gro_responsibilities (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id   uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  role              text NOT NULL,               -- 'sponsor', 'gro_owner', 'sst', 'dpo', 'juridico', 'cipa', 'metodologista'
  person_name       text,
  person_email      text,
  notes             text,
  confirmed_at      timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, role)
);

CREATE INDEX IF NOT EXISTS gro_responsibilities_org_idx
  ON public.gro_responsibilities (organization_id);

ALTER TABLE public.gro_responsibilities ENABLE ROW LEVEL SECURITY;

-- RLS: membro da organização pode ler e editar
CREATE POLICY gro_resp_member_select ON public.gro_responsibilities
  FOR SELECT TO authenticated
  USING (
    organization_id IN (
      SELECT organization_id FROM public.profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY gro_resp_member_upsert ON public.gro_responsibilities
  FOR ALL TO authenticated
  USING (
    organization_id IN (
      SELECT organization_id FROM public.profiles WHERE id = auth.uid()
    )
  )
  WITH CHECK (
    organization_id IN (
      SELECT organization_id FROM public.profiles WHERE id = auth.uid()
    )
  );

-- ── 3. Levantamento preliminar de riscos evidentes ───────────────────────────
-- Um risco evidente deve receber medida imediata, sem aguardar o questionário.
CREATE TABLE IF NOT EXISTS public.preliminary_risks (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  unit_id          uuid REFERENCES public.units(id) ON DELETE SET NULL,
  description      text NOT NULL,
  source           text NOT NULL DEFAULT 'observacao',    -- observacao, entrevista, documento, indicador
  immediate_action text,
  status           text NOT NULL DEFAULT 'open',          -- open, action_taken, closed
  identified_by    uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  identified_at    timestamptz NOT NULL DEFAULT now(),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS preliminary_risks_org_idx
  ON public.preliminary_risks (organization_id, status);

ALTER TABLE public.preliminary_risks ENABLE ROW LEVEL SECURITY;

CREATE POLICY prelim_risks_member ON public.preliminary_risks
  FOR ALL TO authenticated
  USING (
    organization_id IN (
      SELECT organization_id FROM public.profiles WHERE id = auth.uid()
    )
  )
  WITH CHECK (
    organization_id IN (
      SELECT organization_id FROM public.profiles WHERE id = auth.uid()
    )
  );

-- ── 4. Plano de participação dos trabalhadores ───────────────────────────────
CREATE TABLE IF NOT EXISTS public.participation_plans (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id   uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  cycle_id          uuid REFERENCES public.cycles(id) ON DELETE SET NULL,
  title             text NOT NULL,
  channel           text NOT NULL DEFAULT 'reuniao',   -- reuniao, cipa, grupo_focal, formulario, outro
  planned_date      date,
  actual_date       date,
  participants      text,                              -- descrição livre (grupos, cargos)
  evidence_url      text,
  notes             text,
  status            text NOT NULL DEFAULT 'planned',   -- planned, done, cancelled
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS participation_plans_org_idx
  ON public.participation_plans (organization_id);

ALTER TABLE public.participation_plans ENABLE ROW LEVEL SECURITY;

CREATE POLICY participation_member ON public.participation_plans
  FOR ALL TO authenticated
  USING (
    organization_id IN (
      SELECT organization_id FROM public.profiles WHERE id = auth.uid()
    )
  )
  WITH CHECK (
    organization_id IN (
      SELECT organization_id FROM public.profiles WHERE id = auth.uid()
    )
  );
