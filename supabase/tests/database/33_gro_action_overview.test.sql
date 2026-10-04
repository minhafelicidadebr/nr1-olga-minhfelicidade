BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(44);
-- ============================================================================
-- P2.1 — gro_action_overview: operational read contract for GRO actions
-- ----------------------------------------------------------------------------
-- Proves: security_invoker + grants; cycle/dimension resolved through
-- action → approved review → signal; org/cycle-inconsistent chains excluded;
-- org isolation and role visibility (owner/manager/viewer yes, respondent no);
-- cycle filtering; latest effectiveness exposed separately from status; legacy
-- action_items preserved and never surfaced as a governed action.
--
-- Fixture rows are inserted directly as the test superuser (ROLLBACK at the
-- end). This file tests the READ contract; the governed write path (RPCs) is
-- covered by 19/24 and by scripts/smoke-gro-actions-journey.mjs.
-- ============================================================================

-- ---------- structure, security, grants ----------
SELECT has_view('public', 'gro_action_overview', 'gro_action_overview exists');
SELECT ok(
  (SELECT 'security_invoker=true' = ANY (c.reloptions) FROM pg_class c
    WHERE c.oid = 'public.gro_action_overview'::regclass),
  'view is security_invoker (caller RLS applies)'
);
SELECT ok(NOT has_table_privilege('anon', 'public.gro_action_overview', 'SELECT'),
  'anon cannot read the view');
SELECT ok(has_table_privilege('authenticated', 'public.gro_action_overview', 'SELECT'),
  'authenticated can read the view (RLS-scoped)');
SELECT ok(NOT has_table_privilege('authenticated', 'public.gro_action_overview', 'INSERT,UPDATE,DELETE'),
  'authenticated has no DML on the view');
SELECT columns_are('public', 'gro_action_overview', ARRAY[
  'id','organization_id','cycle_id','signal_id','approved_review_id','dimension_position',
  'dimension_key','dimension_label','risk_classification','title','description',
  'control_hierarchy','owner_name','due_date','review_date','resources',
  'effectiveness_criterion','status','version','created_at','updated_at',
  'latest_effectiveness_result','latest_effectiveness_at','next_review_date'
], 'view exposes the documented read contract');
SELECT ok(obj_description('public.action_items'::regclass, 'pg_class') LIKE 'LEGACY (pre-GRO)%',
  'action_items is documented as legacy');
-- Capability probe used by the UI to tell "no evidence" from "not visible".
SELECT ok(has_function_privilege('authenticated', 'public.can_write_gro_actions()', 'EXECUTE'),
  'authenticated may call can_write_gro_actions()');
SELECT ok(NOT has_function_privilege('anon', 'public.can_write_gro_actions()', 'EXECUTE'),
  'anon may not call can_write_gro_actions()');
SELECT ok(NOT has_table_privilege('authenticated', 'public.user_roles', 'SELECT'),
  'client cannot read user_roles directly (capability goes through the probe)');
-- Pre-P2.1 the dashboard, bell and documents read action_items; in the
-- migrations stack authenticated holds no SELECT on it, so those reads failed
-- (permission denied) and surfaced as "no actions". P2.1 leaves this ACL as is.
SELECT ok(NOT has_table_privilege('authenticated', 'public.action_items', 'SELECT'),
  'authenticated has no SELECT on legacy action_items (ACL unchanged by P2.1)');

-- ---------- fixture ----------
INSERT INTO auth.users(id, email) VALUES
 ('00000000-0000-4000-8000-0000000a7a11', 'p21-owner-a@test.invalid'),
 ('00000000-0000-4000-8000-0000000a7a12', 'p21-manager-a@test.invalid'),
 ('00000000-0000-4000-8000-0000000a7a13', 'p21-viewer-a@test.invalid'),
 ('00000000-0000-4000-8000-0000000a7a14', 'p21-respondent-a@test.invalid'),
 ('00000000-0000-4000-8000-0000000a7b11', 'p21-owner-b@test.invalid');
INSERT INTO public.organizations(id, name) VALUES
 ('00000000-0000-4000-8000-0000000a7a01', 'P21 Synthetic A'),
 ('00000000-0000-4000-8000-0000000a7b01', 'P21 Synthetic B');
