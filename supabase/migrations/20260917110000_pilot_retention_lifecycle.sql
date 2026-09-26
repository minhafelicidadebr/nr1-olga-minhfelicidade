-- PILOT_RETENTION_LIFECYCLE — auditable retention/deletion for real-worker responses
-- ============================================================================
-- Purpose: the smallest auditable retention lifecycle required for a
-- controlled pilot. Manual/operator-triggered execution only; no automatic
-- destructive scheduler in this wave. Never deletes audit_events,
-- psychosocial_signals, or any GRO evidence chain row. Deletion nulls out
-- responses.answers in place (preserves the row + its counts for aggregate
-- and audit integrity) and marks deletion_status='deleted'.
--
-- Backfills pilot_activations.retention_policy_id as NOT NULL now that the
-- referenced table exists (bridge migration 44 depends on 43's schema, same
-- convention as orc2_bridge_02/03 depending on earlier tables).
-- ============================================================================

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.pilot_activations') IS NULL THEN
    RAISE EXCEPTION 'retention_lifecycle_precondition_failed: public.pilot_activations missing';
  END IF;
  IF to_regclass('public.responses') IS NULL THEN
    RAISE EXCEPTION 'retention_lifecycle_precondition_failed: public.responses missing';
  END IF;
END $$;

-- ── SCHEMA ────────────────────────────────────────────────────────────────────
CREATE TABLE public.retention_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  policy_version text NOT NULL CHECK (btrim(policy_version) <> ''),
  retention_period interval NOT NULL CHECK (retention_period > interval '0'),
  legal_basis text NOT NULL CHECK (btrim(legal_basis) <> ''),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, policy_version)
);
ALTER TABLE public.retention_policies ENABLE ROW LEVEL SECURITY;
CREATE POLICY retention_policies_read ON public.retention_policies
  FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), organization_id, ARRAY['owner','admin','dpo']::app_role[]));
REVOKE ALL ON TABLE public.retention_policies FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.retention_policies TO authenticated;

ALTER TABLE public.pilot_activations
  ADD CONSTRAINT pilot_activations_retention_policy_fk
    FOREIGN KEY (retention_policy_id) REFERENCES public.retention_policies(id) ON DELETE RESTRICT;

ALTER TABLE public.responses
  ADD COLUMN retention_until timestamptz,
  ADD COLUMN legal_hold boolean NOT NULL DEFAULT false,
  ADD COLUMN deletion_status text NOT NULL DEFAULT 'active'
    CHECK (deletion_status IN ('active', 'pending_deletion', 'deleted')),
  ADD COLUMN deleted_at timestamptz;

