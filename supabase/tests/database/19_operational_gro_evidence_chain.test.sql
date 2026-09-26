BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(65);

SELECT is((SELECT enabled FROM public.runtime_gates WHERE key='risk_engine'),false,
  'legacy risk engine remains disabled');
SELECT ok(NOT has_function_privilege('authenticated','public.copsoq_br_short_cycle_aggregate(uuid)','EXECUTE'),
  'raw aggregate is not client-queryable after cohort freeze');
SELECT ok(NOT has_table_privilege('anon','public.invitations','SELECT,INSERT,UPDATE,DELETE'),
  'anon uses invitation RPC only');
SELECT is((SELECT count(*)::int FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relname IN ('psychosocial_signals','gro_review_versions',
  'gro_review_transitions','gro_actions','gro_action_evidence','gro_effectiveness_reviews',
  'gro_reassessments','gro_action_transitions') AND c.relrowsecurity),8,
  'all operational chain tables have RLS');
SELECT is((SELECT count(*)::int FROM (VALUES
  ('psychosocial_signals'),('gro_review_versions'),('gro_review_transitions'),('gro_actions'),
  ('gro_action_evidence'),('gro_effectiveness_reviews'),('gro_reassessments'),('gro_action_transitions')) t(name)
  WHERE has_table_privilege('authenticated','public.'||name,'INSERT,UPDATE,DELETE')),0,
  'authenticated has no direct operational-chain DML');

INSERT INTO auth.users(id,email) VALUES
 ('00000000-0000-4000-8000-0000000d1001','oxl-owner@test.invalid'),
 ('00000000-0000-4000-8000-0000000d1002','oxl-other@test.invalid'),
 ('00000000-0000-4000-8000-0000000d1003','oxl-respondent@test.invalid');
INSERT INTO public.organizations(id,name) VALUES
 ('00000000-0000-4000-8000-0000000d0001','OXL Synthetic A'),
 ('00000000-0000-4000-8000-0000000d0002','OXL Synthetic B');
INSERT INTO public.profiles(id,organization_id) VALUES
 ('00000000-0000-4000-8000-0000000d1001','00000000-0000-4000-8000-0000000d0001'),
 ('00000000-0000-4000-8000-0000000d1002','00000000-0000-4000-8000-0000000d0002'),
 ('00000000-0000-4000-8000-0000000d1003','00000000-0000-4000-8000-0000000d0001')
ON CONFLICT(id) DO UPDATE SET organization_id=excluded.organization_id;
INSERT INTO public.user_roles(user_id,organization_id,role) VALUES
 ('00000000-0000-4000-8000-0000000d1001','00000000-0000-4000-8000-0000000d0001','owner'),
 ('00000000-0000-4000-8000-0000000d1002','00000000-0000-4000-8000-0000000d0002','owner'),
 ('00000000-0000-4000-8000-0000000d1003','00000000-0000-4000-8000-0000000d0001','respondent');

INSERT INTO public.cycles(id,organization_id,name,instrument,status,instrument_version_id,data_classification)
VALUES ('00000000-0000-4000-8000-0000000d3001','00000000-0000-4000-8000-0000000d0001',
 'OXL canonical closed cohort','copsoq_short','open','b2000000-0000-4000-8000-000000000002','synthetic');
INSERT INTO public.invitations(id,organization_id,cycle_id,token,max_uses)
VALUES ('00000000-0000-4000-8000-0000000d5001','00000000-0000-4000-8000-0000000d0001',
 '00000000-0000-4000-8000-0000000d3001','oxl-operational-token',20);
CREATE TEMP TABLE oxl_payload AS SELECT jsonb_object_agg(item_id,0) payload
  FROM public.instrument_items WHERE version_id='b2000000-0000-4000-8000-000000000002';
DO $fixture$ BEGIN
 FOR i IN 1..4 LOOP
  PERFORM public.submit_canonical_response('oxl-operational-token',(SELECT payload FROM oxl_payload),true,
   'copsoq2-br-short-synthetic-consent-v1',now(),'copsoq2-br-short-privacy-v1',
   ('00000000-0000-4000-8000-0000000d61'||lpad(i::text,2,'0'))::uuid);
 END LOOP;