INSERT INTO public.profiles(id, organization_id) VALUES
 ('00000000-0000-4000-8000-0000000a7a11', '00000000-0000-4000-8000-0000000a7a01'),
 ('00000000-0000-4000-8000-0000000a7a12', '00000000-0000-4000-8000-0000000a7a01'),
 ('00000000-0000-4000-8000-0000000a7a13', '00000000-0000-4000-8000-0000000a7a01'),
 ('00000000-0000-4000-8000-0000000a7a14', '00000000-0000-4000-8000-0000000a7a01'),
 ('00000000-0000-4000-8000-0000000a7b11', '00000000-0000-4000-8000-0000000a7b01')
ON CONFLICT (id) DO UPDATE SET organization_id = excluded.organization_id;
INSERT INTO public.user_roles(user_id, organization_id, role) VALUES
 ('00000000-0000-4000-8000-0000000a7a11', '00000000-0000-4000-8000-0000000a7a01', 'owner'),
 ('00000000-0000-4000-8000-0000000a7a12', '00000000-0000-4000-8000-0000000a7a01', 'manager'),
 ('00000000-0000-4000-8000-0000000a7a13', '00000000-0000-4000-8000-0000000a7a01', 'viewer'),
 ('00000000-0000-4000-8000-0000000a7a14', '00000000-0000-4000-8000-0000000a7a01', 'respondent'),
 ('00000000-0000-4000-8000-0000000a7b11', '00000000-0000-4000-8000-0000000a7b01', 'owner');

INSERT INTO public.cycles(id, organization_id, name, instrument, status, instrument_version_id, data_classification) VALUES
 ('00000000-0000-4000-8000-0000000a7a31', '00000000-0000-4000-8000-0000000a7a01', 'P21 A ciclo 1', 'copsoq_short', 'closed', 'b2000000-0000-4000-8000-000000000002', 'synthetic'),
 ('00000000-0000-4000-8000-0000000a7a32', '00000000-0000-4000-8000-0000000a7a01', 'P21 A ciclo 2', 'copsoq_short', 'closed', 'b2000000-0000-4000-8000-000000000002', 'synthetic'),
 ('00000000-0000-4000-8000-0000000a7b31', '00000000-0000-4000-8000-0000000a7b01', 'P21 B ciclo 1', 'copsoq_short', 'closed', 'b2000000-0000-4000-8000-000000000002', 'synthetic');

INSERT INTO public.psychosocial_signals(id, organization_id, cycle_id, instrument_version_id, dimension_position,
  dimension_key, dimension_label, signal_kind, mean_score, n_responses, source_lock, aggregate_hash, cohort_closed_at, created_by) VALUES
 ('00000000-0000-4000-8000-0000000a7a41', '00000000-0000-4000-8000-0000000a7a01', '00000000-0000-4000-8000-0000000a7a31', 'b2000000-0000-4000-8000-000000000002', 1, 'demandas_quantitativas', 'Demandas quantitativas', 'dimension_sum_mean', 50, 5, 'p21', 'p21-a1', now(), '00000000-0000-4000-8000-0000000a7a11'),
 ('00000000-0000-4000-8000-0000000a7a42', '00000000-0000-4000-8000-0000000a7a01', '00000000-0000-4000-8000-0000000a7a32', 'b2000000-0000-4000-8000-000000000002', 2, 'ritmo_trabalho', 'Ritmo de trabalho', 'dimension_sum_mean', 50, 5, 'p21', 'p21-a2', now(), '00000000-0000-4000-8000-0000000a7a11'),
 ('00000000-0000-4000-8000-0000000a7b41', '00000000-0000-4000-8000-0000000a7b01', '00000000-0000-4000-8000-0000000a7b31', 'b2000000-0000-4000-8000-000000000002', 1, 'demandas_quantitativas', 'Demandas quantitativas', 'dimension_sum_mean', 50, 5, 'p21', 'p21-b1', now(), '00000000-0000-4000-8000-0000000a7b11');

