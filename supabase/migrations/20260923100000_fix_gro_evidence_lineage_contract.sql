-- FIX_GRO_EVIDENCE_LINEAGE_CONTRACT — align gro_evidence_lineage with /audit
-- ============================================================================
-- Root cause: src/routes/_authenticated.audit.tsx selects `id` and
-- `dimension_label` from public.gro_evidence_lineage, but the view (defined
-- in migration 43, 20260903120000_operational_gro_evidence_chain.sql) never
-- had an `id` column (its row identity is `signal_id`, one row per signal
-- joined outward through review/action/evidence/effectiveness/reassessment)
-- and never projected `dimension_label`, even though the underlying
-- psychosocial_signals table has always had that column.
--
-- Forward-only, additive: preserves every existing column in the same
-- order, appends dimension_label at the end. Does not touch risk_engine,
-- COPSOQ scoring, the GRO review/action state machine, pilot activation,
-- retention, or any other table's RLS.
-- ============================================================================

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.gro_evidence_lineage') IS NULL THEN
    RAISE EXCEPTION 'gro_evidence_lineage_fix_precondition_failed: view missing';
  END IF;
  IF to_regclass('public.psychosocial_signals') IS NULL THEN
    RAISE EXCEPTION 'gro_evidence_lineage_fix_precondition_failed: psychosocial_signals missing';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'psychosocial_signals'
      AND column_name = 'dimension_label'
  ) THEN
    RAISE EXCEPTION 'gro_evidence_lineage_fix_precondition_failed: psychosocial_signals.dimension_label missing';
  END IF;
END $$;

CREATE OR REPLACE VIEW public.gro_evidence_lineage
WITH (security_invoker=true) AS
SELECT
  s.organization_id, s.cycle_id, s.id AS signal_id, s.aggregate_hash,
  rv.id AS review_id, rv.version AS review_version, rv.status AS review_status,
  rv.risk_classification, rv.approved_at,
  a.id AS action_id, a.status AS action_status, a.control_hierarchy,
  e.id AS evidence_id, e.content_hash AS evidence_hash,
  er.id AS effectiveness_review_id, er.result AS effectiveness_result,
  ra.id AS reassessment_id, ra.reassessment_signal_id,
  s.dimension_label AS dimension_label
FROM public.psychosocial_signals s
LEFT JOIN public.gro_review_versions rv ON rv.signal_id = s.id
LEFT JOIN public.gro_actions a ON a.approved_review_id = rv.id
LEFT JOIN public.gro_action_evidence e ON e.action_id = a.id
LEFT JOIN public.gro_effectiveness_reviews er ON er.action_id = a.id
LEFT JOIN public.gro_reassessments ra ON ra.action_id = a.id;

REVOKE ALL ON public.gro_evidence_lineage FROM PUBLIC, anon;
GRANT SELECT ON public.gro_evidence_lineage TO authenticated;

-- ── POSTCONDITION CHECKS ─────────────────────────────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'gro_evidence_lineage'
      AND column_name = 'dimension_label'
  ) THEN
    RAISE EXCEPTION 'gro_evidence_lineage_fix_postcondition_failed: dimension_label still missing';
  END IF;
  IF NOT has_table_privilege('authenticated', 'public.gro_evidence_lineage', 'SELECT') THEN
    RAISE EXCEPTION 'gro_evidence_lineage_fix_postcondition_failed: authenticated lost SELECT';
  END IF;
  IF has_table_privilege('anon', 'public.gro_evidence_lineage', 'SELECT') THEN
    RAISE EXCEPTION 'gro_evidence_lineage_fix_postcondition_failed: anon gained SELECT';
  END IF;
  -- Regression guard: every pre-existing column must still be present, in
  -- the same relative order, unchanged. Anything missing here means an
  -- earlier column was accidentally dropped or renamed by this fix.
  IF NOT (
    SELECT array_agg(column_name::text ORDER BY ordinal_position) @> ARRAY[
      'organization_id','cycle_id','signal_id','aggregate_hash','review_id',
      'review_version','review_status','risk_classification','approved_at',
      'action_id','action_status','control_hierarchy','evidence_id',
      'evidence_hash','effectiveness_review_id','effectiveness_result',
      'reassessment_id','reassessment_signal_id'
    ]
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'gro_evidence_lineage'
  ) THEN
    RAISE EXCEPTION 'gro_evidence_lineage_fix_postcondition_failed: a pre-existing column was lost';
  END IF;
END $$;

COMMIT;