END $fixture$;
SELECT is((SELECT count(*)::int FROM public.responses WHERE cycle_id='00000000-0000-4000-8000-0000000d3001'),4,
  'four synthetic responses use canonical submission pathway');

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims"='{"sub":"00000000-0000-4000-8000-0000000d1001","role":"authenticated"}';
SELECT throws_ok($$SELECT public.freeze_canonical_cycle_signals('00000000-0000-4000-8000-0000000d3001')$$,
  'P0001',NULL,'open cohort cannot be frozen');
RESET ROLE;
UPDATE public.cycles SET status='closed' WHERE id='00000000-0000-4000-8000-0000000d3001';
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims"='{"sub":"00000000-0000-4000-8000-0000000d1001","role":"authenticated"}';
SELECT throws_ok($$SELECT public.freeze_canonical_cycle_signals('00000000-0000-4000-8000-0000000d3001')$$,
  'P0001',NULL,'closed n=4 cohort remains suppressed');
RESET ROLE;
UPDATE public.cycles SET status='open' WHERE id='00000000-0000-4000-8000-0000000d3001';
SELECT isnt(public.submit_canonical_response('oxl-operational-token',(SELECT payload FROM oxl_payload),true,
 'copsoq2-br-short-synthetic-consent-v1',now(),'copsoq2-br-short-privacy-v1',
 '00000000-0000-4000-8000-0000000d6105'),NULL::uuid,'fifth canonical response accepted');
UPDATE public.cycles SET status='closed' WHERE id='00000000-0000-4000-8000-0000000d3001';

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims"='{"sub":"00000000-0000-4000-8000-0000000d1001","role":"authenticated"}';
SELECT is(public.freeze_canonical_cycle_signals('00000000-0000-4000-8000-0000000d3001'),23,
  'closed n=5 cohort freezes 23 immutable signals');
SELECT is(public.freeze_canonical_cycle_signals('00000000-0000-4000-8000-0000000d3001'),23,
  'repeated freeze is idempotent and reveals no new aggregate');
SELECT is((SELECT count(*)::int FROM public.psychosocial_signals WHERE cycle_id='00000000-0000-4000-8000-0000000d3001'),23,
  'exactly 23 signals persisted');
SELECT ok((SELECT bool_and(source_lock='6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97')
  FROM public.psychosocial_signals WHERE cycle_id='00000000-0000-4000-8000-0000000d3001'),
  'every signal retains scientific source lock');
SELECT ok((SELECT bool_and(n_responses=5) FROM public.psychosocial_signals
  WHERE cycle_id='00000000-0000-4000-8000-0000000d3001'),'frozen cohort size is fixed');
SELECT is((SELECT count(*)::int FROM public.psychosocial_signals WHERE cycle_id='00000000-0000-4000-8000-0000000d3001'
  AND signal_kind='offensive_occurrence' AND mean_score IS NULL),4,'offensive signals never receive scores');
-- risk_scores has no direct GRANT for authenticated (only its own RLS policy,
-- scoped by organization); sibling tests 05_kanon_aggregates and
-- 13_a1_promotion_convergence reset role before reading it for the same
-- reason. Mirror that established pattern instead of changing table grants.
RESET ROLE;
SELECT is((SELECT count(*)::int FROM public.risk_scores WHERE cycle_id='00000000-0000-4000-8000-0000000d3001'),0,
  'signal freeze creates no final legacy risk');
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims"='{"sub":"00000000-0000-4000-8000-0000000d1001","role":"authenticated"}';

CREATE TEMP TABLE oxl_ids(kind text PRIMARY KEY,id uuid);
INSERT INTO oxl_ids VALUES ('signal',(SELECT id FROM public.psychosocial_signals
 WHERE cycle_id='00000000-0000-4000-8000-0000000d3001' AND dimension_key='demandas_quantitativas'));
INSERT INTO oxl_ids VALUES ('draft',public.start_gro_review((SELECT id FROM oxl_ids WHERE kind='signal'),'{}'));
SELECT isnt((SELECT id FROM oxl_ids WHERE kind='draft'),NULL::uuid,'human review starts as explicit draft');
SELECT is((SELECT status FROM public.gro_review_versions WHERE id=(SELECT id FROM oxl_ids WHERE kind='draft')),'draft',
  'initial review status is draft');
