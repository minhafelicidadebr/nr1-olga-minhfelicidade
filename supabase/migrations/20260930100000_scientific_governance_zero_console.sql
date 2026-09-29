-- SCIENTIFIC_GOVERNANCE_ZERO_CONSOLE — delta-only, fail-closed
-- ============================================================================
-- Closes the two remaining zero-console gaps for the canonical COPSOQ II-Br
-- BR40/23 instrument (b2000000-0000-4000-8000-000000000002):
--   METHODOLOGICAL_RATIONALE_REQUIRED
--   LICENSE_DECISION_REQUIRED
--
-- This migration does NOT:
--   - promote the instrument (status/usage_scope untouched)
--   - activate a pilot
--   - enable real_worker use
--   - create a scientific approval
--   - alter the 40-item/23-dimension structure, scoring, k-anonymity, or GRO
--   - relax any existing RLS policy or grant
--
-- Architecture:
--   - governance_documents (added in 20260925100000) gains a third
--     document_type: 'methodological_rationale'. This type is platform-wide
--     (the canonical instrument has no tenant owner), so organization_id is
--     relaxed to nullable *only* for this document_type — 'consent' and
--     'privacy_notice' remain org-scoped and NOT NULL as before, enforced by
--     a new CHECK. No existing row, policy, or grant is weakened.
--   - register_methodological_rationale(...) is a new, narrow,
--     platform-admin-only, fail-closed RPC. It does not reuse
--     create_governance_document/publish_governance_document (those are
--     tenant-role gated, not platform-admin gated, and don't fit a
--     platform-wide document) — it performs the equivalent create+publish
--     atomically under the platform-admin authority already used by
--     record_scientific_approval/record_license_decision. It is explicitly
--     idempotent on an exact (version, reference) repeat and fails closed
--     (methodological_rationale_version_conflict) on an ambiguous repeat
--     (same version, different reference) — it never silently overwrites.
--   - governance_documents_read (org-role RLS from 20260925100000) can never
--     match organization_id IS NULL, so a second, narrowly-scoped RLS policy
--     (governance_documents_platform_admin_read) and a read-only RPC
--     (get_methodological_rationale_state) are added so a platform admin can
--     always see the true persisted rationale state after a reload, not
--     only immediately after a mutation. Neither opens this table to
--     authenticated in general.
--   - record_license_decision is hardened in place (same signature) to
--     require a non-empty, non-placeholder evidence_reference for
--     PERMITTED/RESTRICTED/NOT_PERMITTED. PENDING may still omit it.
-- ============================================================================

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.governance_documents') IS NULL THEN
    RAISE EXCEPTION 'scientific_governance_zero_console_precondition_failed: governance_documents missing';
  END IF;
  IF to_regclass('public.instrument_versions') IS NULL THEN
    RAISE EXCEPTION 'scientific_governance_zero_console_precondition_failed: instrument_versions missing';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'instrument_versions'
       AND column_name = 'methodological_rationale_document_id'
  ) THEN
    RAISE EXCEPTION 'scientific_governance_zero_console_precondition_failed: methodological_rationale_document_id missing';
  END IF;
  IF to_regprocedure('public.record_license_decision(uuid,public.license_decision_status,text,text)') IS NULL THEN
    RAISE EXCEPTION 'scientific_governance_zero_console_precondition_failed: record_license_decision missing';
  END IF;
  IF to_regprocedure('public.is_platform_admin(uuid)') IS NULL THEN
    RAISE EXCEPTION 'scientific_governance_zero_console_precondition_failed: is_platform_admin missing';
  END IF;
  IF to_regprocedure('public.am_i_platform_admin()') IS NULL THEN
    RAISE EXCEPTION 'scientific_governance_zero_console_precondition_failed: am_i_platform_admin missing';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.am_i_platform_admin()', 'EXECUTE') THEN
    RAISE EXCEPTION 'scientific_governance_zero_console_precondition_failed: authenticated cannot execute am_i_platform_admin';
  END IF;
  IF to_regprocedure('public.append_audit_event(text,text,text,jsonb)') IS NULL THEN
    RAISE EXCEPTION 'scientific_governance_zero_console_precondition_failed: append_audit_event missing';
  END IF;
END $$;

