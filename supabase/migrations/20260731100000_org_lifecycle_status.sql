-- ============================================================================
-- ORG LIFECYCLE — Coluna de status do funil comercial
-- ----------------------------------------------------------------------------
-- Ref.: PLANO-KIRO-LANCAMENTO §5 (Arquitetura dos Estados · Organização).
-- Aditiva: não altera colunas existentes, apenas adiciona.
-- ============================================================================

-- Enum de estados
DO $$ BEGIN
  CREATE TYPE public.org_status AS ENUM (
    'lead',
    'qualified',
    'proposal_issued',
    'contract_pending',
    'contracted',
    'payment_pending',
    'entitled',
    'workspace_provisioned',
    'onboarding',
    'operational',
    'suspended',
    'terminated'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Coluna de status com default 'onboarding' (organizações existentes já passaram pelo signup)
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS status public.org_status NOT NULL DEFAULT 'onboarding';

-- Coluna para vincular org ao lead original (opcional)
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS lead_id uuid REFERENCES public.leads(id) ON DELETE SET NULL;

-- Coluna para referência contratual
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS contract_ref text;

-- Índice para queries de backoffice
CREATE INDEX IF NOT EXISTS organizations_status_idx ON public.organizations (status);

COMMENT ON COLUMN public.organizations.status IS 'Estado do funil comercial (org-lifecycle.ts)';
COMMENT ON COLUMN public.organizations.lead_id IS 'Lead original que originou a organização';
COMMENT ON COLUMN public.organizations.contract_ref IS 'Referência contratual (e-sign ID, número interno)';