SELECT throws_ok(format($$SELECT public.transition_gro_review('%s',1,'approved','sst','approve','no jump','{}')$$,
 (SELECT id FROM oxl_ids WHERE kind='draft')),'P0001',NULL,'review cannot jump directly to approved');
INSERT INTO oxl_ids VALUES ('context',public.transition_gro_review((SELECT id FROM oxl_ids WHERE kind='draft'),1,
 'context_required','','','context requested','{}'));
SELECT is((SELECT status FROM public.gro_review_versions WHERE id=(SELECT id FROM oxl_ids WHERE kind='context')),
 'context_required','draft transitions to context required');
SELECT is((SELECT status FROM public.gro_review_versions WHERE id=(SELECT id FROM oxl_ids WHERE kind='draft')),
 'draft','previous review version is never silently overwritten');
SELECT throws_ok(format($$SELECT public.transition_gro_review('%s',1,'context_required','','','retry','{}')$$,
 (SELECT id FROM oxl_ids WHERE kind='draft')),'P0001',NULL,'superseded chain node rejects stale retry');
INSERT INTO oxl_ids VALUES ('technical',public.transition_gro_review(
 (SELECT id FROM oxl_ids WHERE kind='context'),2,'technical_review','','','context complete',
 '{"activity":"synthetic support","work_context":"closed synthetic cohort","exposed_group":"synthetic group", "frequency":"daily","duration":"full shift","exposure":"organizational workload", "organizational_context":"synthetic rehearsal","existing_controls":"scheduled pauses", "evidence_references":["evidence://synthetic/context-v1"]}'));
SELECT is((SELECT status FROM public.gro_review_versions WHERE id=(SELECT id FROM oxl_ids WHERE kind='technical')),
 'technical_review','complete context enters technical review');
SELECT ok((SELECT activity<>'' AND exposed_group<>'' AND existing_controls<>'' FROM public.gro_review_versions
 WHERE id=(SELECT id FROM oxl_ids WHERE kind='technical')),'technical review captures required context');
SELECT throws_ok(format($$SELECT public.transition_gro_review('%s',3,'approved','manager','approve','insufficient qualification','{"probability":3,"severity":4,"risk_classification":"moderate"}')$$,
 (SELECT id FROM oxl_ids WHERE kind='technical')),'P0001',NULL,'approval requires qualified human role and evidence');
INSERT INTO oxl_ids VALUES ('approved',public.transition_gro_review(
 (SELECT id FROM oxl_ids WHERE kind='technical'),3,'approved','sst','approved_by_human',
 'Contexto sintético revisado por profissional qualificado.',
 '{"probability":3,"severity":4,"risk_classification":"moderado_por_decisao_humana","evidence_references":["evidence://synthetic/context-v1"]}'));
SELECT is((SELECT status FROM public.gro_review_versions WHERE id=(SELECT id FROM oxl_ids WHERE kind='approved')),
 'approved','qualified human explicitly approves final risk');
SELECT is((SELECT support_metric FROM public.gro_review_versions WHERE id=(SELECT id FROM oxl_ids WHERE kind='approved')),
 12::smallint,'P x S support metric is deterministic after human inputs');
SELECT is((SELECT risk_classification FROM public.gro_review_versions WHERE id=(SELECT id FROM oxl_ids WHERE kind='approved')),
 'moderado_por_decisao_humana','risk classification is supplied by human decision');
SELECT ok((SELECT reviewer_id=auth.uid() AND reviewer_role='sst' AND approved_at IS NOT NULL
 FROM public.gro_review_versions WHERE id=(SELECT id FROM oxl_ids WHERE kind='approved')),
 'reviewer identity role and timestamp are captured');
SELECT is((SELECT count(*)::int FROM public.gro_review_versions WHERE signal_id=(SELECT id FROM oxl_ids WHERE kind='signal')),
 4,'review chain contains four immutable versions');
SELECT throws_ok(format($$SELECT public.create_gro_action('%s','bad','bad','administrative','owner',current_date,'r','c',current_date)$$,
 (SELECT id FROM oxl_ids WHERE kind='draft')),'P0001',NULL,'action cannot originate from unapproved review');

