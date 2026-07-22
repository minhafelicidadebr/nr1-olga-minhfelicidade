-- ============================================================================
-- MVP GTM — CAPTAÇÃO ESTRUTURADA DE LEADS
-- ----------------------------------------------------------------------------
-- Ref.: docs/MVP_GTM.md (funil de lead-gen sem billing ativo).
--   1) Tabela `leads` (prospects — NÃO são dados de trabalhadores).
--   2) RLS fail-closed: nenhuma role da aplicação (anon/authenticated) lê,
--      atualiza ou deleta. Inserção só pela RPC SECURITY DEFINER `submit_lead`.
--      Leitura fica restrita ao service_role (painel/backoffice).
--   3) `submit_lead`: valida payload e aplica rate limit (por e-mail e global),
--      espelhando o padrão anti-stuffing de `submit_response`.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  organization_name text,
  headcount integer,
  sector text,
  plan_interest text,
  note text,
  source text NOT NULL DEFAULT 'pricing_page',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS leads_created_at_idx ON public.leads (created_at DESC);
CREATE INDEX IF NOT EXISTS leads_email_idx ON public.leads (lower(email));

-- ── RLS fail-closed ─────────────────────────────────────────────────────────
-- Habilita RLS sem nenhuma policy para anon/authenticated: nega tudo por padrão.
-- Prospects não pertencem a uma organização; leitura é backoffice (service_role,
-- que ignora RLS). Inserção acontece exclusivamente via `submit_lead`.
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
-- (nenhuma policy criada de propósito — deny-by-default)

-- ── RPC pública de submissão ────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.submit_lead(
  _email text,
  _organization_name text DEFAULT NULL,
  _headcount integer DEFAULT NULL,
  _sector text DEFAULT NULL,
  _plan_interest text DEFAULT NULL,
  _note text DEFAULT NULL,
  _source text DEFAULT 'pricing_page'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_id uuid;
  norm_email text;
  per_email_count integer;
  global_count integer;
  per_email_limit constant integer := 3;    -- máx. por e-mail / hora
  per_email_window constant interval := '1 hour';
  global_limit constant integer := 60;       -- máx. global / minuto (anti-flood)
  global_window constant interval := '1 minute';
BEGIN
  -- Normalização e validação de e-mail.
  norm_email := lower(btrim(coalesce(_email, '')));
  IF norm_email = '' OR length(norm_email) > 200 THEN
    RAISE EXCEPTION 'invalid_payload: email obrigatorio (<=200 chars)';
  END IF;
  IF norm_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN
    RAISE EXCEPTION 'invalid_payload: email invalido';
  END IF;

  -- Validação de campos opcionais.
  IF _organization_name IS NOT NULL AND length(_organization_name) > 200 THEN
    RAISE EXCEPTION 'invalid_payload: organization_name excede 200 chars';
  END IF;
  IF _headcount IS NOT NULL AND (_headcount < 0 OR _headcount > 1000000) THEN
    RAISE EXCEPTION 'invalid_payload: headcount fora de 0..1000000';
  END IF;
  IF _sector IS NOT NULL AND length(_sector) > 120 THEN
    RAISE EXCEPTION 'invalid_payload: sector excede 120 chars';
  END IF;
  IF _plan_interest IS NOT NULL
     AND _plan_interest NOT IN ('trial', 'essencial', 'profissional', 'enterprise') THEN
    RAISE EXCEPTION 'invalid_payload: plan_interest desconhecido';
  END IF;
  IF _note IS NOT NULL AND length(_note) > 2000 THEN
    RAISE EXCEPTION 'invalid_payload: note excede 2000 chars';
  END IF;
  IF _source IS NULL OR length(_source) > 60 THEN
    RAISE EXCEPTION 'invalid_payload: source invalido (<=60 chars)';
  END IF;

  -- Rate limit por e-mail (janela deslizante).
  SELECT count(*) INTO per_email_count
  FROM public.leads
  WHERE lower(email) = norm_email
    AND created_at > now() - per_email_window;
  IF per_email_count >= per_email_limit THEN
    RAISE EXCEPTION 'rate_limited';
  END IF;

  -- Rate limit global (anti-flood).
  SELECT count(*) INTO global_count
  FROM public.leads
  WHERE created_at > now() - global_window;
  IF global_count >= global_limit THEN
    RAISE EXCEPTION 'rate_limited';
  END IF;

  INSERT INTO public.leads
    (email, organization_name, headcount, sector, plan_interest, note, source)
  VALUES
    (norm_email, _organization_name, _headcount, _sector, _plan_interest, _note, _source)
  RETURNING id INTO new_id;

  RETURN new_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_lead(
  text, text, integer, text, text, text, text
) TO anon, authenticated;
