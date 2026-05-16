REVOKE ALL ON FUNCTION public.create_sst_organization(text, text, text, public.cycle_instrument) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_sst_organization(text, text, text, public.cycle_instrument) FROM anon;
GRANT EXECUTE ON FUNCTION public.create_sst_organization(text, text, text, public.cycle_instrument) TO authenticated;

DROP POLICY IF EXISTS "org_insert_authenticated" ON public.organizations;