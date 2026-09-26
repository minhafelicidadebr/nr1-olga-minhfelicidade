-- PILOT_PREP_GOVERNANCE_REGISTRY — governed consent/privacy version registry
-- + instrument governance promotion workflow
-- ============================================================================
-- Two additive capabilities needed so pilot preparation never requires SQL:
--
-- 1. governance_documents: an org-scoped registry of consent/privacy_notice
--    document VERSIONS (references, not legal content). Lets the operator
--    SELECT a governed version instead of typing an arbitrary string into
--    request_pilot_activation. This migration does not write or approve any
--    legal text — it manages version references and readiness only.
--
-- 2. promote_instrument_governance: privileged, explicit-confirm, audited RPC
--    that moves an instrument_versions row to status='production_approved'
--    and/or usage_scope='real_worker_approved'. This is the only additive
--    capability this migration adds toward PILOT_READY that touches
--    instrument_versions, and it edits governance metadata only — it cannot
--    change `manifest`, `scoring`, `license`, or any COPSOQ content.
--
-- Forward-only, additive. Does not touch risk_engine, k-anonymity, tenant
-- isolation, GRO review, retention core, or pilot_activations' own state
-- machine (request/approve/activate/revoke are unchanged).
-- ============================================================================

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.organizations') IS NULL THEN
    RAISE EXCEPTION 'pilot_prep_governance_precondition_failed: organizations missing';
  END IF;
  IF to_regclass('public.instrument_versions') IS NULL THEN
    RAISE EXCEPTION 'pilot_prep_governance_precondition_failed: instrument_versions missing';
  END IF;
  IF to_regprocedure('public.has_any_role(uuid,uuid,app_role[])') IS NULL THEN
    RAISE EXCEPTION 'pilot_prep_governance_precondition_failed: has_any_role missing';
  END IF;
  IF to_regprocedure('public.append_audit_event(text,text,text,jsonb)') IS NULL THEN
    RAISE EXCEPTION 'pilot_prep_governance_precondition_failed: append_audit_event missing';
  END IF;
END $$;

-- ── SCHEMA: governance_documents ─────────────────────────────────────────────
CREATE TABLE public.governance_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  document_type text NOT NULL CHECK (document_type IN ('consent', 'privacy_notice')),
  version text NOT NULL CHECK (btrim(version) <> ''),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'retired')),
  reference text NOT NULL DEFAULT '' , -- external reference/link to the actual reviewed content; not the content itself
  effective_at timestamptz,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, document_type, version)
);
COMMENT ON TABLE public.governance_documents IS
  'Version registry only. Does not store or approve legal/privacy content. '
  'A published row means "this version reference is ready to be selected for '
  'a pilot activation request", not "this text was legally approved" — that '
  'determination happens outside this system before a document is marked '
  'published.';

ALTER TABLE public.governance_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY governance_documents_read ON public.governance_documents
  FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), organization_id, ARRAY['owner','admin','dpo','manager']::app_role[]));
REVOKE ALL ON TABLE public.governance_documents FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.governance_documents TO authenticated;