INSERT INTO public.gro_review_versions(id, organization_id, signal_id, cycle_id, version, status, risk_classification, approved_at, created_by) VALUES
 -- consistent approved reviews
 ('00000000-0000-4000-8000-0000000a7a51', '00000000-0000-4000-8000-0000000a7a01', '00000000-0000-4000-8000-0000000a7a41', '00000000-0000-4000-8000-0000000a7a31', 1, 'approved', 'moderado_por_decisao_humana', now(), '00000000-0000-4000-8000-0000000a7a11'),
 ('00000000-0000-4000-8000-0000000a7a52', '00000000-0000-4000-8000-0000000a7a01', '00000000-0000-4000-8000-0000000a7a42', '00000000-0000-4000-8000-0000000a7a32', 1, 'approved', 'alto_por_decisao_humana', now(), '00000000-0000-4000-8000-0000000a7a11'),
 ('00000000-0000-4000-8000-0000000a7b51', '00000000-0000-4000-8000-0000000a7b01', '00000000-0000-4000-8000-0000000a7b41', '00000000-0000-4000-8000-0000000a7b31', 1, 'approved', 'moderado_por_decisao_humana', now(), '00000000-0000-4000-8000-0000000a7b11'),
 -- corrupted: review says cycle 2, but its signal belongs to cycle 1
 ('00000000-0000-4000-8000-0000000a7a59', '00000000-0000-4000-8000-0000000a7a01', '00000000-0000-4000-8000-0000000a7a41', '00000000-0000-4000-8000-0000000a7a32', 2, 'approved', 'inconsistente', now(), '00000000-0000-4000-8000-0000000a7a11');

INSERT INTO public.gro_actions(id, organization_id, approved_review_id, title, control_hierarchy, owner_name, due_date,
  resources, effectiveness_criterion, review_date, status, version, created_by) VALUES
 ('00000000-0000-4000-8000-0000000a7a61', '00000000-0000-4000-8000-0000000a7a01', '00000000-0000-4000-8000-0000000a7a51', 'A1 implementada', 'administrative', 'Resp A', current_date - 10, 'r', 'c', current_date + 5, 'implemented', 3, '00000000-0000-4000-8000-0000000a7a11'),
 ('00000000-0000-4000-8000-0000000a7a62', '00000000-0000-4000-8000-0000000a7a01', '00000000-0000-4000-8000-0000000a7a52', 'A2 planejada', 'engineering_organizational', 'Resp A', current_date + 3, 'r', 'c', current_date + 30, 'planned', 1, '00000000-0000-4000-8000-0000000a7a11'),
 ('00000000-0000-4000-8000-0000000a7a63', '00000000-0000-4000-8000-0000000a7a01', '00000000-0000-4000-8000-0000000a7a51', 'A1 encerrada', 'elimination', 'Resp A', current_date - 40, 'r', 'c', current_date - 20, 'closed', 5, '00000000-0000-4000-8000-0000000a7a11'),
 ('00000000-0000-4000-8000-0000000a7b61', '00000000-0000-4000-8000-0000000a7b01', '00000000-0000-4000-8000-0000000a7b51', 'B1 em andamento', 'administrative', 'Resp B', current_date + 10, 'r', 'c', current_date + 40, 'in_progress', 2, '00000000-0000-4000-8000-0000000a7b11'),
 -- corrupted: org A action pointing to org B's review
 ('00000000-0000-4000-8000-0000000a7a68', '00000000-0000-4000-8000-0000000a7a01', '00000000-0000-4000-8000-0000000a7b51', 'cross-org corrompida', 'administrative', 'X', current_date, 'r', 'c', current_date, 'planned', 1, '00000000-0000-4000-8000-0000000a7a11'),
 -- corrupted: review/signal cycle mismatch
 ('00000000-0000-4000-8000-0000000a7a69', '00000000-0000-4000-8000-0000000a7a01', '00000000-0000-4000-8000-0000000a7a59', 'ciclo inconsistente', 'administrative', 'X', current_date, 'r', 'c', current_date, 'planned', 1, '00000000-0000-4000-8000-0000000a7a11');

INSERT INTO public.gro_action_evidence(id, organization_id, action_id, artifact_kind, reference, description, content_hash, captured_by) VALUES
 ('00000000-0000-4000-8000-0000000a7a71', '00000000-0000-4000-8000-0000000a7a01', '00000000-0000-4000-8000-0000000a7a61', 'record', 'evidence://p21/a1', 'p21', repeat('a', 64), '00000000-0000-4000-8000-0000000a7a11');
