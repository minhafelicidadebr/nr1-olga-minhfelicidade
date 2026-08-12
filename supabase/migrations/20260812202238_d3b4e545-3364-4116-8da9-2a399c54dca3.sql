-- 1. search_path on remaining function
CREATE OR REPLACE FUNCTION public.audit_hash_body(_prev text, _org uuid, _actor uuid, _event_type text, _entity text, _entity_id text, _payload jsonb, _ts timestamp with time zone)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT concat_ws('|',
    coalesce(_prev, ''),
    _org::text,
    coalesce(_actor::text, ''),
    _event_type,
    _entity,
    coalesce(_entity_id, ''),
    _payload::text,
    to_char(_ts AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  );
$$;

-- 2. Role-restricted writes
DROP POLICY IF EXISTS gro_resp_member_upsert ON public.gro_responsibilities;
CREATE POLICY gro_resp_managers_write ON public.gro_responsibilities
  FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), organization_id, ARRAY['owner','admin','manager']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), organization_id, ARRAY['owner','admin','manager']::app_role[]));

DROP POLICY IF EXISTS participation_member ON public.participation_plans;
CREATE POLICY participation_member_select ON public.participation_plans
  FOR SELECT TO authenticated
  USING (organization_id = public.current_org());
CREATE POLICY participation_managers_write ON public.participation_plans
  FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), organization_id, ARRAY['owner','admin','manager']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), organization_id, ARRAY['owner','admin','manager']::app_role[]));

DROP POLICY IF EXISTS prelim_risks_member ON public.preliminary_risks;
CREATE POLICY prelim_risks_member_select ON public.preliminary_risks
  FOR SELECT TO authenticated
  USING (organization_id = public.current_org());
CREATE POLICY prelim_risks_managers_write ON public.preliminary_risks
  FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), organization_id, ARRAY['owner','admin','manager']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), organization_id, ARRAY['owner','admin','manager']::app_role[]));

-- 3. Storage: explicit, scoped update/delete for documents bucket
DROP POLICY IF EXISTS docs_update_managers ON storage.objects;
CREATE POLICY docs_update_managers ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'documents' AND public.has_any_role(auth.uid(), ((storage.foldername(name))[1])::uuid, ARRAY['owner','admin','manager']::app_role[]))
  WITH CHECK (bucket_id = 'documents' AND public.has_any_role(auth.uid(), ((storage.foldername(name))[1])::uuid, ARRAY['owner','admin','manager']::app_role[]));

DROP POLICY IF EXISTS docs_delete_managers ON storage.objects;
CREATE POLICY docs_delete_managers ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'documents' AND public.has_any_role(auth.uid(), ((storage.foldername(name))[1])::uuid, ARRAY['owner','admin','manager']::app_role[]));

-- 4. Revoke EXECUTE on internal-only functions from anon/authenticated
REVOKE EXECUTE ON FUNCTION public.audit_hash_body(text, uuid, uuid, text, text, text, jsonb, timestamptz) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, uuid, app_role) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.has_any_role(uuid, uuid, app_role[]) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.current_org() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.gate_enabled(text) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_platform_admin(uuid) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.instrument_version_approved(uuid) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.instrument_version_item_ids(uuid) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.instrument_version_status(uuid) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.kb_chunks_pending_embeddings() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.next_document_version(uuid, document_kind, uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.generate_invite_code() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.crr_compute_levels() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.crr_guard_approval() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.touch_updated_at() FROM anon, authenticated;

-- 5. Revoke anon EXECUTE on functions that require a signed-in user
REVOKE EXECUTE ON FUNCTION public.accept_membership_invite(text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.create_membership_invite(uuid, text, app_role, integer) FROM anon;
REVOKE EXECUTE ON FUNCTION public.list_membership_invites(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.admin_list_leads(integer) FROM anon;
REVOKE EXECUTE ON FUNCTION public.am_i_platform_admin() FROM anon;
REVOKE EXECUTE ON FUNCTION public.append_audit_event(text, text, text, jsonb) FROM anon;
REVOKE EXECUTE ON FUNCTION public.verify_audit_chain() FROM anon;
REVOKE EXECUTE ON FUNCTION public.compute_cycle_risk(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.compute_control_divergences(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.create_sst_organization(text, text, text, cycle_instrument) FROM anon;
REVOKE EXECUTE ON FUNCTION public.join_org_by_invite_code(text, text, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.current_entitlements() FROM anon;
REVOKE EXECUTE ON FUNCTION public.provision_subscription(uuid, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.cycle_response_counts() FROM anon;
REVOKE EXECUTE ON FUNCTION public.dashboard_response_count() FROM anon;
REVOKE EXECUTE ON FUNCTION public.match_kb_chunks(vector, integer) FROM anon;
REVOKE EXECUTE ON FUNCTION public.search_kb_chunks_text(text, integer) FROM anon;