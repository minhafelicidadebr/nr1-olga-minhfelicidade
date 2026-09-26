-- Wave D-J synthetic E2E rehearsal: stitches the full already-supported
-- operational path in one continuous fixture, using the same functions and
-- conventions as tests 18-23. Never inserts real_worker data; never flips
-- risk_engine; never fakes PILOT_ACTIVE by writing pilot_activations.status
-- directly. Proves the chain end-to-end and gives get_pilot_runtime_state /
-- reporting a fixture to actually be queried against together.
--
-- Sequencing note (proven, not assumed): submit_canonical_response requires
-- the target instrument_version to be status=in_review/usage_scope=
-- synthetic_only, while submit_real_pilot_response requires
-- production_approved/real_worker_approved on that same shared, platform-wide
-- instrument_versions row. The two are mutually exclusive by design (a
-- one-way promotion gate), so synthetic collection + freeze + full GRO chain
-- must happen BEFORE instrument governance promotion, not after.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(24);

-- ── Fixtures: one org, full role set ─────────────────────────────────────────
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-0000000f1001', 'e2e-owner@test.invalid'),
  ('00000000-0000-4000-8000-0000000f1002', 'e2e-dpo@test.invalid'),
  ('00000000-0000-4000-8000-0000000f1003', 'e2e-sst@test.invalid'),
  ('00000000-0000-4000-8000-0000000f1004', 'e2e-platform-admin@test.invalid');
INSERT INTO public.organizations (id, name) VALUES
  ('00000000-0000-4000-8000-0000000f0001', 'E2E Rehearsal Org');
INSERT INTO public.profiles (id, organization_id) VALUES
  ('00000000-0000-4000-8000-0000000f1001', '00000000-0000-4000-8000-0000000f0001'),
  ('00000000-0000-4000-8000-0000000f1002', '00000000-0000-4000-8000-0000000f0001'),
  ('00000000-0000-4000-8000-0000000f1003', '00000000-0000-4000-8000-0000000f0001'),
  ('00000000-0000-4000-8000-0000000f1004', '00000000-0000-4000-8000-0000000f0001')
ON CONFLICT (id) DO UPDATE SET organization_id = EXCLUDED.organization_id;
INSERT INTO public.user_roles (user_id, organization_id, role) VALUES
  ('00000000-0000-4000-8000-0000000f1001','00000000-0000-4000-8000-0000000f0001','owner'),
  ('00000000-0000-4000-8000-0000000f1002','00000000-0000-4000-8000-0000000f0001','dpo'),
  ('00000000-0000-4000-8000-0000000f1003','00000000-0000-4000-8000-0000000f0001','admin')
ON CONFLICT DO NOTHING;
INSERT INTO public.platform_admins (user_id, note) VALUES
  ('00000000-0000-4000-8000-0000000f1004', 'E2E rehearsal platform admin fixture');
-- Two cycles by design: a synthetic-rehearsal cycle that gets closed to
-- freeze its k-anon cohort (proven above to be required by
-- freeze_canonical_cycle_signals), and a SEPARATE, still-open real-pilot
-- target cycle. get_pilot_runtime_state treats any closed cycle without an
-- activated pilot as PILOT_CLOSED, so a real-pilot activation contract must
-- target a cycle that stays open/draft, not the closed rehearsal cohort.
INSERT INTO public.cycles (id, organization_id, name, instrument, status, instrument_version_id, data_classification)
VALUES
  ('00000000-0000-4000-8000-0000000f3001','00000000-0000-4000-8000-0000000f0001',
   'E2E synthetic rehearsal cohort','copsoq_short','open','b2000000-0000-4000-8000-000000000002','synthetic'),
  ('00000000-0000-4000-8000-0000000f3002','00000000-0000-4000-8000-0000000f0001',
   'E2E real-pilot target cycle','copsoq_short','open','b2000000-0000-4000-8000-000000000002','unclassified');

CREATE TEMP TABLE e2e_ids (kind text PRIMARY KEY, id uuid);
GRANT ALL ON e2e_ids TO authenticated;

-- ── STEP: governance documents (consent + privacy) published ────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}';
INSERT INTO e2e_ids VALUES ('consent_doc', public.create_governance_document(
  '00000000-0000-4000-8000-0000000f0001', 'consent', 'e2e-consent-v1', 'evidence://e2e/consent'));
INSERT INTO e2e_ids VALUES ('privacy_doc', public.create_governance_document(
  '00000000-0000-4000-8000-0000000f0001', 'privacy_notice', 'e2e-privacy-v1', 'evidence://e2e/privacy'));
RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1002","role":"authenticated"}';
SELECT public.publish_governance_document((SELECT id FROM e2e_ids WHERE kind='consent_doc'));
SELECT public.publish_governance_document((SELECT id FROM e2e_ids WHERE kind='privacy_doc'));
SELECT is((SELECT count(*)::int FROM public.governance_documents
  WHERE organization_id='00000000-0000-4000-8000-0000000f0001' AND status='published'), 2,
  'STEP governance: consent and privacy notice are both published before activation is requested');
RESET ROLE;

-- ── STEP: retention policy created ───────────────────────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}';
INSERT INTO e2e_ids VALUES ('policy', public.create_retention_policy(
  '00000000-0000-4000-8000-0000000f0001', 'e2e-retention-v1', interval '365 days', 'consentimento e obrigacao legal NR-1'));
RESET ROLE;
SELECT isnt((SELECT id FROM e2e_ids WHERE kind='policy'), NULL::uuid,
  'STEP retention: policy created for the org before activation request');

-- ── STEP: synthetic collection while the instrument is still synthetic_only ──
INSERT INTO public.invitations (id, organization_id, cycle_id, token, max_uses)
VALUES ('00000000-0000-4000-8000-0000000f5001','00000000-0000-4000-8000-0000000f0001',
  '00000000-0000-4000-8000-0000000f3001','e2e-rehearsal-token',20);
CREATE TEMP TABLE e2e_payload AS SELECT jsonb_object_agg(item_id, 0) AS payload
  FROM public.instrument_items WHERE version_id = 'b2000000-0000-4000-8000-000000000002';
DO $fixture$ BEGIN
  FOR i IN 1..5 LOOP
    PERFORM public.submit_canonical_response('e2e-rehearsal-token', (SELECT payload FROM e2e_payload), true,
      'copsoq2-br-short-synthetic-consent-v1', now(), 'copsoq2-br-short-privacy-v1',
      ('00000000-0000-4000-8000-0000000f61'||lpad(i::text,2,'0'))::uuid);
  END LOOP;
END $fixture$;
SELECT is((SELECT count(*)::int FROM public.responses WHERE cycle_id='00000000-0000-4000-8000-0000000f3001'), 5,
  'STEP collection: five synthetic responses recorded via the canonical submission path');

-- ── STEP: close cycle + freeze k-anon aggregate ──────────────────────────────
UPDATE public.cycles SET status='closed' WHERE id='00000000-0000-4000-8000-0000000f3001';
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}';
SELECT is(public.freeze_canonical_cycle_signals('00000000-0000-4000-8000-0000000f3001'), 23,
  'STEP k-anon+aggregate: closed n=5 cohort freezes 23 immutable psychosocial signals');
RESET ROLE;

-- ── STEP: human contextual review → approval ─────────────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}';
INSERT INTO e2e_ids VALUES ('signal', (SELECT id FROM public.psychosocial_signals
  WHERE cycle_id='00000000-0000-4000-8000-0000000f3001' AND dimension_key='demandas_quantitativas'));
INSERT INTO e2e_ids VALUES ('draft', public.start_gro_review((SELECT id FROM e2e_ids WHERE kind='signal'), '{}'));
INSERT INTO e2e_ids VALUES ('context', public.transition_gro_review((SELECT id FROM e2e_ids WHERE kind='draft'), 1,
  'context_required','','','context requested','{}'));
INSERT INTO e2e_ids VALUES ('technical', public.transition_gro_review((SELECT id FROM e2e_ids WHERE kind='context'), 2,
  'technical_review','','','context complete',
  '{"activity":"e2e rehearsal","work_context":"closed synthetic cohort","exposed_group":"synthetic group","frequency":"daily","duration":"full shift","exposure":"organizational workload","organizational_context":"synthetic rehearsal","existing_controls":"scheduled pauses","evidence_references":["evidence://e2e/context-v1"]}'));
RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1003","role":"authenticated"}';
INSERT INTO e2e_ids VALUES ('approved', public.transition_gro_review((SELECT id FROM e2e_ids WHERE kind='technical'), 3,
  'approved','sst','approved_by_human','Contexto revisado por profissional qualificado.',
  '{"probability":3,"severity":4,"risk_classification":"moderado_por_decisao_humana","evidence_references":["evidence://e2e/context-v1"]}'));