INSERT INTO public.gro_effectiveness_reviews(organization_id, action_id, evidence_id, result, criterion_result, reviewer_id, reviewer_role, version, next_review_date) VALUES
 ('00000000-0000-4000-8000-0000000a7a01', '00000000-0000-4000-8000-0000000a7a61', '00000000-0000-4000-8000-0000000a7a71', 'ineffective', 'v1', '00000000-0000-4000-8000-0000000a7a11', 'sst', 1, NULL),
 ('00000000-0000-4000-8000-0000000a7a01', '00000000-0000-4000-8000-0000000a7a61', '00000000-0000-4000-8000-0000000a7a71', 'partial', 'v2', '00000000-0000-4000-8000-0000000a7a11', 'sst', 2, current_date + 60);

-- Legacy row: preserved in action_items, never surfaced as a governed action.
INSERT INTO public.action_items(id, organization_id, cycle_id, dimension, control_level, title, status) VALUES
 ('00000000-0000-4000-8000-0000000a7a81', '00000000-0000-4000-8000-0000000a7a01', '00000000-0000-4000-8000-0000000a7a31', 'Legado', 'administrative', 'Item legado pré-GRO', 'todo');

-- ---------- resolution & consistency (superuser view of all rows) ----------
SELECT is((SELECT cycle_id FROM public.gro_action_overview WHERE id = '00000000-0000-4000-8000-0000000a7a61'),
  '00000000-0000-4000-8000-0000000a7a31'::uuid, 'action cycle resolved via approved review → signal');
SELECT is((SELECT dimension_label FROM public.gro_action_overview WHERE id = '00000000-0000-4000-8000-0000000a7a62'),
  'Ritmo de trabalho', 'action dimension resolved from the signal');
SELECT is((SELECT risk_classification FROM public.gro_action_overview WHERE id = '00000000-0000-4000-8000-0000000a7a62'),
  'alto_por_decisao_humana', 'human risk classification comes from the approved review');
SELECT is((SELECT count(*)::int FROM public.gro_action_overview WHERE id = '00000000-0000-4000-8000-0000000a7a68'),
  0, 'action whose review belongs to another org is excluded');
SELECT is((SELECT count(*)::int FROM public.gro_action_overview WHERE id = '00000000-0000-4000-8000-0000000a7a69'),
  0, 'action whose review/signal cycles disagree is excluded');
SELECT is((SELECT count(*)::int FROM public.gro_action_overview
   WHERE organization_id IN ('00000000-0000-4000-8000-0000000a7a01', '00000000-0000-4000-8000-0000000a7b01')),
  4, 'every consistent fixture action appears exactly once (no fan-out)');
SELECT is((SELECT latest_effectiveness_result FROM public.gro_action_overview WHERE id = '00000000-0000-4000-8000-0000000a7a61'),
  'partial', 'latest effectiveness review (highest version) is exposed');
SELECT is((SELECT next_review_date FROM public.gro_action_overview WHERE id = '00000000-0000-4000-8000-0000000a7a61'),
  current_date + 60, 'next review date comes from the latest effectiveness review');
SELECT is((SELECT status FROM public.gro_action_overview WHERE id = '00000000-0000-4000-8000-0000000a7a61'),
  'implemented', 'status stays the canonical action status (effectiveness recorded separately)');
SELECT ok((SELECT latest_effectiveness_result IS NULL FROM public.gro_action_overview WHERE id = '00000000-0000-4000-8000-0000000a7a62'),
  'action without effectiveness review has no result');

-- ---------- owner A ----------
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a7a11","role":"authenticated"}';
SELECT is((SELECT count(*)::int FROM public.gro_action_overview), 3, 'owner A sees only org A consistent actions');
SELECT is((SELECT count(*)::int FROM public.gro_action_overview WHERE cycle_id = '00000000-0000-4000-8000-0000000a7a31'),
  2, 'owner A cycle 1 filter returns only cycle 1 actions');
SELECT is((SELECT array_agg(title ORDER BY title) FROM public.gro_action_overview WHERE cycle_id = '00000000-0000-4000-8000-0000000a7a32'),
  ARRAY['A2 planejada'], 'owner A cycle 2 filter does not leak cycle 1 actions');
SELECT is((SELECT count(*)::int FROM public.gro_action_overview WHERE cycle_id = '00000000-0000-4000-8000-0000000a7b31'),
  0, 'owner A cannot read org B cycle actions even by explicit cycle filter');
