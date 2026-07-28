-- ============================================================================
-- ONDA 1 (fecho) — BINDING CICLO ↔ VERSÃO DE INSTRUMENTO
-- ============================================================================

ALTER TABLE public.cycles
  ADD COLUMN IF NOT EXISTS instrument_version_id uuid
    REFERENCES public.instrument_versions(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_cycles_instrument_version
  ON public.cycles(instrument_version_id);

CREATE OR REPLACE FUNCTION public.instrument_version_item_ids(_version_id uuid)
RETURNS text[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT coalesce(array_agg(item_id), ARRAY[]::text[])
  FROM public.instrument_items
  WHERE version_id = _version_id;
$$;

GRANT EXECUTE ON FUNCTION public.instrument_version_item_ids(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.instrument_version_status(_version_id uuid)
RETURNS public.instrument_status
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT status FROM public.instrument_versions WHERE id = _version_id;
$$;

GRANT EXECUTE ON FUNCTION public.instrument_version_status(uuid) TO authenticated;