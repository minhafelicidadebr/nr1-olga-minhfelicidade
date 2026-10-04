-- ============================================================================
-- P2.1 — gro_action_overview: single operational read contract for actions
-- ----------------------------------------------------------------------------
-- Every operational surface (actions list, dashboard, notifications, cockpit,
-- documents) reads GRO actions through this view instead of the legacy
-- `action_items` table, which no flow writes.
--
-- Cycle and dimension are RESOLVED, never stored on the action:
--   gro_actions.approved_review_id → gro_review_versions (approved, same org)
--   gro_review_versions.signal_id  → psychosocial_signals (same org, same cycle)
-- The join requires organization AND cycle consistency across the chain, so a
-- document filtered by cycle can never include an action whose evidence chain
-- belongs to another cycle or organization.
--
-- security_invoker = true: the caller's RLS applies to every underlying table
-- (gro_actions / approved reviews / effectiveness → executive_read; signals →
-- signal_read; see operational_role_allowed). No new permission is granted
-- beyond what those tables already allow; anon has no access.
--
-- Latest effectiveness review is exposed separately from `status`, preserving
-- the distinction between implemented (awaiting review), effectiveness
-- reviewed (result recorded) and closed (effective result, PDCA concluded).
-- ============================================================================

CREATE OR REPLACE VIEW public.gro_action_overview
WITH (security_invoker = true) AS
SELECT
  a.id,
  a.organization_id,
  s.cycle_id,
  rv.signal_id,
  a.approved_review_id,
  s.dimension_position,
  s.dimension_key,
  s.dimension_label,
  rv.risk_classification,
  a.title,
  a.description,
  a.control_hierarchy,
  a.owner_name,
  a.due_date,
  a.review_date,
  a.resources,
  a.effectiveness_criterion,
  a.status,
  a.version,
  a.created_at,
  a.updated_at,
  eff.result AS latest_effectiveness_result,
  eff.reviewed_at AS latest_effectiveness_at,
  eff.next_review_date
FROM public.gro_actions a
JOIN public.gro_review_versions rv
  ON rv.id = a.approved_review_id
 AND rv.organization_id = a.organization_id
JOIN public.psychosocial_signals s
  ON s.id = rv.signal_id
 AND s.organization_id = a.organization_id
 AND s.cycle_id = rv.cycle_id
LEFT JOIN LATERAL (
  SELECT e.result, e.reviewed_at, e.next_review_date
  FROM public.gro_effectiveness_reviews e
  WHERE e.action_id = a.id
    AND e.organization_id = a.organization_id
  ORDER BY e.version DESC, e.reviewed_at DESC
  LIMIT 1
) eff ON true;

REVOKE ALL ON public.gro_action_overview FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.gro_action_overview TO authenticated;

COMMENT ON VIEW public.gro_action_overview IS
  'P2.1 operational read contract for GRO actions (security_invoker). Cycle and dimension resolved via approved review -> signal with org/cycle consistency. Source for actions list, dashboard, notifications, cockpit and documents.';

-- ----------------------------------------------------------------------------
-- Legacy action_items: preserved, documented, not converted.
-- Rows are kept as-is (no DELETE, no DROP, no permission change). They are NOT
-- converted into gro_actions because a governed action requires an approved
-- human review of a frozen signal; fabricating that link/approval would be
-- false evidence. See docs/P2_1_GRO_ACTIONS_CONSOLIDATION.md.
-- ----------------------------------------------------------------------------
COMMENT ON TABLE public.action_items IS
  'LEGACY (pre-GRO). Preserved read-only by convention; no flow writes it and no operational surface reads it since P2.1. Not converted to gro_actions (would require fabricated human review approvals). See docs/P2_1_GRO_ACTIONS_CONSOLIDATION.md.';
