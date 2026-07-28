-- ============================================================================
-- RBAC POR CONVITE — MEMBERSHIP INVITES
-- ============================================================================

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

CREATE INDEX IF NOT EXISTS membership_invites_org_idx
  ON public.membership_invites(organization_id);
CREATE INDEX IF NOT EXISTS membership_invites_email_idx
  ON public.membership_invites(lower(email));
CREATE INDEX IF NOT EXISTS membership_invites_token_idx
  ON public.membership_invites(token);

ALTER TABLE public.membership_invites ENABLE ROW LEVEL SECURITY;

CREATE POLICY mi_read ON public.membership_invites
  FOR SELECT TO authenticated
  USING (has_any_role(auth.uid(), organization_id, ARRAY['owner','admin']::app_role[]));

CREATE POLICY mi_insert ON public.membership_invites
  FOR INSERT TO authenticated
  WITH CHECK (has_any_role(auth.uid(), organization_id, ARRAY['owner','admin']::app_role[]));

CREATE OR REPLACE FUNCTION public.create_membership_invite(
  _org_id uuid,
  _email text,
  _role public.app_role DEFAULT 'viewer',
  _expires_days integer DEFAULT 7
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inv_id uuid;
  caller uuid := auth.uid();
BEGIN
  IF caller IS NULL THEN RAISE EXCEPTION 'auth_required'; END IF;
  IF NOT public.has_any_role(caller, _org_id, ARRAY['owner','admin']::app_role[]) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF btrim(coalesce(_email, '')) = '' THEN
    RAISE EXCEPTION 'invalid_payload: email obrigatorio';
  END IF;
  IF _role NOT IN ('owner','admin','dpo','manager','viewer') THEN
    RAISE EXCEPTION 'invalid_payload: role invalido para convite';
  END IF;
  IF _expires_days < 1 OR _expires_days > 30 THEN
    RAISE EXCEPTION 'invalid_payload: expires_days deve ser 1..30';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.membership_invites
    WHERE organization_id = _org_id
      AND lower(email) = lower(_email)
      AND accepted_at IS NULL
      AND expires_at > now()
  ) THEN
    RAISE EXCEPTION 'duplicate_invite: convite pendente ja existe para este email';
  END IF;

  INSERT INTO public.membership_invites (organization_id, email, role, created_by, expires_at)
  VALUES (_org_id, lower(btrim(_email)), _role, caller, now() + (_expires_days || ' days')::interval)
  RETURNING id INTO inv_id;

  RETURN inv_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_membership_invite(uuid, text, app_role, integer)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.accept_membership_invite(_token text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inv record;
  caller uuid := auth.uid();
  caller_email text;
BEGIN
  IF caller IS NULL THEN RAISE EXCEPTION 'auth_required'; END IF;

  SELECT * INTO inv FROM public.membership_invites
  WHERE token = _token FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'invalid_token'; END IF;
  IF inv.accepted_at IS NOT NULL THEN RAISE EXCEPTION 'already_accepted'; END IF;
  IF inv.expires_at < now() THEN RAISE EXCEPTION 'expired'; END IF;

  SELECT email INTO caller_email FROM auth.users WHERE id = caller;
  IF lower(caller_email) <> lower(inv.email) THEN
    RAISE EXCEPTION 'email_mismatch: convite nao pertence a este email';
  END IF;

  INSERT INTO public.user_roles (user_id, organization_id, role)
  VALUES (caller, inv.organization_id, inv.role)
  ON CONFLICT (user_id, organization_id, role) DO NOTHING;

  UPDATE public.profiles
  SET organization_id = inv.organization_id
  WHERE id = caller AND organization_id IS NULL;

  UPDATE public.membership_invites
  SET accepted_at = now(), accepted_by = caller
  WHERE id = inv.id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.accept_membership_invite(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.list_membership_invites(_org_id uuid)
RETURNS TABLE (
  id uuid,
  email text,
  role public.app_role,
  token text,
  expires_at timestamptz,
  accepted_at timestamptz,
  created_at timestamptz
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_any_role(auth.uid(), _org_id, ARRAY['owner','admin']::app_role[]) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  RETURN QUERY
    SELECT mi.id, mi.email, mi.role, mi.token, mi.expires_at, mi.accepted_at, mi.created_at
    FROM public.membership_invites mi
    WHERE mi.organization_id = _org_id
    ORDER BY mi.created_at DESC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.list_membership_invites(uuid) TO authenticated;