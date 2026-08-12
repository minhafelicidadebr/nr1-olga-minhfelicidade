-- Remove implicit PUBLIC execute grants, then grant only what the app needs.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    JOIN pg_language l ON l.oid = p.prolang
    WHERE n.nspname = 'public' AND l.lanname <> 'c'
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', r.sig);
  END LOOP;
END $$;

-- Anonymous survey / waitlist surface
GRANT EXECUTE ON FUNCTION public.submit_lead(text, text, integer, text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_response(text, jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.invitation_lookup(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.find_org_by_invite_code(text) TO anon, authenticated;

-- Signed-in app surface
GRANT EXECUTE ON FUNCTION public.accept_membership_invite(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_membership_invite(uuid, text, app_role, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_membership_invites(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_leads(integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.am_i_platform_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.append_audit_event(text, text, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_audit_chain() TO authenticated;
GRANT EXECUTE ON FUNCTION public.compute_cycle_risk(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.compute_control_divergences(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_sst_organization(text, text, text, cycle_instrument) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_org_by_invite_code(text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_entitlements() TO authenticated;
GRANT EXECUTE ON FUNCTION public.provision_subscription(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cycle_response_counts() TO authenticated;
GRANT EXECUTE ON FUNCTION public.dashboard_response_count() TO authenticated;
GRANT EXECUTE ON FUNCTION public.match_kb_chunks(vector, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.search_kb_chunks_text(text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.next_document_version(uuid, document_kind, uuid) TO authenticated;