-- ============================================================================
-- ORC2_BRIDGE_03_GRO_OPERATIONAL — operational GRO core and immutable evidence
-- lineage (synthetic-only)
-- ============================================================================
-- Forward-only, additive. Re-asserts risk_engine = false as a final safety
-- gate (belt-and-suspenders with ORC2_BRIDGE_01_SECURITY). COPSOQ signals
-- never become a final risk classification without qualified-human approval
-- (public.transition_gro_review enforces role + evidence + rationale before
-- allowing status='approved').
--
-- Depends on ORC2_BRIDGE_02_COPSOQ having run first in this project
-- (uses public.copsoq_br_short_cycle_aggregate() and the canonical
-- instrument_version id 'b2000000-0000-4000-8000-000000000002').
-- ============================================================================

BEGIN;

-- ── PRECONDITION ─────────────────────────────────────────────────────────────
DO $$
BEGIN
  IF to_regclass('public.canonical_response_submissions') IS NULL THEN
    RAISE EXCEPTION 'orc2_bridge_03_precondition_failed: canonical_response_submissions missing. Apply ORC2_BRIDGE_02_COPSOQ first.';
  END IF;
  IF to_regprocedure('public.copsoq_br_short_cycle_aggregate(uuid)') IS NULL THEN
    RAISE EXCEPTION 'orc2_bridge_03_precondition_failed: copsoq_br_short_cycle_aggregate(uuid) missing. Apply ORC2_BRIDGE_02_COPSOQ first.';
  END IF;
  IF to_regprocedure('public.append_audit_event(text,text,text,jsonb)') IS NULL THEN
    RAISE EXCEPTION 'orc2_bridge_03_precondition_failed: append_audit_event(...) missing.';
  END IF;
  IF to_regprocedure('public.current_org()') IS NULL THEN
    RAISE EXCEPTION 'orc2_bridge_03_precondition_failed: current_org() missing.';
  END IF;
END $$;

-- ── Belt-and-suspenders: reassert risk_engine fail-closed before adding the
-- operational chain that could otherwise be mistaken for a risk-scoring path.
INSERT INTO public.runtime_gates (key, description) VALUES (
  'risk_engine',
  'Habilita compute_cycle_risk. Exige decisao explicita: a formula automatica nao substitui Contextual Risk Review (ADR-0003).'
) ON CONFLICT (key) DO NOTHING;
UPDATE public.runtime_gates SET enabled = false WHERE key = 'risk_engine';

CREATE OR REPLACE FUNCTION public.operational_role_allowed(_org uuid, _capability text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL
     AND _org = public.current_org()
     AND EXISTS (
       SELECT 1 FROM public.user_roles ur
       WHERE ur.user_id = auth.uid()
         AND ur.organization_id = _org
         AND (
           (_capability IN ('signal_read','executive_read')
             AND ur.role IN ('owner','admin','manager','viewer'))
           OR (_capability IN ('review_write','action_write')
             AND ur.role IN ('owner','admin','manager'))
         )
     )
$$;
REVOKE ALL ON FUNCTION public.operational_role_allowed(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.operational_role_allowed(uuid,text) TO authenticated;

CREATE TABLE IF NOT EXISTS public.psychosocial_signals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  cycle_id uuid NOT NULL REFERENCES public.cycles(id) ON DELETE RESTRICT,
  instrument_version_id uuid NOT NULL REFERENCES public.instrument_versions(id) ON DELETE RESTRICT,
  dimension_position integer NOT NULL,
  dimension_key text NOT NULL,
  dimension_label text NOT NULL,
  signal_kind text NOT NULL CHECK (signal_kind IN ('dimension_sum_mean','offensive_occurrence')),
  mean_score numeric,
  occurrence_present boolean,
  n_responses integer NOT NULL CHECK (n_responses >= 5),
  source_lock text NOT NULL,
  aggregate_hash text NOT NULL,
  cohort_closed_at timestamptz NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cycle_id, dimension_key),
  CHECK ((signal_kind = 'offensive_occurrence' AND mean_score IS NULL)
      OR (signal_kind = 'dimension_sum_mean' AND occurrence_present IS NULL))
);

ALTER TABLE public.psychosocial_signals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS psychosocial_signals_read ON public.psychosocial_signals;
CREATE POLICY psychosocial_signals_read ON public.psychosocial_signals
  FOR SELECT TO authenticated
  USING (public.operational_role_allowed(organization_id, 'signal_read'));
