-- ============================================================================
-- ONDA 2 — ANTI-CORRELAÇÃO E INTEGRIDADE DE COLETA
-- ----------------------------------------------------------------------------
-- Ref.: ADR-0002, PLANO §6.1 (anti-correlação) e §6.2 (integridade).
--   1) Quebra o vínculo reversível resposta→convite (remove invitation_id).
--   2) submit_response passa a validar payload, aplicar rate limit e advisory
--      lock, sem persistir identificador de convite.
--   3) invitation_lookup deixa de expor invitation_id ao cliente anônimo.
-- ============================================================================

-- ── (1) Anti-correlação: remover o vínculo persistido ───────────────────────
-- A agregação usa apenas unit_id (grupo), nunca o convite individual.
ALTER TABLE public.responses DROP COLUMN IF EXISTS invitation_id;

-- ── Rate limit por token (janela deslizante simples) ────────────────────────
ALTER TABLE public.invitations
  ADD COLUMN IF NOT EXISTS rl_window_start timestamptz,
  ADD COLUMN IF NOT EXISTS rl_count integer NOT NULL DEFAULT 0;

-- ── (2) submit_response endurecido ──────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.submit_response(_token text, _answers jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inv record;
  new_id uuid;
  kv record;
  n_keys integer;
  rl_limit constant integer := 30;      -- máx. submissões por janela
  rl_window constant interval := '1 minute';
BEGIN
  -- Serializa por token (anti-stuffing / corrida).
  PERFORM pg_advisory_xact_lock(hashtext(_token));

  SELECT * INTO inv FROM public.invitations WHERE token = _token FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'invalid_token'; END IF;
  IF inv.expires_at IS NOT NULL AND inv.expires_at < now() THEN RAISE EXCEPTION 'expired'; END IF;
  IF inv.uses >= inv.max_uses THEN RAISE EXCEPTION 'exhausted'; END IF;

  -- Rate limit por janela deslizante.
  IF inv.rl_window_start IS NULL OR inv.rl_window_start < now() - rl_window THEN
    UPDATE public.invitations SET rl_window_start = now(), rl_count = 1 WHERE id = inv.id;
  ELSIF inv.rl_count >= rl_limit THEN
    RAISE EXCEPTION 'rate_limited';
  ELSE
    UPDATE public.invitations SET rl_count = rl_count + 1 WHERE id = inv.id;
  END IF;

  -- Validação de payload.
  IF _answers IS NULL OR jsonb_typeof(_answers) <> 'object' THEN
    RAISE EXCEPTION 'invalid_payload: answers deve ser um objeto';
  END IF;
  SELECT count(*) INTO n_keys FROM jsonb_object_keys(_answers);
  IF n_keys < 1 OR n_keys > 200 THEN
    RAISE EXCEPTION 'invalid_payload: numero de itens fora do limite (1..200)';
  END IF;
  IF pg_column_size(_answers) > 16384 THEN
    RAISE EXCEPTION 'invalid_payload: tamanho excede 16KB';
  END IF;
  -- Cada valor precisa ser numérico dentro de 0..100.
  FOR kv IN SELECT key, value FROM jsonb_each(_answers) LOOP
    IF jsonb_typeof(kv.value) <> 'number' THEN
      RAISE EXCEPTION 'invalid_payload: valor nao numerico em "%"', kv.key;
    END IF;
    IF (kv.value)::numeric < 0 OR (kv.value)::numeric > 100 THEN
      RAISE EXCEPTION 'invalid_payload: valor fora de 0..100 em "%"', kv.key;
    END IF;
  END LOOP;

  -- Insere SEM invitation_id (anti-correlação).
  INSERT INTO public.responses (cycle_id, unit_id, answers)
  VALUES (inv.cycle_id, inv.unit_id, _answers)
  RETURNING id INTO new_id;

  UPDATE public.invitations SET uses = uses + 1 WHERE id = inv.id;
  RETURN new_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_response(text, jsonb) TO anon, authenticated;

-- ── (3) invitation_lookup sem expor invitation_id ───────────────────────────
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
  expired boolean
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    c.id, c.name, c.instrument,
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
