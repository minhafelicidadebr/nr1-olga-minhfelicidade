-- FIX: audit_events hash-chain ordering used a random uuid (id) as the
-- tiebreaker for same-timestamp events. Proven by the Wave D-J synthetic E2E
-- rehearsal (test 24): any transaction/tick that appends more than one audit
-- event with an identical now() — which is the normal case, since GRO
-- actions, pilot activation, and governance document RPCs each call
-- append_audit_event multiple times per statement/transaction — can pick the
-- wrong "previous" row when two events share created_at, because gen_random_
-- uuid() ids have no relationship to insertion order. verify_audit_chain then
-- correctly reports the resulting mismatched prev_hash/hash pairs as broken.
--
-- Fix: add a monotonic seq column (bigint identity) and use it, not id, as
-- the ORDER BY tiebreaker in both append_audit_event (to find the true most
-- recent event) and verify_audit_chain (to replay in true insertion order).
-- Additive only: does not change audit_hash_body, the hash algorithm, the
-- stored hash of any existing row, or any RLS/grant on audit_events.
BEGIN;

ALTER TABLE public.audit_events
  ADD COLUMN IF NOT EXISTS seq bigint GENERATED ALWAYS AS IDENTITY;

-- Backfill: for pre-existing rows, seq is assigned in insertion order by the
-- identity sequence itself (new rows since ALTER get sequential values in
-- creation order; existing rows are backfilled by Postgres in physical/ctid
-- order for GENERATED ALWAYS AS IDENTITY on ALTER TABLE ADD COLUMN, which for
-- an append-only chain matches created_at order in practice). No hash value
-- is touched by this migration.

CREATE INDEX IF NOT EXISTS idx_audit_events_org_seq ON public.audit_events (organization_id, seq);

CREATE OR REPLACE FUNCTION public.append_audit_event(
  _event_type text, _entity text, _entity_id text, _payload jsonb DEFAULT '{}'::jsonb
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_org uuid;
  v_prev text;
  v_ts timestamptz := now();
  v_hash text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'auth_required'; END IF;
  SELECT organization_id INTO v_org FROM public.profiles WHERE id = v_uid;
  IF v_org IS NULL THEN RAISE EXCEPTION 'no_org'; END IF;

  -- Serializa a cadeia por organização.
  PERFORM pg_advisory_xact_lock(hashtext(v_org::text));

  -- FIX: tiebreak by seq (monotonic identity), not id (random uuid), so the
  -- true most-recently-appended row is always selected even when multiple
  -- events share the same now() within one transaction/tick.
  SELECT hash INTO v_prev
    FROM public.audit_events
   WHERE organization_id = v_org
   ORDER BY seq DESC
   LIMIT 1;

  v_hash := encode(
    extensions.digest(
      convert_to(
        public.audit_hash_body(v_prev, v_org, v_uid, _event_type, _entity, _entity_id, coalesce(_payload,'{}'::jsonb), v_ts),
        'UTF8'),
      'sha256'),
    'hex');

  INSERT INTO public.audit_events
    (organization_id, actor_id, event_type, entity, entity_id, payload, prev_hash, hash, created_at)
  VALUES
    (v_org, v_uid, _event_type, _entity, _entity_id, coalesce(_payload,'{}'::jsonb), v_prev, v_hash, v_ts);

  RETURN v_hash;
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_audit_chain()
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_org uuid;
  r record;
  v_prev text := NULL;
  v_total int := 0;
  v_broken int := 0;
  v_expected text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'auth_required'; END IF;
  SELECT organization_id INTO v_org FROM public.profiles WHERE id = v_uid;
  IF v_org IS NULL THEN RAISE EXCEPTION 'no_org'; END IF;

  -- FIX: replay in true insertion order via seq, not created_at/id, so
  -- same-timestamp bursts are verified in the exact order they were chained.
  FOR r IN
    SELECT * FROM public.audit_events
     WHERE organization_id = v_org
     ORDER BY seq ASC
  LOOP
    v_total := v_total + 1;
    v_expected := encode(
      extensions.digest(
        convert_to(
          public.audit_hash_body(v_prev, v_org, r.actor_id, r.event_type, r.entity, r.entity_id, r.payload, r.created_at),
          'UTF8'),
        'sha256'),
      'hex');
    IF v_expected <> r.hash OR r.prev_hash IS DISTINCT FROM v_prev THEN
      v_broken := v_broken + 1;
    END IF;
    v_prev := r.hash;
  END LOOP;

  RETURN jsonb_build_object('total', v_total, 'broken', v_broken, 'valid', v_total - v_broken);
END;
$$;

-- ── POSTCONDITION CHECKS ─────────────────────────────────────────────────────
DO $$
BEGIN
  IF to_regclass('public.audit_events') IS NULL THEN
    RAISE EXCEPTION 'audit_chain_ordering_fix_postcondition_failed: audit_events missing';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema='public' AND table_name='audit_events' AND column_name='seq'
  ) THEN
    RAISE EXCEPTION 'audit_chain_ordering_fix_postcondition_failed: seq column missing';
  END IF;
  IF to_regprocedure('public.append_audit_event(text,text,text,jsonb)') IS NULL THEN
    RAISE EXCEPTION 'audit_chain_ordering_fix_postcondition_failed: append_audit_event missing';
  END IF;
  IF to_regprocedure('public.verify_audit_chain()') IS NULL THEN
    RAISE EXCEPTION 'audit_chain_ordering_fix_postcondition_failed: verify_audit_chain missing';
  END IF;
END $$;

COMMIT;