SELECT is((SELECT count(*)::int FROM public.gro_action_overview WHERE organization_id = '00000000-0000-4000-8000-0000000a7b01'),
  0, 'owner A explicit org B filter returns nothing');
SELECT is((SELECT count(*)::int FROM public.gro_action_overview WHERE title = 'Item legado pré-GRO'),
  0, 'legacy row is not surfaced as a governed action');
RESET ROLE;
-- Preservation is checked as superuser: P2.1 does not touch action_items ACL
-- (in this stack authenticated has no SELECT on it; see the P2.1 doc).
SELECT is((SELECT count(*)::int FROM public.action_items WHERE id = '00000000-0000-4000-8000-0000000a7a81'),
  1, 'legacy action_items row is preserved (no delete, no conversion)');

-- ---------- manager / viewer / respondent A ----------
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a7a12","role":"authenticated"}';
SELECT is((SELECT count(*)::int FROM public.gro_action_overview), 3, 'manager A sees org A actions');
-- Evidence handling (requirement 1): owner and manager hold action_write, so
-- they both SEE actions/states/deadlines AND read real evidence rows.
SELECT ok(public.operational_role_allowed('00000000-0000-4000-8000-0000000a7a01', 'action_write'),
  'manager A holds action_write (UI shows the evidence form)');
SELECT ok(public.can_write_gro_actions(), 'manager A capability probe returns true');
SELECT is((SELECT count(*)::int FROM public.gro_action_evidence WHERE action_id = '00000000-0000-4000-8000-0000000a7a61'),
  1, 'manager A reads the real evidence row (no false "sem evidência")');
RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a7a11","role":"authenticated"}';
SELECT ok(public.operational_role_allowed('00000000-0000-4000-8000-0000000a7a01', 'action_write'),
  'owner A holds action_write');
SELECT ok(public.can_write_gro_actions(), 'owner A capability probe returns true');
SELECT is((SELECT count(*)::int FROM public.gro_action_evidence WHERE action_id = '00000000-0000-4000-8000-0000000a7a61'),
  1, 'owner A reads the real evidence row');
RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a7a13","role":"authenticated"}';
-- Viewer: KEEPS seeing actions, states and deadlines...
SELECT is((SELECT count(*)::int FROM public.gro_action_overview), 3, 'viewer A sees org A actions (executive_read)');
SELECT is((SELECT status FROM public.gro_action_overview WHERE id = '00000000-0000-4000-8000-0000000a7a61'),
  'implemented', 'viewer A sees the action status');
SELECT is((SELECT latest_effectiveness_result FROM public.gro_action_overview WHERE id = '00000000-0000-4000-8000-0000000a7a61'),
  'partial', 'viewer A sees the effectiveness result');
-- ...but has no action_write, so the UI hides the evidence form/transitions and
-- shows "indisponível para este perfil" instead of querying evidence. Proving
-- WHY: a direct evidence read returns RLS-empty, which must NOT be read as
-- "action without evidence" — exactly the misleading state the UI now avoids.
SELECT ok(NOT public.operational_role_allowed('00000000-0000-4000-8000-0000000a7a01', 'action_write'),
  'viewer A lacks action_write (UI hides evidence form and shows "indisponível")');
SELECT ok(NOT public.can_write_gro_actions(), 'viewer A capability probe returns false');
SELECT is((SELECT count(*)::int FROM public.gro_action_evidence WHERE action_id = '00000000-0000-4000-8000-0000000a7a61'),
  0, 'viewer A evidence read is RLS-empty despite evidence existing (not "sem evidência")');
RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a7a14","role":"authenticated"}';
SELECT is((SELECT count(*)::int FROM public.gro_action_overview), 0, 'respondent A sees no actions');
RESET ROLE;

-- ---------- owner B ----------
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a7b11","role":"authenticated"}';
SELECT is((SELECT array_agg(title) FROM public.gro_action_overview), ARRAY['B1 em andamento'],
  'owner B sees only its own action');
SELECT is((SELECT count(*)::int FROM public.gro_action_overview WHERE organization_id = '00000000-0000-4000-8000-0000000a7a01'),
  0, 'owner B cannot read org A actions');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
