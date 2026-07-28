-- ============================================================================
-- BACKOFFICE — PLATFORM ADMINS E LEITURA DE LEADS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.platform_admins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_platform_admin(_uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.platform_admins WHERE user_id = _uid);
$$;

CREATE OR REPLACE FUNCTION public.am_i_platform_admin()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_platform_admin(auth.uid());
$$;

GRANT EXECUTE ON FUNCTION public.am_i_platform_admin() TO authenticated;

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