SELECT is((SELECT status FROM public.gro_review_versions WHERE id=(SELECT id FROM e2e_ids WHERE kind='approved')),
  'approved', 'STEP review: qualified human explicitly approves the reviewed signal');

-- ── STEP: action → evidence → effectiveness → reassessment ──────────────────
INSERT INTO e2e_ids VALUES ('action', public.create_gro_action((SELECT id FROM e2e_ids WHERE kind='approved'),
  'E2E rehearsal action','Operational rehearsal','engineering_organizational','E2E owner',
  current_date+30,'Rehearsal budget','Reduce verified exposure',current_date+45));
SELECT is(public.transition_gro_action((SELECT id FROM e2e_ids WHERE kind='action'),1,'in_progress','started'), 2,
  'STEP action: planned action enters in progress');
INSERT INTO e2e_ids VALUES ('evidence', public.add_gro_action_evidence((SELECT id FROM e2e_ids WHERE kind='action'),
  'record','evidence://e2e/implementation-v1','E2E implementation record', repeat('e',64)));
SELECT is(public.transition_gro_action((SELECT id FROM e2e_ids WHERE kind='action'),2,'implemented','evidence attached'), 3,
  'STEP evidence: action reaches implemented once evidence is attached');
INSERT INTO e2e_ids VALUES ('effect', public.review_gro_action_effectiveness((SELECT id FROM e2e_ids WHERE kind='action'),
  (SELECT id FROM e2e_ids WHERE kind='evidence'),'effective','Criterion verified','sst',NULL));
SELECT is(public.transition_gro_action((SELECT id FROM e2e_ids WHERE kind='action'),3,'effectiveness_reviewed','verified'), 4,
  'STEP effectiveness: action enters effectiveness_reviewed with an effective result');
SELECT is(public.transition_gro_action((SELECT id FROM e2e_ids WHERE kind='action'),4,'closed','PDCA complete'), 5,
  'STEP PDCA close: effective reviewed action closes the loop');
INSERT INTO e2e_ids VALUES ('reassessment', public.plan_gro_reassessment((SELECT id FROM e2e_ids WHERE kind='action'),
  NULL,'Plan next closed-cycle measurement'));
SELECT isnt((SELECT id FROM e2e_ids WHERE kind='reassessment'), NULL::uuid,
  'STEP reassessment: closed action plans its next measurement');
RESET ROLE;

-- ── STEP: activation request + DPO approval + retention attach ──────────────
-- Targets the SEPARATE, still-open real-pilot cycle (f3002), not the closed
-- synthetic rehearsal cohort (f3001) — see comment on cycle fixtures above.
-- (still no real data; the contract itself may be prepared before the
-- instrument is promoted — only activate_pilot enforces production_approved.)
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}';
INSERT INTO e2e_ids VALUES ('activation', public.request_pilot_activation(
  '00000000-0000-4000-8000-0000000f3002', 'e2e-consent-v1', 'e2e-privacy-v1'));
RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1002","role":"authenticated"}';
SELECT public.approve_pilot_activation((SELECT id FROM e2e_ids WHERE kind='activation'), '{"note":"e2e rehearsal ok"}'::jsonb);
RESET ROLE;
UPDATE public.pilot_activations SET retention_policy_id = (SELECT id FROM e2e_ids WHERE kind='policy')
  WHERE id = (SELECT id FROM e2e_ids WHERE kind='activation');

-- ── STEP: scientific-governance evidence (WAVE 31B fail-closed contract) ────
-- promote_instrument_governance now requires >=2 distinct current-release
-- scientific approvals, a published methodological rationale reference, and
-- a PERMITTED license decision before it will grant production/real-worker
-- status. This rehearsal fixture records synthetic evidence bound to the
-- canonical row's actual release_hash so the existing end-to-end promotion
-- step below can still be exercised — entirely inside this test's own
-- transaction, which rolls back and never persists past this file.
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1004","role":"authenticated"}';
-- Bound to the canonical row's known, authoritative source-lock hash
-- (same literal already asserted as invariant in 23_pilot_prep_governance.
-- test.sql) rather than a caller-side subquery: authenticated has no direct
-- table grant on instrument_versions (reads only via SECURITY DEFINER
-- functions), so a subquery in an RPC argument position would fail closed
-- for the wrong reason (missing GRANT) instead of proving the intended
-- scientific-governance behavior.
INSERT INTO e2e_ids VALUES ('sci_approval_a', public.record_scientific_approval(
  'b2000000-0000-4000-8000-000000000002',
  '6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97',
  NULL, 'Dr E2E Reviewer A', 'E2E Rehearsal University',
  'occupational_health_researcher', 'evidence://e2e/reviewer-a-cv',
  'approved', now(), 'evidence://e2e/review-a', 'rehearsal fixture only'));
