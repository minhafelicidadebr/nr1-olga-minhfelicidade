-- Reconcile the direct table grant required by the authenticated document flow.
-- RLS remains the authority for tenant and role checks; UPDATE/DELETE stay denied.
REVOKE ALL ON TABLE public.documents FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.documents TO authenticated;
