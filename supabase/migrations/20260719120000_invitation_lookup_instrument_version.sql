-- ============================================================================
-- ONDA 1 (fecho) — invitation_lookup EXPÕE O BINDING CICLO ↔ VERSÃO
-- ----------------------------------------------------------------------------
-- Ref.: .kiro/specs/copsoq-instrumento-canonico/design.md — Requirement 5.1.
--
-- `cycles.instrument_version_id` foi adicionada (nullable, FK para
-- `instrument_versions(id)` ON DELETE SET NULL) pela migration
-- `20260719110000_cycle_instrument_version_binding.sql`. Esta migration
-- estende `public.invitation_lookup` para retornar essa coluna, permitindo
-- que o Respondent_Renderer (`respond.$token.tsx`) resolva, a partir do
-- token de convite, qual manifesto de instrumento governado (Registry) deve
-- ser renderizado — em vez de assumir sempre o `DEMO_INSTRUMENT`.
--
-- Mudar o `RETURNS TABLE` de uma função existente no Postgres exige
-- DROP + CREATE (CREATE OR REPLACE não permite alterar a lista de colunas de
-- retorno). Nenhum campo hoje retornado é removido ou reordenado antes do
-- novo campo; `instrument_version_id` é apenas acrescentado ao final da
-- lista. Para ciclos legados (sem binding), o valor retornado é `NULL`,
-- preservando 100% do comportamento atual.
-- ============================================================================

DROP FUNCTION IF EXISTS public.invitation_lookup(text);
CREATE FUNCTION public.invitation_lookup(_token text)
RETURNS TABLE (
  cycle_id uuid,
  cycle_name text,
  instrument cycle_instrument,
  unit_id uuid,
  unit_name text,
  organization_name text,
  uses_remaining integer,
  expired boolean,
  instrument_version_id uuid
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    c.id, c.name, c.instrument,
    u.id, u.name, o.name,
    GREATEST(i.max_uses - i.uses, 0),
    (i.expires_at IS NOT NULL AND i.expires_at < now()),
    c.instrument_version_id
  FROM public.invitations i
  JOIN public.cycles c ON c.id = i.cycle_id
  JOIN public.organizations o ON o.id = i.organization_id
  LEFT JOIN public.units u ON u.id = i.unit_id
  WHERE i.token = _token
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.invitation_lookup(text) TO anon, authenticated;
