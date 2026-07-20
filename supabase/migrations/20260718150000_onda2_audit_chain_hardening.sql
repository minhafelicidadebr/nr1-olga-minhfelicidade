-- ============================================================================
-- ONDA 2 — AUDIT LOG CONFIÁVEL (hash-chain endurecido)
-- ----------------------------------------------------------------------------
-- Corrige as fraturas EVD-C-026/027 e §6.6:
--   * hash calculado no banco, na MESMA transação, usando o created_at persistido
--     (elimina o descasamento app-timestamp vs db-timestamp);
--   * advisory lock por organização (evita forks concorrentes na cadeia);
--   * insert direto proibido para usuários comuns (append só via função);
--   * verificação independente server-side.
-- ============================================================================

-- ── Proibir insert direto; leitura permanece por organização ────────────────
DROP POLICY IF EXISTS "org members insert audit" ON public.audit_events;
REVOKE INSERT ON public.audit_events FROM authenticated;

-- ── Corpo canônico do hash (determinístico, usado por append e verify) ──────
CREATE OR REPLACE FUNCTION public.audit_hash_body(
  _prev text, _org uuid, _actor uuid, _event_type text, _entity text,
  _entity_id text, _payload jsonb, _ts timestamptz
) RETURNS text
LANGUAGE sql IMMUTABLE
AS $$
  SELECT concat_ws('|',
    coalesce(_prev, ''),
    _org::text,
    coalesce(_actor::text, ''),
    _event_type,
    _entity,
    coalesce(_entity_id, ''),
    _payload::text,  -- jsonb::text é normalizado e estável
    to_char(_ts AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  );
$$;

-- ── Append: única forma de gravar eventos ───────────────────────────────────
CREATE OR REPLACE FUNCTION public.append_audit_event(
  _event_type text, _entity text, _entity_id text, _payload jsonb DEFAULT '{}'::jsonb
) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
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

  SELECT hash INTO v_prev
    FROM public.audit_events
   WHERE organization_id = v_org
   ORDER BY created_at DESC, id DESC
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

GRANT EXECUTE ON FUNCTION public.append_audit_event(text, text, text, jsonb) TO authenticated;

-- ── Verificação independente da cadeia ──────────────────────────────────────
CREATE OR REPLACE FUNCTION public.verify_audit_chain()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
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

  FOR r IN
    SELECT * FROM public.audit_events
     WHERE organization_id = v_org
     ORDER BY created_at ASC, id ASC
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

GRANT EXECUTE ON FUNCTION public.verify_audit_chain() TO authenticated;