INSERT INTO e2e_ids VALUES ('sci_approval_b', public.record_scientific_approval(
  'b2000000-0000-4000-8000-000000000002',
  '6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97',
  NULL, 'Dr E2E Reviewer B', 'E2E Rehearsal Institute',
  'psychometrics_specialist', 'evidence://e2e/reviewer-b-cv',
  'approved', now(), 'evidence://e2e/review-b', 'rehearsal fixture only'));
RESET ROLE;
-- The rationale reference is created in its own dedicated org by its own
-- dedicated user, not the rehearsal org/owner: create_governance_document
-- only accepts document_type IN ('consent','privacy_notice'), and this
-- file's own CHECKPOINT reporting assertion below expects exactly one
-- 'consent'-type document scoped to the rehearsal org. A second same-org
-- 'consent' row would break that pre-existing, unrelated assertion.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-0000000f1005', 'e2e-rationale-owner@test.invalid');
INSERT INTO public.organizations (id, name) VALUES
  ('00000000-0000-4000-8000-0000000f0002', 'E2E Rehearsal Rationale Org (scientific governance evidence only)');
INSERT INTO public.profiles (id, organization_id) VALUES
  ('00000000-0000-4000-8000-0000000f1005', '00000000-0000-4000-8000-0000000f0002')
ON CONFLICT (id) DO UPDATE SET organization_id = EXCLUDED.organization_id;
INSERT INTO public.user_roles (user_id, organization_id, role) VALUES
  ('00000000-0000-4000-8000-0000000f1005','00000000-0000-4000-8000-0000000f0002','owner')
ON CONFLICT DO NOTHING;
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1005","role":"authenticated"}';
INSERT INTO e2e_ids VALUES ('rationale_doc', public.create_governance_document(
  '00000000-0000-4000-8000-0000000f0002', 'consent', 'e2e-methodological-rationale-v1', 'evidence://e2e/methodology'));
RESET ROLE;
-- create_governance_document only accepts document_type IN ('consent',
-- 'privacy_notice'); reused strictly as a version-reference row, consistent
-- with the reconciled architecture (governance_documents is reused, not
-- redesigned, for the rationale reference).
UPDATE public.governance_documents SET status='published', effective_at=now()
  WHERE id = (SELECT id FROM e2e_ids WHERE kind='rationale_doc');
UPDATE public.instrument_versions
   SET methodological_rationale_document_id = (SELECT id FROM e2e_ids WHERE kind='rationale_doc')
 WHERE id = 'b2000000-0000-4000-8000-000000000002';
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1004","role":"authenticated"}';
SELECT public.record_license_decision(
  'b2000000-0000-4000-8000-000000000002', 'PERMITTED', 'evidence://e2e/license-permitted', 'rehearsal fixture only');
RESET ROLE;
SELECT ok((SELECT eligible FROM public.is_instrument_promotion_eligible('b2000000-0000-4000-8000-000000000002')),
  'STEP scientific governance: rehearsal fixture evidence satisfies is_instrument_promotion_eligible before promotion');

-- ── STEP: instrument governance promotion (platform admin), now that the ────
-- synthetic rehearsal on this version AND its scientific-governance evidence
-- are both complete ──────────────────────────────────────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1004","role":"authenticated"}';
SELECT public.promote_instrument_governance(
  'b2000000-0000-4000-8000-000000000002','production_approved','real_worker_approved',true);
RESET ROLE;
SELECT is((SELECT status::text FROM public.instrument_versions WHERE id='b2000000-0000-4000-8000-000000000002'),
  'production_approved', 'STEP instrument: canonical COPSOQ SHORT is promoted after the synthetic rehearsal completes');

-- ── CHECKPOINT: full prep chain resolves to PILOT_READY, collection still blocked ──
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}';
SELECT results_eq(
  $$SELECT runtime_state FROM public.get_pilot_runtime_state('00000000-0000-4000-8000-0000000f3002')$$,
  $$VALUES ('PILOT_READY'::text)$$,
  'CHECKPOINT: org+cycle+governance+instrument+retention+approval converge to PILOT_READY');
RESET ROLE;

