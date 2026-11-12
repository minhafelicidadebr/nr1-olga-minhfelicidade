DROP POLICY IF EXISTS iv_read ON public.instrument_versions;
ALTER POLICY scientific_approvals_read ON public.scientific_approvals
  USING (auth.uid() = created_by OR auth.uid() = reviewer_user_id OR public.is_platform_admin(auth.uid()));