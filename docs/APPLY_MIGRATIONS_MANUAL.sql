-- ============================================================================
-- APLICAÇÃO MANUAL DE MIGRATIONS (colar no SQL Editor do Lovable Cloud)
-- ============================================================================
-- Execute este script SE as migrations não foram aplicadas automaticamente
-- pelo deploy do Lovable. Rode na ordem abaixo.
--
-- IMPORTANTE: Rode cada bloco separadamente se o SQL Editor não aceitar tudo
-- de uma vez. Verifique se cada tabela/função já existe antes de rodar
-- (os IF NOT EXISTS e CREATE OR REPLACE protegem contra re-execução).
-- ============================================================================


-- ═══════════════════════════════════════════════════════════════════════════════
-- 1. SECURITY HARDENING (20260720100000)
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE OR REPLACE FUNCTION public.crr_compute_levels()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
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

CREATE OR REPLACE FUNCTION public.crr_guard_approval()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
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

DROP POLICY IF EXISTS documents_update_managers ON public.documents;
CREATE POLICY documents_update_managers ON public.documents
  FOR UPDATE TO authenticated
  USING (has_any_role(auth.uid(), organization_id, ARRAY['owner','admin','manager']::app_role[]))
  WITH CHECK (has_any_role(auth.uid(), organization_id, ARRAY['owner','admin','manager']::app_role[]));

DROP POLICY IF EXISTS documents_delete_managers ON public.documents;
CREATE POLICY documents_delete_managers ON public.documents
  FOR DELETE TO authenticated
  USING (has_any_role(auth.uid(), organization_id, ARRAY['owner','admin','manager']::app_role[]));


-- ═══════════════════════════════════════════════════════════════════════════════
-- 2. LEADS CAPTURE (20260721100000)
-- ═══════════════════════════════════════════════════════════════════════════════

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

ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;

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
BEGIN
  norm_email := lower(btrim(coalesce(_email, '')));
  IF norm_email = '' OR length(norm_email) > 200 THEN
    RAISE EXCEPTION 'invalid_payload: email obrigatorio (<=200 chars)';
  END IF;
  IF norm_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN
    RAISE EXCEPTION 'invalid_payload: email invalido';
  END IF;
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

  SELECT count(*) INTO per_email_count
  FROM public.leads
  WHERE lower(email) = norm_email AND created_at > now() - interval '1 hour';
  IF per_email_count >= 3 THEN RAISE EXCEPTION 'rate_limited'; END IF;

  SELECT count(*) INTO global_count
  FROM public.leads WHERE created_at > now() - interval '1 minute';
  IF global_count >= 60 THEN RAISE EXCEPTION 'rate_limited'; END IF;

  INSERT INTO public.leads
    (email, organization_name, headcount, sector, plan_interest, note, source)
  VALUES
    (norm_email, _organization_name, _headcount, _sector, _plan_interest, _note, _source)
  RETURNING id INTO new_id;

  RETURN new_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_lead(text, text, integer, text, text, text, text)
  TO anon, authenticated;


-- ═══════════════════════════════════════════════════════════════════════════════
-- 3. PLATFORM ADMINS + LEADS BACKOFFICE (20260721110000)
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.platform_admins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_platform_admin(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.platform_admins WHERE user_id = _uid);
$$;

CREATE OR REPLACE FUNCTION public.am_i_platform_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_platform_admin(auth.uid());
$$;

GRANT EXECUTE ON FUNCTION public.am_i_platform_admin() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_list_leads(_limit integer DEFAULT 200)
RETURNS TABLE (
  id uuid, email text, organization_name text, headcount integer,
  sector text, plan_interest text, note text, source text, created_at timestamptz
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  RETURN QUERY
    SELECT l.id, l.email, l.organization_name, l.headcount, l.sector,
           l.plan_interest, l.note, l.source, l.created_at
    FROM public.leads l ORDER BY l.created_at DESC
    LIMIT GREATEST(1, LEAST(_limit, 1000));
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_list_leads(integer) TO authenticated;


-- ═══════════════════════════════════════════════════════════════════════════════
-- 4. MEMBERSHIP INVITES RBAC (20260721120000)
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.membership_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  email text NOT NULL,
  role public.app_role NOT NULL DEFAULT 'viewer',
  token text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(24), 'hex'),
  created_by uuid NOT NULL REFERENCES auth.users(id),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  accepted_at timestamptz,
  accepted_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS membership_invites_org_idx ON public.membership_invites(organization_id);
