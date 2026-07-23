-- ============================================================================
-- RBAC POR CONVITE — MEMBERSHIP INVITES
-- ----------------------------------------------------------------------------
-- Ref.: PRODUCTION_READINESS.md (bloqueador P0 "RBAC por convite").
-- Substitui o modelo de join-by-code público (auto-atribuição de papel) por
-- convites nominais com:
--   1) Papel pré-definido (role atribuído ANTES de aceitar).
--   2) Expiração (default 7 dias).
--   3) Single-use (aceitar consome o convite).
--   4) Aprovação (admin/owner cria; o convidado aceita; nenhum self-assign).
--
-- Fluxo: admin cria convite → e-mail recebe token → convidado clica →
-- accept_membership_invite registra user_role + vincula à org → done.
--
-- O código de convite antigo (join_org_by_invite_code) permanece funcional
-- por retrocompatibilidade, mas o self-assignment de MANAGER por código já
-- foi bloqueado na Onda 0 (migration 20260718120000). Novos convites de
-- manager/admin usam exclusivamente este novo fluxo.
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

-- RLS: apenas admin/owner da org podem criar e ver convites da própria org.
ALTER TABLE public.membership_invites ENABLE ROW LEVEL SECURITY;

CREATE POLICY mi_read ON public.membership_invites
  FOR SELECT TO authenticated
  USING (has_any_role(auth.uid(), organization_id, ARRAY['owner','admin']::app_role[]));

CREATE POLICY mi_insert ON public.membership_invites
  FOR INSERT TO authenticated
  WITH CHECK (has_any_role(auth.uid(), organization_id, ARRAY['owner','admin']::app_role[]));

-- Ninguém pode UPDATE/DELETE diretamente (aceitar é via RPC).

-- ── RPC: criar convite ──────────────────────────────────────────────────────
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

  -- Só owner/admin pode convidar.
  IF NOT public.has_any_role(caller, _org_id, ARRAY['owner','admin']::app_role[]) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  -- Validações.
  IF btrim(coalesce(_email, '')) = '' THEN
    RAISE EXCEPTION 'invalid_payload: email obrigatorio';
  END IF;
  IF _role NOT IN ('owner','admin','dpo','manager','viewer') THEN
    RAISE EXCEPTION 'invalid_payload: role invalido para convite';
  END IF;
  IF _expires_days < 1 OR _expires_days > 30 THEN
    RAISE EXCEPTION 'invalid_payload: expires_days deve ser 1..30';
  END IF;

  -- Impedir convite duplicado pendente para o mesmo email+org.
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

-- ── RPC: aceitar convite (o convidado chama) ────────────────────────────────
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

  -- Verificar que o email do caller corresponde ao convite.
  SELECT email INTO caller_email FROM auth.users WHERE id = caller;
  IF lower(caller_email) <> lower(inv.email) THEN
    RAISE EXCEPTION 'email_mismatch: convite nao pertence a este email';
  END IF;

  -- Atribuir role.
  INSERT INTO public.user_roles (user_id, organization_id, role)
  VALUES (caller, inv.organization_id, inv.role)
  ON CONFLICT (user_id, organization_id, role) DO NOTHING;

  -- Vincular profile à org (se não vinculado).
  UPDATE public.profiles
  SET organization_id = inv.organization_id
  WHERE id = caller AND organization_id IS NULL;

  -- Marcar como aceito (single-use).
  UPDATE public.membership_invites
  SET accepted_at = now(), accepted_by = caller
  WHERE id = inv.id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.accept_membership_invite(text) TO authenticated;

-- ── RPC: listar convites pendentes da org (admin) ───────────────────────────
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