INSERT INTO oxl_ids VALUES ('action',public.create_gro_action((SELECT id FROM oxl_ids WHERE kind='approved'),
 'Implement synthetic workload control','Operational rehearsal','engineering_organizational',
 'Synthetic RH owner',current_date+30,'Synthetic budget and team','Reduce verified exposure',current_date+45));
SELECT isnt((SELECT id FROM oxl_ids WHERE kind='action'),NULL::uuid,'approved risk creates governed action');
SELECT is((SELECT status FROM public.gro_actions WHERE id=(SELECT id FROM oxl_ids WHERE kind='action')),'planned',
 'new action starts planned');
DO $supersede$ BEGIN
  PERFORM public.transition_gro_review((SELECT id FROM oxl_ids WHERE kind='approved'),4,'superseded','','','supersede approved version','{}');
END $supersede$;
SELECT is((SELECT count(*)::int FROM public.gro_review_versions WHERE supersedes_id=(SELECT id FROM oxl_ids WHERE kind='approved')),1,
 'approved review creates a superseding child version');
SELECT throws_ok(format($$SELECT public.create_gro_action('%s','duplicate','duplicate','administrative','owner',current_date,'r','c',current_date)$$,
 (SELECT id FROM oxl_ids WHERE kind='approved')),'P0001',NULL,
 'superseded approved review cannot originate another action');
SELECT is(public.transition_gro_action((SELECT id FROM oxl_ids WHERE kind='action'),1,'in_progress','started'),2,
 'planned action enters in progress with optimistic version');
SELECT throws_ok(format($$SELECT public.transition_gro_action('%s',2,'implemented','text only')$$,
 (SELECT id FROM oxl_ids WHERE kind='action')),'P0001',NULL,'text alone cannot mark action implemented');
INSERT INTO oxl_ids VALUES ('evidence1',public.add_gro_action_evidence((SELECT id FROM oxl_ids WHERE kind='action'),
 'record','evidence://synthetic/implementation-v1','Synthetic implementation record',repeat('a',64)));
SELECT isnt((SELECT id FROM oxl_ids WHERE kind='evidence1'),NULL::uuid,'implementation evidence is appended');
SELECT is(public.transition_gro_action((SELECT id FROM oxl_ids WHERE kind='action'),2,'implemented','evidence attached'),3,
 'evidence permits implemented transition');
INSERT INTO oxl_ids VALUES ('effect1',public.review_gro_action_effectiveness((SELECT id FROM oxl_ids WHERE kind='action'),
 (SELECT id FROM oxl_ids WHERE kind='evidence1'),'ineffective','Criterion not met','sst',current_date+15));
SELECT isnt((SELECT id FROM oxl_ids WHERE kind='effect1'),NULL::uuid,'ineffective result is recorded honestly');
SELECT is(public.transition_gro_action((SELECT id FROM oxl_ids WHERE kind='action'),3,'effectiveness_reviewed','first review'),4,
 'implemented action enters effectiveness review');
SELECT throws_ok(format($$SELECT public.transition_gro_action('%s',4,'closed','cannot close')$$,
 (SELECT id FROM oxl_ids WHERE kind='action')),'P0001',NULL,'ineffective action cannot close');
SELECT is(public.transition_gro_action((SELECT id FROM oxl_ids WHERE kind='action'),4,'in_progress','corrective loop'),5,
 'ineffective action returns to implementation loop');
INSERT INTO oxl_ids VALUES ('evidence2',public.add_gro_action_evidence((SELECT id FROM oxl_ids WHERE kind='action'),
 'metric','evidence://synthetic/metric-v2','Synthetic verified metric',repeat('b',64)));
SELECT isnt((SELECT id FROM oxl_ids WHERE kind='evidence2'),NULL::uuid,'corrective implementation adds new evidence');
SELECT is(public.transition_gro_action((SELECT id FROM oxl_ids WHERE kind='action'),5,'implemented','corrected'),6,
 'corrective implementation is versioned');