CREATE OR REPLACE FUNCTION public.create_governance_document(
  _organization_id uuid, _document_type text, _version text, _reference text
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE new_id uuid;
BEGIN
  IF NOT public.has_any_role(auth.uid(), _organization_id, ARRAY['owner','admin','dpo']::app_role[]) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  INSERT INTO public.governance_documents
    (organization_id, document_type, version, reference, created_by)
  VALUES (_organization_id, _document_type, _version, coalesce(_reference, ''), auth.uid())
  RETURNING id INTO new_id;
  PERFORM public.append_audit_event('governance_document.created', 'governance_documents', new_id::text,
    jsonb_build_object('document_type', _document_type, 'version', _version));
  RETURN new_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.publish_governance_document(_document_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE doc public.governance_documents%ROWTYPE;
BEGIN
  SELECT * INTO doc FROM public.governance_documents WHERE id = _document_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'document_not_found'; END IF;
  IF NOT public.has_any_role(auth.uid(), doc.organization_id, ARRAY['owner','admin','dpo']::app_role[]) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF doc.status <> 'draft' THEN RAISE EXCEPTION 'invalid_document_transition'; END IF;
  UPDATE public.governance_documents SET status = 'published', effective_at = now() WHERE id = doc.id;
  PERFORM public.append_audit_event('governance_document.published', 'governance_documents', doc.id::text,
    jsonb_build_object('document_type', doc.document_type, 'version', doc.version));
END;
$$;

REVOKE ALL ON FUNCTION public.create_governance_document(uuid,text,text,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.publish_governance_document(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION
  public.create_governance_document(uuid,text,text,text),
  public.publish_governance_document(uuid)
TO authenticated, service_role;

-- ── INSTRUMENT GOVERNANCE PROMOTION ──────────────────────────────────────────
-- Metadata-only: touches status/usage_scope/approved_at exclusively. Cannot
-- reach manifest/scoring/license by construction (no parameter for them).
CREATE OR REPLACE FUNCTION public.promote_instrument_governance(
  _instrument_version_id uuid,
  _target_status text,
  _target_usage_scope text,
  _confirm boolean
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE ver record;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _confirm IS NOT TRUE THEN RAISE EXCEPTION 'confirmation_required'; END IF;
  IF _target_status NOT IN ('in_review', 'production_approved') THEN
    RAISE EXCEPTION 'invalid_target_status';
  END IF;
  IF _target_usage_scope NOT IN ('synthetic_only', 'real_worker_blocked', 'real_worker_approved') THEN
    RAISE EXCEPTION 'invalid_target_usage_scope';
  END IF;

  SELECT id, status::text AS status, usage_scope INTO ver
    FROM public.instrument_versions WHERE id = _instrument_version_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'instrument_version_not_found'; END IF;

  -- instrument_versions/instrument_definitions have no organization_id and
  -- are shared platform-wide (every tenant's cycles reference the same
  -- canonical rows; instrument_versions_read has no org filter). A single
  -- org's owner/admin/dpo role must NOT be sufficient to promote a
  -- platform-shared instrument every other tenant's real-worker eligibility
  -- depends on. This requires the existing platform-level authority
  -- (platform_admins / is_platform_admin), the same primitive already used
  -- for other non-tenant-scoped actions, not a tenant role check.
  IF NOT public.is_platform_admin(auth.uid()) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  UPDATE public.instrument_versions
     SET status = _target_status::instrument_status,
         usage_scope = _target_usage_scope,
         approved_at = CASE WHEN _target_status = 'production_approved' THEN now() ELSE approved_at END
   WHERE id = _instrument_version_id;

  PERFORM public.append_audit_event('instrument_governance.promoted', 'instrument_versions',
    _instrument_version_id::text,
    jsonb_build_object('from_status', ver.status, 'to_status', _target_status,
      'from_usage_scope', ver.usage_scope, 'to_usage_scope', _target_usage_scope));
END;
$$;

REVOKE ALL ON FUNCTION public.promote_instrument_governance(uuid,text,text,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.promote_instrument_governance(uuid,text,text,boolean)
  TO authenticated, service_role;

-- ── POSTCONDITION CHECKS ─────────────────────────────────────────────────────
DO $$
BEGIN
  IF to_regclass('public.governance_documents') IS NULL THEN
    RAISE EXCEPTION 'pilot_prep_governance_postcondition_failed: governance_documents missing';
  END IF;
  IF has_table_privilege('anon', 'public.governance_documents', 'SELECT,INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'pilot_prep_governance_postcondition_failed: anon has DML on governance_documents';
  END IF;
  IF has_table_privilege('authenticated', 'public.governance_documents', 'INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'pilot_prep_governance_postcondition_failed: authenticated has direct write DML';
  END IF;
  IF has_function_privilege('public', 'public.promote_instrument_governance(uuid,text,text,boolean)', 'EXECUTE') THEN
    RAISE EXCEPTION 'pilot_prep_governance_postcondition_failed: PUBLIC gained default EXECUTE';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.promote_instrument_governance(uuid,text,text,boolean)', 'EXECUTE') THEN
    RAISE EXCEPTION 'pilot_prep_governance_postcondition_failed: authenticated cannot execute promotion RPC';
  END IF;
END $$;

COMMIT;