REVOKE ALL ON TABLE public.psychosocial_signals FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.psychosocial_signals TO authenticated;

CREATE OR REPLACE FUNCTION public.freeze_canonical_cycle_signals(_cycle_id uuid)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  cyc record;
  inserted_count integer;
BEGIN
  SELECT c.id, c.organization_id, c.instrument_version_id, c.status::text AS status,
         c.data_classification, c.updated_at
    INTO cyc
    FROM public.cycles c
   WHERE c.id = _cycle_id
   FOR UPDATE;
  IF NOT FOUND OR NOT public.operational_role_allowed(cyc.organization_id, 'review_write') THEN
    RAISE EXCEPTION 'forbidden_or_not_found';
  END IF;
  IF cyc.data_classification <> 'synthetic' THEN RAISE EXCEPTION 'real_worker_use_blocked'; END IF;
  IF cyc.status NOT IN ('closed','archived') THEN RAISE EXCEPTION 'cycle_must_be_closed'; END IF;
  IF cyc.instrument_version_id <> 'b2000000-0000-4000-8000-000000000002' THEN
    RAISE EXCEPTION 'canonical_instrument_required';
  END IF;

  IF EXISTS (SELECT 1 FROM public.psychosocial_signals WHERE cycle_id = _cycle_id) THEN
    SELECT count(*)::integer INTO inserted_count
      FROM public.psychosocial_signals WHERE cycle_id = _cycle_id;
    RETURN inserted_count;
  END IF;

  INSERT INTO public.psychosocial_signals (
    organization_id, cycle_id, instrument_version_id, dimension_position,
    dimension_key, dimension_label, signal_kind, mean_score, occurrence_present,
    n_responses, source_lock, aggregate_hash, cohort_closed_at, created_by
  )
  SELECT
    cyc.organization_id, cyc.id, cyc.instrument_version_id, a.dimension_position,
    a.dimension_key, a.dimension_label, a.signal_kind, a.mean_score, a.occurrence_present,
    a.n_responses, v.release_hash,
    encode(extensions.digest(concat_ws('|', cyc.id::text, a.dimension_key, a.signal_kind,
      coalesce(a.mean_score::text, ''), coalesce(a.occurrence_present::text, ''),
      a.n_responses::text, v.release_hash), 'sha256'), 'hex'),
    now(), auth.uid()
  FROM public.copsoq_br_short_cycle_aggregate(_cycle_id) a
  JOIN public.instrument_versions v ON v.id = cyc.instrument_version_id;
  GET DIAGNOSTICS inserted_count = ROW_COUNT;
  IF inserted_count <> 23 THEN RAISE EXCEPTION 'aggregate_not_releaseable'; END IF;

  PERFORM public.append_audit_event('psychosocial_signal.frozen','cycles',cyc.id::text,
    jsonb_build_object('signal_count', inserted_count, 'n_responses',
      (SELECT min(n_responses) FROM public.psychosocial_signals WHERE cycle_id=cyc.id),
      'source_lock','6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97'));
  RETURN inserted_count;
END;
$$;
REVOKE ALL ON FUNCTION public.freeze_canonical_cycle_signals(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.freeze_canonical_cycle_signals(uuid) TO authenticated;

-- Raw aggregate is internal after cohort freeze; clients consume immutable signals.
REVOKE EXECUTE ON FUNCTION public.copsoq_br_short_cycle_aggregate(uuid) FROM authenticated;

CREATE TABLE IF NOT EXISTS public.gro_review_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  signal_id uuid NOT NULL REFERENCES public.psychosocial_signals(id) ON DELETE RESTRICT,
  cycle_id uuid NOT NULL REFERENCES public.cycles(id) ON DELETE RESTRICT,
  supersedes_id uuid UNIQUE REFERENCES public.gro_review_versions(id) ON DELETE RESTRICT,
  version integer NOT NULL CHECK (version > 0),
  status text NOT NULL CHECK (status IN
    ('draft','context_required','technical_review','approved','superseded')),
  activity text NOT NULL DEFAULT '',
  work_context text NOT NULL DEFAULT '',
  exposed_group text NOT NULL DEFAULT '',
  frequency text NOT NULL DEFAULT '',
  duration text NOT NULL DEFAULT '',
  exposure text NOT NULL DEFAULT '',
  organizational_context text NOT NULL DEFAULT '',
  existing_controls text NOT NULL DEFAULT '',
  evidence_references jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(evidence_references)='array'),
  probability smallint CHECK (probability BETWEEN 1 AND 5),
  severity smallint CHECK (severity BETWEEN 1 AND 5),
  support_metric smallint GENERATED ALWAYS AS (probability * severity) STORED,
  risk_classification text,
  reviewer_id uuid,
  reviewer_role text,
  decision text,
  rationale text NOT NULL DEFAULT '',
  criteria_version text NOT NULL DEFAULT '1.0.0',
  approved_at timestamptz,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (signal_id, version)
);