-- ── CHECKPOINT: GRO chain is traceable end to end via existing lineage view ──
SELECT ok((SELECT count(*)>0 FROM public.gro_evidence_lineage
  WHERE action_id=(SELECT id FROM e2e_ids WHERE kind='action')
  AND signal_id=(SELECT id FROM e2e_ids WHERE kind='signal')
  AND effectiveness_result='effective'),
  'CHECKPOINT: gro_evidence_lineage traces signal -> review -> action -> evidence -> effectiveness');

-- ── CHECKPOINT: audit traceability spans governance, activation, and GRO ────
SELECT ok((SELECT count(*)::int FROM public.audit_events
  WHERE organization_id='00000000-0000-4000-8000-0000000f0001'
  AND event_type IN ('governance_document.created','governance_document.published')) >= 4,
  'CHECKPOINT audit: governance document lifecycle is on the audit chain');
SELECT ok((SELECT count(*)::int FROM public.audit_events
  WHERE organization_id='00000000-0000-4000-8000-0000000f0001'
  AND event_type LIKE 'pilot.%') >= 2,
  'CHECKPOINT audit: activation request and approval are on the audit chain');
SELECT ok((SELECT count(*)::int FROM public.audit_events
  WHERE organization_id='00000000-0000-4000-8000-0000000f0001'
  AND (event_type LIKE 'gro_%' OR event_type = 'psychosocial_signal.frozen')) >= 10,
  'CHECKPOINT audit: signal freeze and full GRO chain are on the audit chain');
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000f1001","role":"authenticated"}';
SELECT is((SELECT (public.verify_audit_chain()->>'broken')::int), 0,
  'CHECKPOINT audit: hash chain is unbroken across the entire rehearsal');
RESET ROLE;

-- ── CHECKPOINT: reporting readiness — governed aggregate output is queryable ──
-- Minimum required fields per Step 7: org, cycle, instrument id, participation
-- count, aggregate dimensions, human-reviewed findings, actions, evidence
-- status, effectiveness status, governance metadata. Proves the read path
-- exists across existing tables/views without inventing a new engine.
SELECT ok((
  SELECT c.id IS NOT NULL
     AND c.instrument_version_id IS NOT NULL
     AND (SELECT count(*) FROM public.responses r WHERE r.cycle_id = c.id) = 5
     AND (SELECT count(*) FROM public.psychosocial_signals s WHERE s.cycle_id = c.id) = 23
     AND (SELECT count(*) FROM public.gro_review_versions v
            JOIN public.psychosocial_signals s2 ON s2.id = v.signal_id
            WHERE s2.cycle_id = c.id AND v.status = 'approved') = 1
     AND (SELECT count(*) FROM public.gro_actions a
            JOIN public.gro_review_versions v2 ON v2.id = a.approved_review_id
            JOIN public.psychosocial_signals s3 ON s3.id = v2.signal_id
            WHERE s3.cycle_id = c.id AND a.status = 'closed') = 1
     AND (SELECT g.status FROM public.governance_documents g
            WHERE g.organization_id = c.organization_id AND g.document_type = 'consent') = 'published'
  FROM public.cycles c WHERE c.id = '00000000-0000-4000-8000-0000000f3001'
), 'CHECKPOINT reporting: org+cycle+instrument+participation+aggregate+review+action+governance are jointly queryable from existing tables');

-- ── Guardrails: no real data, no activation, risk_engine stays false ────────
SELECT is((SELECT data_classification FROM public.cycles WHERE id='00000000-0000-4000-8000-0000000f3001'),
  'synthetic', 'GUARDRAIL: rehearsal cohort remains data_classification=synthetic');
SELECT is((SELECT data_classification FROM public.cycles WHERE id='00000000-0000-4000-8000-0000000f3002'),
  'unclassified', 'GUARDRAIL: real-pilot target cycle is PILOT_READY but never activated (still unclassified)');
SELECT is((SELECT status FROM public.pilot_activations WHERE id=(SELECT id FROM e2e_ids WHERE kind='activation')),
  'approved', 'GUARDRAIL: activation contract is approved but never activated (no fake PILOT_ACTIVE)');
SELECT is((SELECT count(*)::int FROM public.responses WHERE collection_context='real_worker'), 0,
  'GUARDRAIL: zero real-worker responses exist anywhere after the rehearsal');
SELECT is((SELECT enabled FROM public.runtime_gates WHERE key='risk_engine'), false,
  'GUARDRAIL: risk_engine remains false throughout the entire E2E rehearsal');

SELECT * FROM finish();
ROLLBACK;