CREATE INDEX IF NOT EXISTS membership_invites_email_idx ON public.membership_invites(lower(email));
CREATE INDEX IF NOT EXISTS membership_invites_token_idx ON public.membership_invites(token);

ALTER TABLE public.membership_invites ENABLE ROW LEVEL SECURITY;

CREATE POLICY mi_read ON public.membership_invites FOR SELECT TO authenticated
  USING (has_any_role(auth.uid(), organization_id, ARRAY['owner','admin']::app_role[]));
CREATE POLICY mi_insert ON public.membership_invites FOR INSERT TO authenticated
  WITH CHECK (has_any_role(auth.uid(), organization_id, ARRAY['owner','admin']::app_role[]));

CREATE OR REPLACE FUNCTION public.create_membership_invite(
  _org_id uuid, _email text, _role public.app_role DEFAULT 'viewer', _expires_days integer DEFAULT 7
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE inv_id uuid; caller uuid := auth.uid();
BEGIN
  IF caller IS NULL THEN RAISE EXCEPTION 'auth_required'; END IF;
  IF NOT public.has_any_role(caller, _org_id, ARRAY['owner','admin']::app_role[]) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF btrim(coalesce(_email, '')) = '' THEN RAISE EXCEPTION 'invalid_payload: email obrigatorio'; END IF;
  IF _role NOT IN ('owner','admin','dpo','manager','viewer') THEN RAISE EXCEPTION 'invalid_payload: role invalido'; END IF;
  IF _expires_days < 1 OR _expires_days > 30 THEN RAISE EXCEPTION 'invalid_payload: expires_days 1..30'; END IF;
  IF EXISTS (SELECT 1 FROM public.membership_invites WHERE organization_id = _org_id AND lower(email) = lower(_email) AND accepted_at IS NULL AND expires_at > now()) THEN
    RAISE EXCEPTION 'duplicate_invite';
  END IF;
  INSERT INTO public.membership_invites (organization_id, email, role, created_by, expires_at)
  VALUES (_org_id, lower(btrim(_email)), _role, caller, now() + (_expires_days || ' days')::interval)
  RETURNING id INTO inv_id;
  RETURN inv_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_membership_invite(uuid, text, app_role, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.accept_membership_invite(_token text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE inv record; caller uuid := auth.uid(); caller_email text;
BEGIN
  IF caller IS NULL THEN RAISE EXCEPTION 'auth_required'; END IF;
  SELECT * INTO inv FROM public.membership_invites WHERE token = _token FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'invalid_token'; END IF;
  IF inv.accepted_at IS NOT NULL THEN RAISE EXCEPTION 'already_accepted'; END IF;
  IF inv.expires_at < now() THEN RAISE EXCEPTION 'expired'; END IF;
  SELECT email INTO caller_email FROM auth.users WHERE id = caller;
  IF lower(caller_email) <> lower(inv.email) THEN RAISE EXCEPTION 'email_mismatch'; END IF;
  INSERT INTO public.user_roles (user_id, organization_id, role)
  VALUES (caller, inv.organization_id, inv.role) ON CONFLICT DO NOTHING;
  UPDATE public.profiles SET organization_id = inv.organization_id WHERE id = caller AND organization_id IS NULL;
  UPDATE public.membership_invites SET accepted_at = now(), accepted_by = caller WHERE id = inv.id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.accept_membership_invite(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.list_membership_invites(_org_id uuid)
RETURNS TABLE (id uuid, email text, role public.app_role, token text, expires_at timestamptz, accepted_at timestamptz, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_any_role(auth.uid(), _org_id, ARRAY['owner','admin']::app_role[]) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  RETURN QUERY SELECT mi.id, mi.email, mi.role, mi.token, mi.expires_at, mi.accepted_at, mi.created_at
    FROM public.membership_invites mi WHERE mi.organization_id = _org_id ORDER BY mi.created_at DESC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.list_membership_invites(uuid) TO authenticated;


-- ═══════════════════════════════════════════════════════════════════════════════
-- 5. BOOTSTRAP PLATFORM ADMIN
-- ═══════════════════════════════════════════════════════════════════════════════

INSERT INTO public.platform_admins (user_id, note)
SELECT id, 'bootstrap: Carlos Jacobino (founder) — 23/07/2026'
FROM auth.users
WHERE email = 'minhafelicidadebr@gmail.com'
ON CONFLICT (user_id) DO NOTHING;