-- ── RPCs ──────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.create_retention_policy(
  _organization_id uuid, _policy_version text, _retention_period interval, _legal_basis text
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE new_id uuid;
BEGIN
  IF NOT public.has_any_role(auth.uid(), _organization_id, ARRAY['owner','admin','dpo']::app_role[]) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  INSERT INTO public.retention_policies (organization_id, policy_version, retention_period, legal_basis, created_by)
  VALUES (_organization_id, _policy_version, _retention_period, _legal_basis, auth.uid())
  RETURNING id INTO new_id;
  PERFORM public.append_audit_event('retention_policy.created', 'retention_policies', new_id::text,
    jsonb_build_object('organization_id', _organization_id, 'policy_version', _policy_version));
  RETURN new_id;
END;
$$;

-- Read-only dry run: what would be affected, with zero mutation.
CREATE OR REPLACE FUNCTION public.preview_retention_purge(_organization_id uuid)
RETURNS TABLE (response_id uuid, cycle_id uuid, retention_until timestamptz, legal_hold boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.has_any_role(auth.uid(), _organization_id, ARRAY['owner','admin','dpo']::app_role[]) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  -- Must mirror execute_retention_purge's WHERE exactly (including
  -- legal_hold = false) so preview never under- or over-represents what a
  -- real purge would actually affect.
  RETURN QUERY
    SELECT r.id, r.cycle_id, r.retention_until, r.legal_hold
    FROM public.responses r
    JOIN public.cycles c ON c.id = r.cycle_id
    WHERE c.organization_id = _organization_id
      AND r.deletion_status = 'active'
      AND r.legal_hold = false
      AND r.retention_until IS NOT NULL
      AND r.retention_until < now();
END;
$$;

CREATE OR REPLACE FUNCTION public.set_legal_hold(_response_ids uuid[], _hold boolean)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_org uuid; updated_count integer;
BEGIN
  IF _response_ids IS NULL OR array_length(_response_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'invalid_request';
  END IF;
  SELECT DISTINCT c.organization_id INTO v_org
    FROM public.responses r JOIN public.cycles c ON c.id = r.cycle_id
    WHERE r.id = ANY(_response_ids);
  IF v_org IS NULL THEN RAISE EXCEPTION 'response_not_found'; END IF;
  IF (SELECT count(DISTINCT c.organization_id) FROM public.responses r
        JOIN public.cycles c ON c.id = r.cycle_id WHERE r.id = ANY(_response_ids)) > 1 THEN
    RAISE EXCEPTION 'tenant_mismatch';
  END IF;
  IF NOT public.has_any_role(auth.uid(), v_org, ARRAY['owner','admin','dpo']::app_role[]) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  UPDATE public.responses SET legal_hold = _hold WHERE id = ANY(_response_ids);
  GET DIAGNOSTICS updated_count = ROW_COUNT;

  PERFORM public.append_audit_event('retention.legal_hold_set', 'responses', v_org::text,
    jsonb_build_object('response_count', updated_count, 'hold', _hold));
  RETURN updated_count;
END;
$$;

-- Privileged, explicit-confirm, audit-preserving purge. Only nulls
-- responses.answers; never touches audit_events, psychosocial_signals, or
-- any GRO evidence chain row. Rows under legal_hold are always skipped.
CREATE OR REPLACE FUNCTION public.execute_retention_purge(_organization_id uuid, _confirm boolean)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE purged_count integer;
BEGIN
  IF NOT public.has_any_role(auth.uid(), _organization_id, ARRAY['owner','admin','dpo']::app_role[]) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF _confirm IS NOT TRUE THEN RAISE EXCEPTION 'confirmation_required'; END IF;

  WITH purgeable AS (
    SELECT r.id
    FROM public.responses r
    JOIN public.cycles c ON c.id = r.cycle_id
    WHERE c.organization_id = _organization_id
      AND r.deletion_status = 'active'
      AND r.legal_hold = false
      AND r.retention_until IS NOT NULL
      AND r.retention_until < now()
    FOR UPDATE OF r
  )
  UPDATE public.responses r
     SET answers = '{}'::jsonb,
         deletion_status = 'deleted',
         deleted_at = now()
   WHERE r.id IN (SELECT id FROM purgeable);
  GET DIAGNOSTICS purged_count = ROW_COUNT;

  PERFORM public.append_audit_event('retention.purge_executed', 'responses', _organization_id::text,
    jsonb_build_object('purged_count', purged_count));
  RETURN purged_count;
END;
$$;

REVOKE ALL ON FUNCTION public.create_retention_policy(uuid,text,interval,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.preview_retention_purge(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_legal_hold(uuid[],boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.execute_retention_purge(uuid,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION
  public.create_retention_policy(uuid,text,interval,text),
  public.preview_retention_purge(uuid),
  public.set_legal_hold(uuid[],boolean),
  public.execute_retention_purge(uuid,boolean)
TO authenticated;
-- Same rationale as in the pilot activation contract migration: closing
-- PUBLIC removes service_role's only path to EXECUTE. Preserve it explicitly.
GRANT EXECUTE ON FUNCTION
  public.create_retention_policy(uuid,text,interval,text),
  public.preview_retention_purge(uuid),
  public.set_legal_hold(uuid[],boolean),
  public.execute_retention_purge(uuid,boolean)
TO service_role;

-- responses has no direct client SELECT/DML (anti-correlation, RLS deny-all,
-- migration 42 REVOKE). The new columns inherit that boundary automatically;
-- no additional grant needed for retention_until/legal_hold/deletion_status.

-- ── POSTCONDITION CHECKS ─────────────────────────────────────────────────────
DO $$
BEGIN
  IF to_regclass('public.retention_policies') IS NULL THEN
    RAISE EXCEPTION 'retention_lifecycle_postcondition_failed: retention_policies missing';
  END IF;
  IF has_table_privilege('anon', 'public.retention_policies', 'SELECT') THEN
    RAISE EXCEPTION 'retention_lifecycle_postcondition_failed: anon can read retention_policies';
  END IF;
  IF has_table_privilege('anon', 'public.responses', 'SELECT,INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'retention_lifecycle_postcondition_failed: anon retained DML on responses after column addition';
  END IF;
  IF has_table_privilege('authenticated', 'public.responses', 'SELECT,INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'retention_lifecycle_postcondition_failed: authenticated retained DML on responses after column addition';
  END IF;
END $$;

COMMIT;