INSERT INTO oxl_ids VALUES ('effect2',public.review_gro_action_effectiveness((SELECT id FROM oxl_ids WHERE kind='action'),
 (SELECT id FROM oxl_ids WHERE kind='evidence2'),'effective','Criterion verified','sst',NULL));
SELECT isnt((SELECT id FROM oxl_ids WHERE kind='effect2'),NULL::uuid,'effective result requires evidence and reviewer');
SELECT is(public.transition_gro_action((SELECT id FROM oxl_ids WHERE kind='action'),6,'effectiveness_reviewed','verified'),7,
 'effective action enters reviewed state');
SELECT is(public.transition_gro_action((SELECT id FROM oxl_ids WHERE kind='action'),7,'closed','PDCA complete'),8,
 'only effective reviewed action closes');
INSERT INTO oxl_ids VALUES ('reassessment',public.plan_gro_reassessment((SELECT id FROM oxl_ids WHERE kind='action'),
 NULL,'Plan next closed-cycle measurement'));
SELECT isnt((SELECT id FROM oxl_ids WHERE kind='reassessment'),NULL::uuid,'closed action plans reassessment');
SELECT ok((SELECT count(*)>0 FROM public.gro_evidence_lineage WHERE action_id=(SELECT id FROM oxl_ids WHERE kind='action')
 AND signal_id=(SELECT id FROM oxl_ids WHERE kind='signal') AND effectiveness_result='effective'),
 'lineage traces measurement through effective action');
SELECT is((SELECT count(*)::int FROM public.gro_action_transitions WHERE action_id=(SELECT id FROM oxl_ids WHERE kind='action')),
 8,'every action state transition is recorded');
SELECT is((SELECT count(*)::int FROM public.gro_action_evidence WHERE action_id=(SELECT id FROM oxl_ids WHERE kind='action')),
 2,'evidence remains append-only');
SELECT is((SELECT count(*)::int FROM public.gro_effectiveness_reviews WHERE action_id=(SELECT id FROM oxl_ids WHERE kind='action')),
 2,'effectiveness history remains append-only');
SELECT ok((SELECT count(*)>=15 FROM public.audit_events WHERE organization_id='00000000-0000-4000-8000-0000000d0001'
 AND event_type LIKE 'gro_%' OR event_type='psychosocial_signal.frozen'),
 'material workflow events are written to immutable audit chain');
SELECT throws_ok(format($$SELECT public.transition_gro_action('%s',7,'closed','stale')$$,
 (SELECT id FROM oxl_ids WHERE kind='action')),'P0001',NULL,'stale action update fails deterministically');
SELECT is((SELECT status FROM public.gro_actions WHERE id=(SELECT id FROM oxl_ids WHERE kind='action')),'closed',
 'action final state is closed only after evidence and effectiveness');
SELECT is((SELECT version FROM public.gro_actions WHERE id=(SELECT id FROM oxl_ids WHERE kind='action')),8,
 'action version increments on every accepted transition');

RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims"='{"sub":"00000000-0000-4000-8000-0000000d1002","role":"authenticated"}';
SELECT is((SELECT count(*)::int FROM public.psychosocial_signals WHERE cycle_id='00000000-0000-4000-8000-0000000d3001'),0,
 'other tenant cannot read frozen signals');
SELECT is((SELECT count(*)::int FROM public.gro_actions),0,'other tenant cannot read actions');
SELECT throws_ok(format($$SELECT public.start_gro_review('%s','{}')$$,(SELECT id FROM oxl_ids WHERE kind='signal')),
 'P0001',NULL,'other tenant cannot start review');
RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims"='{"sub":"00000000-0000-4000-8000-0000000d1003","role":"authenticated"}';
SELECT is((SELECT count(*)::int FROM public.psychosocial_signals),0,'respondent cannot read management signals');
SELECT is((SELECT count(*)::int FROM public.gro_review_versions),0,'respondent cannot read technical reviews');
SELECT is((SELECT count(*)::int FROM public.gro_actions),0,'respondent cannot read action plans');
SELECT is((public.operational_health()->>'risk_engine')::boolean,false,'health reports risk engine disabled');
SELECT is((public.operational_health()->>'real_worker_responses')::integer,0,'health reports zero real-worker responses');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
