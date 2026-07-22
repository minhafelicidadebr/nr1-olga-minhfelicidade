-- ============================================================================
-- BACKOFFICE — PLATFORM ADMINS E LEITURA DE LEADS
-- ----------------------------------------------------------------------------
-- Ref.: docs/MVP_GTM.md. Os papéis do app (app_role) são ESCOPADOS POR
-- ORGANIZAÇÃO (owner/admin/dpo/manager/viewer/respondent). Leads são prospects
-- SEM organização, então precisam de um papel de PLATAFORMA (super-admin),
-- que não existia. Introduzimos uma allowlist explícita `platform_admins`.
--
-- Segurança:
--   * `platform_admins` tem RLS fail-closed (deny-by-default). A inclusão do
--     PRIMEIRO admin é bootstrap manual via service_role (SQL editor do
--     Lovable Cloud) — ver nota ao final.
--   * `is_platform_admin` é SECURITY DEFINER e não vaza a tabela.
--   * `admin_list_leads` só retorna dados se o chamador for platform admin;
--     caso contrário, RAISE 'forbidden' (fail-closed).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.platform_admins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- RLS fail-closed: nenhuma policy → nega tudo para anon/authenticated.
-- A gestão da allowlist é feita via service_role (bypassa RLS).
ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;

-- ── Helper: o chamador é platform admin? ────────────────────────────────────
CREATE OR REPLACE FUNCTION public.is_platform_admin(_uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.platform_admins WHERE user_id = _uid);
$$;

-- Conveniência para gate de UI (não expõe a tabela, só um booleano).
CREATE OR REPLACE FUNCTION public.am_i_platform_admin()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_platform_admin(auth.uid());
$$;

GRANT EXECUTE ON FUNCTION public.am_i_platform_admin() TO authenticated;

-- ── Leitura de leads (somente platform admin) ───────────────────────────────
CREATE OR REPLACE FUNCTION public.admin_list_leads(_limit integer DEFAULT 200)
RETURNS TABLE (
  id uuid,
  email text,
  organization_name text,
  headcount integer,
  sector text,
  plan_interest text,
  note text,
  source text,
  created_at timestamptz
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  RETURN QUERY
    SELECT l.id, l.email, l.organization_name, l.headcount, l.sector,
           l.plan_interest, l.note, l.source, l.created_at
    FROM public.leads l
    ORDER BY l.created_at DESC
    LIMIT GREATEST(1, LEAST(_limit, 1000));
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_list_leads(integer) TO authenticated;

-- ============================================================================
-- BOOTSTRAP MANUAL (executar UMA vez no SQL editor do Lovable Cloud):
--
--   INSERT INTO public.platform_admins (user_id, note)
--   SELECT id, 'bootstrap super-admin'
--   FROM auth.users WHERE email = 'SEU_EMAIL_AQUI'
--   ON CONFLICT (user_id) DO NOTHING;
--
-- A partir daí, esse usuário vê /leads no app e pode gerir a allowlist via SQL.
-- ============================================================================
