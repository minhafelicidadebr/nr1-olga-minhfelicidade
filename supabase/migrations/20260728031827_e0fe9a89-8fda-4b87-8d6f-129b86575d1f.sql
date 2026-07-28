-- ============================================================================
-- ONDA 1 (fecho) — invitation_lookup EXPÕE O BINDING CICLO ↔ VERSÃO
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