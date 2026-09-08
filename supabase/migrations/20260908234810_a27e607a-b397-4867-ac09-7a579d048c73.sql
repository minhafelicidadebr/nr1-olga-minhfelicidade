GRANT EXECUTE ON FUNCTION public.current_org() TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, uuid, app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_any_role(uuid, uuid, app_role[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.gate_enabled(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_platform_admin(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.instrument_version_status(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.instrument_version_item_ids(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.instrument_version_approved(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.kb_chunks_pending_embeddings() TO authenticated;