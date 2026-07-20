-- ============================================================================
-- ONDA 1 — INSTRUMENT REGISTRY (governança de instrumentos)
-- ----------------------------------------------------------------------------
-- Espelha no banco o manifesto governado (src/lib/instruments). Nenhuma campanha
-- pode usar uma versão que não esteja `production_approved`. Ref.: ADR-0001,
-- PLANO §3.2 e §5.2.
-- Escritas são restritas (fail-closed): sem policy de escrita para usuários
-- comuns; gestão via service_role/processo de aprovação. Leitura liberada a
-- usuários autenticados para renderização e relatórios.
-- ============================================================================

DO $$ BEGIN
  CREATE TYPE public.instrument_status AS ENUM
    ('demo','draft','in_review','production_approved','retired');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.instrument_polarity AS ENUM ('positive','negative');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ── Definições (família de instrumento) ─────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.instrument_definitions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code        text NOT NULL UNIQUE,
  name        text NOT NULL,
  description text NOT NULL DEFAULT '',
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- ── Versões (imutáveis após aprovação) ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.instrument_versions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  definition_id uuid NOT NULL REFERENCES public.instrument_definitions(id) ON DELETE CASCADE,
  version       text NOT NULL,
  status        public.instrument_status NOT NULL DEFAULT 'draft',
  release_hash  text,
  license       jsonb NOT NULL DEFAULT '{}'::jsonb,
  scoring       jsonb NOT NULL DEFAULT '{}'::jsonb,
  manifest      jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at    timestamptz NOT NULL DEFAULT now(),
  approved_at   timestamptz,
  UNIQUE (definition_id, version)
);

CREATE TABLE IF NOT EXISTS public.instrument_scales (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id  uuid NOT NULL REFERENCES public.instrument_versions(id) ON DELETE CASCADE,
  scale_id    text NOT NULL,
  name        text NOT NULL,
  type        text NOT NULL DEFAULT 'ordinal',
  points      jsonb NOT NULL,
  UNIQUE (version_id, scale_id)
);

CREATE TABLE IF NOT EXISTS public.instrument_dimensions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id  uuid NOT NULL REFERENCES public.instrument_versions(id) ON DELETE CASCADE,
  key         text NOT NULL,
  label       text NOT NULL,
  help        text NOT NULL DEFAULT '',
  polarity    public.instrument_polarity NOT NULL,
  UNIQUE (version_id, key)
);

CREATE TABLE IF NOT EXISTS public.instrument_items (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id     uuid NOT NULL REFERENCES public.instrument_versions(id) ON DELETE CASCADE,
  item_id        text NOT NULL,
  dimension_key  text NOT NULL,
  text           text NOT NULL,
  scale_id       text NOT NULL,
  reverse_scored boolean NOT NULL DEFAULT false,
  UNIQUE (version_id, item_id)
);

CREATE TABLE IF NOT EXISTS public.instrument_approvals (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id  uuid NOT NULL REFERENCES public.instrument_versions(id) ON DELETE CASCADE,
  reviewer    text NOT NULL,
  role        text NOT NULL,
  approved_at timestamptz NOT NULL DEFAULT now(),
  notes       text NOT NULL DEFAULT ''
);

-- ── RLS: leitura para autenticados; escrita negada (fail-closed) ────────────
ALTER TABLE public.instrument_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.instrument_versions    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.instrument_scales      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.instrument_dimensions  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.instrument_items       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.instrument_approvals   ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'instrument_definitions','instrument_versions','instrument_scales',
    'instrument_dimensions','instrument_items','instrument_approvals'
  ] LOOP
    EXECUTE format(
      'DROP POLICY IF EXISTS %I ON public.%I;', t || '_read', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (true);',
      t || '_read', t);
  END LOOP;
END $$;

-- ── Gate de aprovação ───────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.instrument_version_approved(_version_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.instrument_versions
     WHERE id = _version_id AND status = 'production_approved'
  );
$$;

GRANT EXECUTE ON FUNCTION public.instrument_version_approved(uuid) TO authenticated;

-- ── Seed: instrumento de DEMONSTRAÇÃO (status 'demo', NUNCA aprovado) ────────
-- Reflete src/lib/instruments/demo-instrument.ts. É sintético e não validado.
INSERT INTO public.instrument_definitions (code, name, description)
VALUES ('demo_percepcao', 'Pesquisa de percepção (DEMO sintética)',
        'Instrumento sintético de demonstração. NÃO validado, NÃO é COPSOQ.')
ON CONFLICT (code) DO NOTHING;