-- ── SCHEMA: governance_documents gains methodological_rationale ────────────
-- Drop the auto-named document_type CHECK (there is exactly one such
-- constraint on this table; look it up rather than hardcode the name, in
-- case Postgres named it differently in some environment).
DO $$
DECLARE
  v_constraint_name text;
BEGIN
  SELECT con.conname INTO v_constraint_name
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
   WHERE nsp.nspname = 'public'
     AND rel.relname = 'governance_documents'
     AND con.contype = 'c'
     AND pg_get_constraintdef(con.oid) ILIKE '%document_type%';
  IF v_constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.governance_documents DROP CONSTRAINT %I', v_constraint_name);
  END IF;
END $$;

ALTER TABLE public.governance_documents
  ADD CONSTRAINT governance_documents_document_type_check
  CHECK (document_type IN ('consent', 'privacy_notice', 'methodological_rationale'));

-- organization_id must stay mandatory for the existing tenant-scoped types;
-- only the new platform-wide type may omit it. No existing row is affected
-- (organization_id was already NOT NULL and populated for every row).
ALTER TABLE public.governance_documents ALTER COLUMN organization_id DROP NOT NULL;

-- Fail-closed, exact per-type match (not a permissive OR): consent and
-- privacy_notice MUST carry a tenant organization_id; methodological_rationale
-- MUST NOT (it is platform-wide by construction and must never be
-- attributable to a single tenant). No document_type may silently fall
-- through either branch.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
   WHERE nsp.nspname = 'public'
     AND rel.relname = 'governance_documents'
     AND con.conname = 'governance_documents_org_scope_check'
  ) THEN
    ALTER TABLE public.governance_documents DROP CONSTRAINT governance_documents_org_scope_check;
  END IF;
  ALTER TABLE public.governance_documents
    ADD CONSTRAINT governance_documents_org_scope_check
    CHECK (
      (document_type = 'consent' AND organization_id IS NOT NULL)
      OR (document_type = 'privacy_notice' AND organization_id IS NOT NULL)
      OR (document_type = 'methodological_rationale' AND organization_id IS NULL)
    );
END $$;

COMMENT ON TABLE public.governance_documents IS
  'Version registry only. Does not store or approve legal/privacy/methodological '
  'content. A published row means "this version reference is ready to be '
  'selected" (consent/privacy_notice) or "this methodological rationale '
  'reference is published for this instrument version" (methodological_rationale), '
  'not that content was independently re-approved by this system.';

-- The prior UNIQUE(organization_id, document_type, version) cannot enforce
-- uniqueness when organization_id is NULL (NULLs are never equal in a
-- standard UNIQUE constraint) — add a dedicated partial unique index for the
-- platform-wide type so the same version can never be silently duplicated.
-- Predicate is deliberately explicit on BOTH organization_id IS NULL and
-- document_type='methodological_rationale', not just the latter, so it
-- reads unambiguously even though the org-scope CHECK above already makes
-- them equivalent for this document_type.
CREATE UNIQUE INDEX IF NOT EXISTS governance_documents_methodological_rationale_version_unique
  ON public.governance_documents (document_type, version)
  WHERE document_type = 'methodological_rationale' AND organization_id IS NULL;

-- ── RLS: platform-admin read path for platform-wide documents ───────────────
-- governance_documents_read (added in 20260925100000) is has_any_role(...,
-- organization_id, ...) — it can never match a row with organization_id
-- NULL, so a platform-wide methodological_rationale row would otherwise be
-- invisible to everyone via RLS, including the platform admin who just
-- registered it. This adds a SECOND, narrowly-scoped read policy: it does
-- NOT open governance_documents to authenticated in general, and it does
-- NOT touch the existing tenant-scoped policy or its rows. It matches only
-- rows where document_type='methodological_rationale' (implying
-- organization_id IS NULL per the CHECK above) AND the caller is a platform
-- admin.
--
-- CI FIX (post-PR#32 review): an RLS USING clause is evaluated under the
-- QUERYING role's own privileges, not under the function owner's — unlike a
-- call from inside a SECURITY DEFINER function body. `is_platform_admin(uuid)`
-- has deliberately had EXECUTE revoked from authenticated since
-- 20260916100000_orc2_bridge_04_execute_allowlist_fix.sql (service_role
-- only), so calling it directly here raised
-- "permission denied for function is_platform_admin" for every authenticated
-- query touching this table, and broke 10_execute_allowlist.test.sql's
-- invariant that every function referenced by an RLS policy must be
-- authenticated-executable. The correct, already-approved path is
-- `am_i_platform_admin()` (20260721110000): STABLE SECURITY DEFINER,
-- takes no arguments, reads auth.uid() internally, and is already
-- GRANT EXECUTE'd to authenticated for exactly this purpose (UI/RLS gating
-- without exposing platform_admins or is_platform_admin directly). This
-- does not widen is_platform_admin's grant in any way.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname = 'public' AND tablename = 'governance_documents'
       AND policyname = 'governance_documents_platform_admin_read'
  ) THEN
    DROP POLICY governance_documents_platform_admin_read ON public.governance_documents;
  END IF;
  CREATE POLICY governance_documents_platform_admin_read ON public.governance_documents
    FOR SELECT TO authenticated
    USING (document_type = 'methodological_rationale' AND public.am_i_platform_admin());