CREATE TABLE IF NOT EXISTS public.gro_review_transitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  review_id uuid NOT NULL REFERENCES public.gro_review_versions(id) ON DELETE RESTRICT,
  from_status text,
  to_status text NOT NULL,
  actor_id uuid NOT NULL,
  actor_role text NOT NULL,
  rationale text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.gro_review_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gro_review_transitions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gro_review_read ON public.gro_review_versions;
CREATE POLICY gro_review_read ON public.gro_review_versions FOR SELECT TO authenticated
  USING (public.operational_role_allowed(organization_id,
    CASE WHEN status='approved' THEN 'executive_read' ELSE 'review_write' END));
DROP POLICY IF EXISTS gro_review_transition_read ON public.gro_review_transitions;
CREATE POLICY gro_review_transition_read ON public.gro_review_transitions FOR SELECT TO authenticated
  USING (public.operational_role_allowed(organization_id, 'review_write'));
REVOKE ALL ON TABLE public.gro_review_versions, public.gro_review_transitions
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.gro_review_versions, public.gro_review_transitions TO authenticated;

CREATE OR REPLACE FUNCTION public.start_gro_review(_signal_id uuid, _context jsonb DEFAULT '{}'::jsonb)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE s public.psychosocial_signals%ROWTYPE; new_id uuid;
BEGIN
  SELECT * INTO s FROM public.psychosocial_signals WHERE id=_signal_id;
  IF NOT FOUND OR NOT public.operational_role_allowed(s.organization_id,'review_write') THEN
    RAISE EXCEPTION 'forbidden_or_not_found';
  END IF;
  IF EXISTS (SELECT 1 FROM public.gro_review_versions WHERE signal_id=s.id) THEN
    RAISE EXCEPTION 'review_already_started';
  END IF;
  INSERT INTO public.gro_review_versions (
    organization_id,signal_id,cycle_id,version,status,activity,work_context,exposed_group,
    frequency,duration,exposure,organizational_context,existing_controls,evidence_references,
    created_by
  ) VALUES (
    s.organization_id,s.id,s.cycle_id,1,'draft',coalesce(_context->>'activity',''),
    coalesce(_context->>'work_context',''),coalesce(_context->>'exposed_group',''),
    coalesce(_context->>'frequency',''),coalesce(_context->>'duration',''),
    coalesce(_context->>'exposure',''),coalesce(_context->>'organizational_context',''),
    coalesce(_context->>'existing_controls',''),coalesce(_context->'evidence_references','[]'::jsonb),
    auth.uid()
  ) RETURNING id INTO new_id;
  INSERT INTO public.gro_review_transitions
    (organization_id,review_id,from_status,to_status,actor_id,actor_role,rationale)
  VALUES (s.organization_id,new_id,NULL,'draft',auth.uid(),'initiator','review started');
  PERFORM public.append_audit_event('gro_review.draft','gro_review_versions',new_id::text,
    jsonb_build_object('signal_id',s.id,'version',1));
  RETURN new_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.transition_gro_review(
  _review_id uuid, _expected_version integer, _to_status text,
  _reviewer_role text, _decision text, _rationale text, _context jsonb DEFAULT '{}'::jsonb
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE old public.gro_review_versions%ROWTYPE; new_id uuid; next_version integer;
  p smallint; sev smallint; classification text; refs jsonb;
BEGIN
  SELECT * INTO old FROM public.gro_review_versions WHERE id=_review_id FOR UPDATE;
  IF NOT FOUND OR NOT public.operational_role_allowed(old.organization_id,'review_write') THEN
    RAISE EXCEPTION 'forbidden_or_not_found';
  END IF;
  IF old.version <> _expected_version THEN RAISE EXCEPTION 'stale_version'; END IF;
  IF EXISTS (SELECT 1 FROM public.gro_review_versions WHERE supersedes_id=old.id) THEN
    RAISE EXCEPTION 'version_already_superseded';
  END IF;
  IF NOT ((old.status='draft' AND _to_status='context_required') OR
          (old.status='context_required' AND _to_status='technical_review') OR
          (old.status='technical_review' AND _to_status='approved') OR
          (old.status='approved' AND _to_status='superseded')) THEN
    RAISE EXCEPTION 'invalid_review_transition';
  END IF;
  p := coalesce((_context->>'probability')::smallint,old.probability);
  sev := coalesce((_context->>'severity')::smallint,old.severity);
  classification := coalesce(_context->>'risk_classification',old.risk_classification);
  refs := coalesce(_context->'evidence_references',old.evidence_references);
  IF _to_status IN ('technical_review','approved') AND (
    coalesce(_context->>'activity',old.activity)='' OR coalesce(_context->>'work_context',old.work_context)='' OR
    coalesce(_context->>'exposed_group',old.exposed_group)='' OR coalesce(_context->>'frequency',old.frequency)='' OR
    coalesce(_context->>'duration',old.duration)='' OR coalesce(_context->>'exposure',old.exposure)='' OR
    coalesce(_context->>'existing_controls',old.existing_controls)='') THEN
    RAISE EXCEPTION 'context_incomplete';
  END IF;
  IF _to_status='approved' AND (
    _reviewer_role NOT IN ('sst','psychology','occupational_physician','ergonomist','qualified_professional') OR
    coalesce(_decision,'')='' OR coalesce(_rationale,'')='' OR p NOT BETWEEN 1 AND 5 OR
    sev NOT BETWEEN 1 AND 5 OR coalesce(classification,'')='' OR jsonb_array_length(refs)=0) THEN
    RAISE EXCEPTION 'qualified_human_approval_required';
  END IF;
  next_version := old.version + 1;
  INSERT INTO public.gro_review_versions (
    organization_id,signal_id,cycle_id,supersedes_id,version,status,activity,work_context,
    exposed_group,frequency,duration,exposure,organizational_context,existing_controls,
    evidence_references,probability,severity,risk_classification,reviewer_id,reviewer_role,
    decision,rationale,criteria_version,approved_at,created_by
  ) VALUES (
    old.organization_id,old.signal_id,old.cycle_id,old.id,next_version,_to_status,
    coalesce(_context->>'activity',old.activity),coalesce(_context->>'work_context',old.work_context),
    coalesce(_context->>'exposed_group',old.exposed_group),coalesce(_context->>'frequency',old.frequency),
    coalesce(_context->>'duration',old.duration),coalesce(_context->>'exposure',old.exposure),
    coalesce(_context->>'organizational_context',old.organizational_context),
    coalesce(_context->>'existing_controls',old.existing_controls),refs,p,sev,classification,
    CASE WHEN _to_status='approved' THEN auth.uid() ELSE old.reviewer_id END,
    coalesce(nullif(_reviewer_role,''),old.reviewer_role),coalesce(nullif(_decision,''),old.decision),
    coalesce(nullif(_rationale,''),old.rationale),old.criteria_version,
    CASE WHEN _to_status='approved' THEN now() ELSE old.approved_at END,auth.uid()
  ) RETURNING id INTO new_id;
  INSERT INTO public.gro_review_transitions
    (organization_id,review_id,from_status,to_status,actor_id,actor_role,rationale)
  VALUES (old.organization_id,new_id,old.status,_to_status,auth.uid(),
    coalesce(nullif(_reviewer_role,''),'workflow_actor'),coalesce(_rationale,''));
  PERFORM public.append_audit_event('gro_review.'||_to_status,'gro_review_versions',new_id::text,
    jsonb_build_object('previous_id',old.id,'version',next_version,'decision',_decision));
  RETURN new_id;
END;
$$;
REVOKE ALL ON FUNCTION public.start_gro_review(uuid,jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.transition_gro_review(uuid,integer,text,text,text,text,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_gro_review(uuid,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transition_gro_review(uuid,integer,text,text,text,text,jsonb) TO authenticated;

CREATE TABLE IF NOT EXISTS public.gro_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  approved_review_id uuid NOT NULL REFERENCES public.gro_review_versions(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (btrim(title)<>''),
  description text NOT NULL DEFAULT '',
  control_hierarchy text NOT NULL CHECK (control_hierarchy IN
    ('elimination','substitution','engineering_organizational','administrative','ppe','support')),
  owner_name text NOT NULL CHECK (btrim(owner_name)<>''),
  due_date date NOT NULL,
  resources text NOT NULL CHECK (btrim(resources)<>''),
  effectiveness_criterion text NOT NULL CHECK (btrim(effectiveness_criterion)<>''),
  review_date date NOT NULL,
  status text NOT NULL DEFAULT 'planned' CHECK (status IN
    ('planned','in_progress','implemented','effectiveness_reviewed','closed','blocked')),
  version integer NOT NULL DEFAULT 1,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.gro_action_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  action_id uuid NOT NULL REFERENCES public.gro_actions(id) ON DELETE RESTRICT,
  artifact_kind text NOT NULL CHECK (artifact_kind IN ('document','photo','record','metric','other')),
  reference text NOT NULL CHECK (btrim(reference)<>''),
  description text NOT NULL,
  content_hash text NOT NULL,
  classification text NOT NULL DEFAULT 'supporting_evidence'
    CHECK (classification='supporting_evidence'),
  captured_by uuid NOT NULL,
  captured_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.gro_effectiveness_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  action_id uuid NOT NULL REFERENCES public.gro_actions(id) ON DELETE RESTRICT,
  evidence_id uuid NOT NULL REFERENCES public.gro_action_evidence(id) ON DELETE RESTRICT,
  result text NOT NULL CHECK (result IN ('effective','partial','ineffective')),
  criterion_result text NOT NULL CHECK (btrim(criterion_result)<>''),
  reviewer_id uuid NOT NULL,
  reviewer_role text NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  reviewed_at timestamptz NOT NULL DEFAULT now(),
  next_review_date date
);
CREATE TABLE IF NOT EXISTS public.gro_reassessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  action_id uuid NOT NULL REFERENCES public.gro_actions(id) ON DELETE RESTRICT,
  source_signal_id uuid NOT NULL REFERENCES public.psychosocial_signals(id) ON DELETE RESTRICT,
  reassessment_signal_id uuid REFERENCES public.psychosocial_signals(id) ON DELETE RESTRICT,
  rationale text NOT NULL,
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','measured','reviewed')),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.gro_action_transitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  action_id uuid NOT NULL REFERENCES public.gro_actions(id) ON DELETE RESTRICT,
  from_status text,
  to_status text NOT NULL,
  actor_id uuid NOT NULL,
  expected_version integer NOT NULL,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.gro_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gro_action_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gro_effectiveness_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gro_reassessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gro_action_transitions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gro_actions_read ON public.gro_actions;
CREATE POLICY gro_actions_read ON public.gro_actions FOR SELECT TO authenticated
  USING (public.operational_role_allowed(organization_id,'executive_read'));
DROP POLICY IF EXISTS gro_evidence_read ON public.gro_action_evidence;
CREATE POLICY gro_evidence_read ON public.gro_action_evidence FOR SELECT TO authenticated
  USING (public.operational_role_allowed(organization_id,'action_write'));
DROP POLICY IF EXISTS gro_effectiveness_read ON public.gro_effectiveness_reviews;
CREATE POLICY gro_effectiveness_read ON public.gro_effectiveness_reviews FOR SELECT TO authenticated
  USING (public.operational_role_allowed(organization_id,'executive_read'));
DROP POLICY IF EXISTS gro_reassessments_read ON public.gro_reassessments;
CREATE POLICY gro_reassessments_read ON public.gro_reassessments FOR SELECT TO authenticated
  USING (public.operational_role_allowed(organization_id,'executive_read'));
DROP POLICY IF EXISTS gro_action_transitions_read ON public.gro_action_transitions;
CREATE POLICY gro_action_transitions_read ON public.gro_action_transitions FOR SELECT TO authenticated
  USING (public.operational_role_allowed(organization_id,'action_write'));
REVOKE ALL ON TABLE public.gro_actions, public.gro_action_evidence,
  public.gro_effectiveness_reviews, public.gro_reassessments, public.gro_action_transitions
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.gro_actions, public.gro_action_evidence,
  public.gro_effectiveness_reviews, public.gro_reassessments, public.gro_action_transitions
  TO authenticated;

CREATE OR REPLACE FUNCTION public.create_gro_action(
  _approved_review_id uuid, _title text, _description text, _control_hierarchy text,
  _owner_name text, _due_date date, _resources text, _effectiveness_criterion text,
  _review_date date
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.gro_review_versions%ROWTYPE; new_id uuid;
BEGIN
  SELECT * INTO r FROM public.gro_review_versions WHERE id=_approved_review_id;
  IF NOT FOUND OR r.status<>'approved' OR
     EXISTS (SELECT 1 FROM public.gro_review_versions child WHERE child.supersedes_id=r.id) OR
     NOT public.operational_role_allowed(r.organization_id,'action_write') THEN
    RAISE EXCEPTION 'approved_human_review_required';
  END IF;
  INSERT INTO public.gro_actions
    (organization_id,approved_review_id,title,description,control_hierarchy,owner_name,
     due_date,resources,effectiveness_criterion,review_date,created_by)
  VALUES (r.organization_id,r.id,_title,coalesce(_description,''),_control_hierarchy,_owner_name,
    _due_date,_resources,_effectiveness_criterion,_review_date,auth.uid()) RETURNING id INTO new_id;
  INSERT INTO public.gro_action_transitions
    (organization_id,action_id,from_status,to_status,actor_id,expected_version,notes)
  VALUES (r.organization_id,new_id,NULL,'planned',auth.uid(),0,'action created');
  PERFORM public.append_audit_event('gro_action.planned','gro_actions',new_id::text,
    jsonb_build_object('review_id',r.id,'hierarchy',_control_hierarchy,'due_date',_due_date));
  RETURN new_id;
END $$;

CREATE OR REPLACE FUNCTION public.add_gro_action_evidence(
  _action_id uuid, _artifact_kind text, _reference text, _description text, _content_hash text
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.gro_actions%ROWTYPE; new_id uuid;
BEGIN
  SELECT * INTO a FROM public.gro_actions WHERE id=_action_id;
  IF NOT FOUND OR NOT public.operational_role_allowed(a.organization_id,'action_write') THEN
    RAISE EXCEPTION 'forbidden_or_not_found';
  END IF;
  INSERT INTO public.gro_action_evidence
    (organization_id,action_id,artifact_kind,reference,description,content_hash,captured_by)
  VALUES (a.organization_id,a.id,_artifact_kind,_reference,_description,_content_hash,auth.uid())
  RETURNING id INTO new_id;
  PERFORM public.append_audit_event('gro_action.evidence_added','gro_action_evidence',new_id::text,
    jsonb_build_object('action_id',a.id,'artifact_kind',_artifact_kind,'content_hash',_content_hash));
  RETURN new_id;
END $$;

CREATE OR REPLACE FUNCTION public.review_gro_action_effectiveness(
  _action_id uuid, _evidence_id uuid, _result text, _criterion_result text,
  _reviewer_role text, _next_review_date date DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.gro_actions%ROWTYPE; new_id uuid;
BEGIN
  SELECT * INTO a FROM public.gro_actions WHERE id=_action_id;
  IF NOT FOUND OR NOT public.operational_role_allowed(a.organization_id,'action_write') THEN
    RAISE EXCEPTION 'forbidden_or_not_found';
  END IF;
  IF a.status <> 'implemented' THEN RAISE EXCEPTION 'implementation_required'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.gro_action_evidence e
    WHERE e.id=_evidence_id AND e.action_id=a.id AND e.organization_id=a.organization_id) THEN
    RAISE EXCEPTION 'implementation_evidence_required';
  END IF;
  INSERT INTO public.gro_effectiveness_reviews
    (organization_id,action_id,evidence_id,result,criterion_result,reviewer_id,reviewer_role,version,next_review_date)
  VALUES (a.organization_id,a.id,_evidence_id,_result,_criterion_result,auth.uid(),_reviewer_role,
    (SELECT coalesce(max(version),0)+1 FROM public.gro_effectiveness_reviews WHERE action_id=a.id),
    _next_review_date) RETURNING id INTO new_id;
  PERFORM public.append_audit_event('gro_action.effectiveness_recorded','gro_effectiveness_reviews',
    new_id::text,jsonb_build_object('action_id',a.id,'result',_result));
  RETURN new_id;
END $$;

CREATE OR REPLACE FUNCTION public.transition_gro_action(
  _action_id uuid, _expected_version integer, _to_status text, _notes text DEFAULT ''
) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.gro_actions%ROWTYPE; next_version integer; latest_result text;
BEGIN
  SELECT * INTO a FROM public.gro_actions WHERE id=_action_id FOR UPDATE;
  IF NOT FOUND OR NOT public.operational_role_allowed(a.organization_id,'action_write') THEN
    RAISE EXCEPTION 'forbidden_or_not_found';
  END IF;
  IF a.version<>_expected_version THEN RAISE EXCEPTION 'stale_version'; END IF;
  IF NOT ((a.status='planned' AND _to_status IN ('in_progress','blocked')) OR
          (a.status='blocked' AND _to_status='in_progress') OR
          (a.status='in_progress' AND _to_status IN ('implemented','blocked')) OR
          (a.status='implemented' AND _to_status='effectiveness_reviewed') OR
          (a.status='effectiveness_reviewed' AND _to_status IN ('closed','in_progress'))) THEN
    RAISE EXCEPTION 'invalid_action_transition';
  END IF;
  IF _to_status='implemented' AND NOT EXISTS
    (SELECT 1 FROM public.gro_action_evidence e WHERE e.action_id=a.id) THEN
    RAISE EXCEPTION 'implementation_evidence_required';
  END IF;
  IF _to_status IN ('effectiveness_reviewed','closed') THEN
    SELECT er.result INTO latest_result FROM public.gro_effectiveness_reviews er
      WHERE er.action_id=a.id ORDER BY er.version DESC LIMIT 1;
    IF latest_result IS NULL THEN RAISE EXCEPTION 'effectiveness_review_required'; END IF;
    IF _to_status='closed' AND latest_result<>'effective' THEN
      RAISE EXCEPTION 'effective_result_required_to_close';
    END IF;
  END IF;
  next_version:=a.version+1;
  UPDATE public.gro_actions SET status=_to_status,version=next_version,updated_at=now() WHERE id=a.id;
  INSERT INTO public.gro_action_transitions
    (organization_id,action_id,from_status,to_status,actor_id,expected_version,notes)
  VALUES (a.organization_id,a.id,a.status,_to_status,auth.uid(),_expected_version,coalesce(_notes,''));
  PERFORM public.append_audit_event('gro_action.'||_to_status,'gro_actions',a.id::text,
    jsonb_build_object('from',a.status,'version',next_version,'notes',coalesce(_notes,'')));
  RETURN next_version;
END $$;

CREATE OR REPLACE FUNCTION public.plan_gro_reassessment(
  _action_id uuid, _reassessment_signal_id uuid, _rationale text
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.gro_actions%ROWTYPE; source_signal uuid; target_org uuid; new_id uuid;
BEGIN
  SELECT * INTO a FROM public.gro_actions WHERE id=_action_id;
  IF NOT FOUND OR a.status<>'closed' OR
     NOT public.operational_role_allowed(a.organization_id,'action_write') THEN
    RAISE EXCEPTION 'closed_effective_action_required';
  END IF;
  SELECT rv.signal_id INTO source_signal FROM public.gro_review_versions rv
    WHERE rv.id=a.approved_review_id;
  IF _reassessment_signal_id IS NOT NULL THEN
    SELECT organization_id INTO target_org FROM public.psychosocial_signals
      WHERE id=_reassessment_signal_id;
    IF target_org IS DISTINCT FROM a.organization_id THEN RAISE EXCEPTION 'tenant_mismatch'; END IF;
  END IF;
  INSERT INTO public.gro_reassessments
    (organization_id,action_id,source_signal_id,reassessment_signal_id,rationale,status,created_by)
  VALUES (a.organization_id,a.id,source_signal,_reassessment_signal_id,_rationale,
    CASE WHEN _reassessment_signal_id IS NULL THEN 'planned' ELSE 'measured' END,auth.uid())
  RETURNING id INTO new_id;
  PERFORM public.append_audit_event('gro_reassessment.planned','gro_reassessments',new_id::text,
    jsonb_build_object('action_id',a.id,'reassessment_signal_id',_reassessment_signal_id));
  RETURN new_id;
END $$;

REVOKE ALL ON FUNCTION public.create_gro_action(uuid,text,text,text,text,date,text,text,date) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.add_gro_action_evidence(uuid,text,text,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.review_gro_action_effectiveness(uuid,uuid,text,text,text,date) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.transition_gro_action(uuid,integer,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.plan_gro_reassessment(uuid,uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_gro_action(uuid,text,text,text,text,date,text,text,date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_gro_action_evidence(uuid,text,text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.review_gro_action_effectiveness(uuid,uuid,text,text,text,date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transition_gro_action(uuid,integer,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.plan_gro_reassessment(uuid,uuid,text) TO authenticated;

CREATE OR REPLACE VIEW public.gro_evidence_lineage
WITH (security_invoker=true) AS
SELECT
  s.organization_id, s.cycle_id, s.id AS signal_id, s.aggregate_hash,
  rv.id AS review_id, rv.version AS review_version, rv.status AS review_status,
  rv.risk_classification, rv.approved_at,
  a.id AS action_id, a.status AS action_status, a.control_hierarchy,
  e.id AS evidence_id, e.content_hash AS evidence_hash,
  er.id AS effectiveness_review_id, er.result AS effectiveness_result,
  ra.id AS reassessment_id, ra.reassessment_signal_id
FROM public.psychosocial_signals s
LEFT JOIN public.gro_review_versions rv ON rv.signal_id=s.id
LEFT JOIN public.gro_actions a ON a.approved_review_id=rv.id
LEFT JOIN public.gro_action_evidence e ON e.action_id=a.id
LEFT JOIN public.gro_effectiveness_reviews er ON er.action_id=a.id
LEFT JOIN public.gro_reassessments ra ON ra.action_id=a.id;
REVOKE ALL ON public.gro_evidence_lineage FROM PUBLIC,anon;
GRANT SELECT ON public.gro_evidence_lineage TO authenticated;

CREATE OR REPLACE FUNCTION public.operational_health()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT jsonb_build_object(
    'status','ok',
    'risk_engine',coalesce((SELECT enabled FROM public.runtime_gates WHERE key='risk_engine'),false),
    'canonical_source_lock',(SELECT release_hash FROM public.instrument_versions
      WHERE id='b2000000-0000-4000-8000-000000000002'),
    'real_worker_responses',(SELECT count(*) FROM public.responses r JOIN public.cycles c ON c.id=r.cycle_id
      WHERE c.data_classification='real_worker' OR r.collection_context='real_worker'),
    'timestamp',date_trunc('minute',now())
  )
  WHERE auth.uid() IS NOT NULL
$$;
REVOKE ALL ON FUNCTION public.operational_health() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.operational_health() TO authenticated;

-- Client roles never mutate operational chain tables directly.
REVOKE INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER
  ON public.psychosocial_signals,public.gro_review_versions,public.gro_review_transitions,
     public.gro_actions,public.gro_action_evidence,public.gro_effectiveness_reviews,
     public.gro_reassessments,public.gro_action_transitions
  FROM anon,authenticated;
-- Public respondents use only SECURITY DEFINER invitation/submission RPCs.
REVOKE ALL PRIVILEGES ON TABLE public.invitations FROM anon;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL PRIVILEGES ON TABLES FROM anon,authenticated;

-- ── POSTCONDITION CHECKS ─────────────────────────────────────────────────────
DO $$
DECLARE
  v_risk_engine boolean;
BEGIN
  IF to_regclass('public.psychosocial_signals') IS NULL THEN
    RAISE EXCEPTION 'orc2_bridge_03_postcondition_failed: psychosocial_signals still missing';
  END IF;
  IF to_regclass('public.gro_actions') IS NULL THEN
    RAISE EXCEPTION 'orc2_bridge_03_postcondition_failed: gro_actions still missing';
  END IF;
  IF to_regprocedure('public.freeze_canonical_cycle_signals(uuid)') IS NULL THEN
    RAISE EXCEPTION 'orc2_bridge_03_postcondition_failed: freeze_canonical_cycle_signals missing';
  END IF;

  SELECT enabled INTO v_risk_engine FROM public.runtime_gates WHERE key = 'risk_engine';
  IF v_risk_engine IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'orc2_bridge_03_postcondition_failed: risk_engine is not false';
  END IF;

  IF has_table_privilege('anon', 'public.psychosocial_signals', 'SELECT') THEN
    RAISE EXCEPTION 'orc2_bridge_03_postcondition_failed: anon can read psychosocial_signals';
  END IF;
  IF has_table_privilege('authenticated', 'public.psychosocial_signals', 'INSERT') THEN
    RAISE EXCEPTION 'orc2_bridge_03_postcondition_failed: authenticated has direct INSERT on psychosocial_signals';
  END IF;
END $$;

COMMIT;