END $$;

-- ── RPC: get_methodological_rationale_state — read-only, platform-admin ────
-- Belt-and-suspenders on top of the RLS policy above: gives the frontend one
-- deterministic, SECURITY DEFINER read path that returns exactly what the UI
-- needs to render rationale state after a reload, without relying solely on
-- React state after a mutation. Returns zero rows (not an error) when no
-- rationale has been registered yet — "not yet registered" is a valid,
-- expected state, not a failure.
CREATE OR REPLACE FUNCTION public.get_methodological_rationale_state(_instrument_version_id uuid)
RETURNS TABLE (
  governance_document_id uuid,
  version text,
  status text,
  reference text,
  effective_at timestamptz,
  release_hash text
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;

  RETURN QUERY
    SELECT gd.id, gd.version, gd.status, gd.reference, gd.effective_at, iv.release_hash
      FROM public.instrument_versions iv
      LEFT JOIN public.governance_documents gd
        ON gd.id = iv.methodological_rationale_document_id
       AND gd.document_type = 'methodological_rationale'
     WHERE iv.id = _instrument_version_id;
END;
$$;

REVOKE ALL ON FUNCTION public.get_methodological_rationale_state(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_methodological_rationale_state(uuid) TO authenticated, service_role;

-- ── RPC: list_license_decisions — read-only, platform-admin ────────────────
-- license_decisions already has an authenticated-readable RLS policy
-- (license_decisions_read, added in 20260928100000) and is not exposed to
-- the frontend via a typed table client anywhere in this codebase — every
-- other table in this governance surface (scientific_approvals,
-- governance_documents, scientific_review_*) is read through a
-- SECURITY DEFINER RPC, never a direct .from() select. This mirrors that
-- convention instead of introducing the first direct-table read path, and
-- additionally gates it to platform-admin (matching the write-side gate on
-- record_license_decision) so a tenant user with generic `authenticated`
-- access cannot enumerate license history through this specific RPC either.
CREATE OR REPLACE FUNCTION public.list_license_decisions(_instrument_version_id uuid)
RETURNS TABLE (
  id uuid,
  status public.license_decision_status,
  evidence_reference text,
  notes text,
  decision_at timestamptz,
  superseded_at timestamptz
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;

  RETURN QUERY
    SELECT ld.id, ld.status, ld.evidence_reference, ld.notes, ld.decision_at, ld.superseded_at
      FROM public.license_decisions ld
     WHERE ld.instrument_version_id = _instrument_version_id
     ORDER BY ld.decision_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.list_license_decisions(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_license_decisions(uuid) TO authenticated, service_role;

-- ── RPC: register_methodological_rationale ──────────────────────────────────
-- Platform-admin only. Fail-closed on every input. Atomic: creates a
-- published governance_documents row, links it as the instrument's
-- methodological_rationale_document_id, and records an audit event. Never
-- overwrites an existing rationale silently — a prior linked rationale must
-- be superseded by an explicit new confirmed call, and the prior document is
-- retired (not deleted) so history is preserved, matching the
-- license_decisions supersession pattern.
CREATE OR REPLACE FUNCTION public.register_methodological_rationale(
  _instrument_version_id uuid,
  _organization_id uuid,
  _version text,
  _reference text,
  _expected_release_hash text,
  _confirm boolean
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  ver record;
  new_doc_id uuid;
  prior_doc_id uuid;
  existing_doc_id uuid;
  existing_reference text;
  c_canonical_version_id CONSTANT uuid := 'b2000000-0000-4000-8000-000000000002';
  c_canonical_release_hash CONSTANT text :=
    '6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97';
BEGIN
  -- Auth: authenticated + platform_admin only. No tenant role can substitute.
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;

  -- Explicit confirmation required; no default, no implicit true.
  IF _confirm IS NOT TRUE THEN RAISE EXCEPTION 'confirmation_required'; END IF;

  -- Canonical instrument identity required. This RPC is not a generic,
  -- multi-instrument framework in this wave (mirrors the scientific-review
  -- links convergence decision) — it registers the rationale for the one
  -- canonical BR40/23 identity named in the mission.
  IF _instrument_version_id IS DISTINCT FROM c_canonical_version_id THEN
    RAISE EXCEPTION 'non_canonical_instrument_version';
  END IF;

  IF _version IS NULL OR btrim(_version) = '' THEN
    RAISE EXCEPTION 'version_required';
  END IF;

  IF _reference IS NULL OR btrim(_reference) = '' THEN
    RAISE EXCEPTION 'reference_required';
  END IF;

  SELECT id, release_hash, methodological_rationale_document_id
    INTO ver
    FROM public.instrument_versions
   WHERE id = _instrument_version_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'instrument_version_not_found';
  END IF;

  -- Fail closed on a NULL/blank authoritative release hash: no heuristics.
  IF ver.release_hash IS NULL OR btrim(ver.release_hash) = '' THEN
    RAISE EXCEPTION 'release_hash_missing';
  END IF;

  -- expected_release_hash is a caller-supplied confirmation, not a
  -- convenience default: it must equal BOTH the instrument's current
  -- release_hash AND the canonical hash. Any mismatch is rejected — this
  -- prevents registering a rationale against a stale or substituted item
  -- set, and prevents a caller from "confirming" a hash the instrument
  -- doesn't actually currently have.
  IF _expected_release_hash IS NULL OR btrim(_expected_release_hash) = '' THEN
    RAISE EXCEPTION 'expected_release_hash_required';
  END IF;
  IF _expected_release_hash IS DISTINCT FROM ver.release_hash THEN
    RAISE EXCEPTION 'release_hash_mismatch';
  END IF;
  IF _expected_release_hash IS DISTINCT FROM c_canonical_release_hash THEN
    RAISE EXCEPTION 'release_hash_mismatch';
  END IF;

  prior_doc_id := ver.methodological_rationale_document_id;

  -- Idempotent re-execution guard: if a methodological_rationale document
  -- for this EXACT version already exists (the partial unique index below
  -- would reject a duplicate INSERT anyway), do not create a second row and
  -- do not silently no-op either — return the existing document
  -- deterministically only when it is already the one currently linked to
  -- this instrument version with an identical reference. A caller trying to
  -- register the same version with a DIFFERENT reference is an ambiguous,
  -- conflicting re-registration and must fail closed, not guess which one
  -- is authoritative.
  SELECT id INTO existing_doc_id
    FROM public.governance_documents
   WHERE document_type = 'methodological_rationale'
     AND organization_id IS NULL
     AND version = btrim(_version);

  IF existing_doc_id IS NOT NULL THEN
    IF existing_doc_id IS DISTINCT FROM prior_doc_id THEN
      -- The version already exists but is not the one currently linked
      -- (e.g. it was superseded/retired previously, or it was never linked).
      -- Re-registering the same version string is rejected: versions are
      -- immutable once created, exactly like license_decisions history.
      RAISE EXCEPTION 'methodological_rationale_version_conflict';
    END IF;
    -- existing_doc_id = prior_doc_id: this exact version is already the
    -- current rationale for this instrument version. Treat as idempotent
    -- only if the reference also matches exactly; otherwise fail closed
    -- rather than silently overwrite the reference on an existing document.
    SELECT reference INTO existing_reference
      FROM public.governance_documents WHERE id = existing_doc_id;
    IF existing_reference IS DISTINCT FROM btrim(_reference) THEN
      RAISE EXCEPTION 'methodological_rationale_version_conflict';
    END IF;
    RETURN existing_doc_id;
  END IF;

  -- Create the new published rationale document. organization_id is NULL:
  -- this document type is platform-wide by construction (see schema note
  -- above), never attributed to a single tenant.
  INSERT INTO public.governance_documents (
    organization_id, document_type, version, status, reference, effective_at, created_by
  ) VALUES (
    NULL, 'methodological_rationale', btrim(_version), 'published', btrim(_reference), now(), auth.uid()
  ) RETURNING id INTO new_doc_id;

  -- Link only methodological_rationale_document_id. No other column on
  -- instrument_versions is touched: status, usage_scope, approved_at,
  -- manifest, scoring, release_hash, and license all remain exactly as they
  -- were before this call.
  UPDATE public.instrument_versions
     SET methodological_rationale_document_id = new_doc_id
   WHERE id = _instrument_version_id;

  -- Retire (never delete) any prior rationale document once superseded by
  -- the new link, so history is preserved and no silent overwrite occurs at
  -- the storage level either.
  IF prior_doc_id IS NOT NULL AND prior_doc_id IS DISTINCT FROM new_doc_id THEN
    UPDATE public.governance_documents
       SET status = 'retired'
     WHERE id = prior_doc_id AND status <> 'retired';
  END IF;

  PERFORM public.append_audit_event('methodological_rationale.registered', 'governance_documents',
    new_doc_id::text,
    jsonb_build_object(
      'instrument_version_id', _instrument_version_id,
      'governance_document_id', new_doc_id,
      'version', btrim(_version),
      'reference', btrim(_reference),
      'release_hash', ver.release_hash,
      'superseded_document_id', prior_doc_id
    ));

  RETURN new_doc_id;
END;
$$;

REVOKE ALL ON FUNCTION public.register_methodological_rationale(uuid,uuid,text,text,text,boolean)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_methodological_rationale(uuid,uuid,text,text,text,boolean)
  TO authenticated, service_role;

-- ── HARDEN: record_license_decision requires real evidence for a decision ──
-- Same signature, same authorization model, same audit event name, same
-- supersession behavior. Only addition: PERMITTED/RESTRICTED/NOT_PERMITTED
-- now require a non-empty, non-placeholder evidence_reference.
-- PENDING may still be recorded without one (an explicit "still pending"
-- signal remains legitimate and must not be blocked).
CREATE OR REPLACE FUNCTION public.record_license_decision(
  _instrument_version_id uuid,
  _status public.license_decision_status,
  _evidence_reference text,
  _notes text
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  new_id uuid;
  v_evidence text;
  -- Placeholder values that must never be accepted as real evidence.
  c_placeholder_values CONSTANT text[] := ARRAY[
    'tbd', 'todo', 'n/a', 'na', 'none', 'pending', 'placeholder', 'xxx', '-', '.'
  ];
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.instrument_versions WHERE id = _instrument_version_id) THEN
    RAISE EXCEPTION 'instrument_version_not_found';
  END IF;

  v_evidence := btrim(coalesce(_evidence_reference, ''));

  IF _status IN ('PERMITTED', 'RESTRICTED', 'NOT_PERMITTED') THEN
    IF v_evidence = '' THEN
      RAISE EXCEPTION 'evidence_reference_required';
    END IF;
    IF lower(v_evidence) = ANY (c_placeholder_values) THEN
      RAISE EXCEPTION 'evidence_reference_placeholder_not_permitted';
    END IF;
  END IF;
  -- PENDING: evidence_reference remains optional, unchanged from before.

  UPDATE public.license_decisions
     SET superseded_at = now()
   WHERE instrument_version_id = _instrument_version_id
     AND superseded_at IS NULL;

  INSERT INTO public.license_decisions (
    instrument_version_id, status, evidence_reference, notes, decision_by
  ) VALUES (
    _instrument_version_id, _status, _evidence_reference, _notes, auth.uid()
  ) RETURNING id INTO new_id;

  PERFORM public.append_audit_event('license_decision.recorded', 'license_decisions', new_id::text,
    jsonb_build_object('instrument_version_id', _instrument_version_id, 'status', _status));

  RETURN new_id;
END;
$$;

-- Grants unchanged (same signature as before this migration) — re-asserted
-- for clarity, not a widening.
REVOKE ALL ON FUNCTION public.record_license_decision(uuid, public.license_decision_status, text, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_license_decision(uuid, public.license_decision_status, text, text)
  TO authenticated, service_role;

-- ── POSTCONDITION CHECKS ─────────────────────────────────────────────────────
DO $$
BEGIN
  IF has_function_privilege('anon', 'public.register_methodological_rationale(uuid,uuid,text,text,text,boolean)', 'EXECUTE') THEN
    RAISE EXCEPTION 'scientific_governance_zero_console_postcondition_failed: anon can execute register_methodological_rationale';
  END IF;
  IF has_function_privilege('public', 'public.register_methodological_rationale(uuid,uuid,text,text,text,boolean)', 'EXECUTE') THEN
    RAISE EXCEPTION 'scientific_governance_zero_console_postcondition_failed: PUBLIC gained EXECUTE on register_methodological_rationale';
  END IF;
  IF has_table_privilege('anon', 'public.governance_documents', 'INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'scientific_governance_zero_console_postcondition_failed: anon has DML on governance_documents';
  END IF;
  IF has_table_privilege('authenticated', 'public.governance_documents', 'INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'scientific_governance_zero_console_postcondition_failed: authenticated has direct write DML on governance_documents';
  END IF;
  IF has_function_privilege('anon', 'public.get_methodological_rationale_state(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'scientific_governance_zero_console_postcondition_failed: anon can execute get_methodological_rationale_state';
  END IF;
  IF has_function_privilege('anon', 'public.list_license_decisions(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'scientific_governance_zero_console_postcondition_failed: anon can execute list_license_decisions';
  END IF;
  -- Mirrors 10_execute_allowlist.test.sql's regression invariant exactly:
  -- is_platform_admin must remain non-executable by authenticated (no
  -- widening happened here), and every function referenced by ANY RLS
  -- policy on governance_documents must itself be authenticated-executable
  -- (am_i_platform_admin already is, via 20260721110000).
  IF has_function_privilege('authenticated', 'public.is_platform_admin(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'scientific_governance_zero_console_postcondition_failed: authenticated gained EXECUTE on is_platform_admin';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.am_i_platform_admin()', 'EXECUTE') THEN
    RAISE EXCEPTION 'scientific_governance_zero_console_postcondition_failed: authenticated cannot execute am_i_platform_admin (RLS on governance_documents would be broken)';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_policies pol
     WHERE pol.schemaname = 'public' AND pol.tablename = 'governance_documents'
       AND (coalesce(pol.qual, '') || ' ' || coalesce(pol.with_check, '')) ILIKE '%is_platform_admin(%'
  ) THEN
    RAISE EXCEPTION 'scientific_governance_zero_console_postcondition_failed: a governance_documents RLS policy calls is_platform_admin directly (must use am_i_platform_admin)';
  END IF;
  -- The org-scope CHECK must reject every disallowed combination: a
  -- platform-wide row with organization_id set, and a tenant-scoped row
  -- with organization_id NULL. Verified structurally (constraint presence
  -- and definition), not by attempting a live INSERT inside this DO block.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
   WHERE nsp.nspname = 'public' AND rel.relname = 'governance_documents'
     AND con.conname = 'governance_documents_org_scope_check'
  ) THEN
    RAISE EXCEPTION 'scientific_governance_zero_console_postcondition_failed: governance_documents_org_scope_check missing';
  END IF;
  -- Canonical BR40/23 must remain untouched by this migration on every
  -- column other than methodological_rationale_document_id (which stays
  -- NULL here — this migration adds the *capability*, it does not call it).
  IF EXISTS (
    SELECT 1 FROM public.instrument_versions
     WHERE id = 'b2000000-0000-4000-8000-000000000002'
       AND (status <> 'in_review' OR usage_scope <> 'synthetic_only'
            OR methodological_rationale_document_id IS NOT NULL)
  ) THEN
    RAISE EXCEPTION 'scientific_governance_zero_console_postcondition_failed: canonical BR40/23 unexpectedly mutated';
  END IF;
  IF (SELECT eligible FROM public.is_instrument_promotion_eligible('b2000000-0000-4000-8000-000000000002')) THEN
    RAISE EXCEPTION 'scientific_governance_zero_console_postcondition_failed: canonical BR40/23 unexpectedly eligible';
  END IF;
END $$;

COMMIT;
