-- ============================================================================
-- WHITELIST DE PAYLOAD POR INSTRUMENTO + AGGREGATE RPC
-- ============================================================================

CREATE OR REPLACE FUNCTION public.submit_response(_token text, _answers jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inv record;
  cyc record;
  new_id uuid;
  kv record;
  n_keys integer;
  rl_limit constant integer := 30;
  rl_window constant interval := '1 minute';
  demo_keys constant text[] := ARRAY[
    'demandas_quantitativas','demandas_emocionais','ritmo_de_trabalho',
    'influencia_no_trabalho','possibilidade_de_desenvolvimento','significado_do_trabalho',
    'previsibilidade','reconhecimento','clareza_de_papel','apoio_social_colegas',
    'apoio_social_superiores','qualidade_lideranca','justica_e_respeito',
    'confianca_vertical','conflito_trabalho_familia','assedio_e_violencia'
  ];
  srq_keys constant text[] := ARRAY[
    'srq_1','srq_2','srq_3','srq_4','srq_5','srq_6','srq_7','srq_8','srq_9','srq_10',
    'srq_11','srq_12','srq_13','srq_14','srq_15','srq_16','srq_17','srq_18','srq_19','srq_20'
  ];
  allowed_keys text[];
  is_srq boolean;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(_token));

  SELECT * INTO inv FROM public.invitations WHERE token = _token FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'invalid_token'; END IF;
  IF inv.expires_at IS NOT NULL AND inv.expires_at < now() THEN RAISE EXCEPTION 'expired'; END IF;
  IF inv.uses >= inv.max_uses THEN RAISE EXCEPTION 'exhausted'; END IF;

  SELECT id, instrument INTO cyc FROM public.cycles WHERE id = inv.cycle_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'cycle_not_found'; END IF;
  is_srq := (cyc.instrument::text = 'srq20');
  allowed_keys := CASE WHEN is_srq THEN srq_keys ELSE demo_keys END;

  IF inv.rl_window_start IS NULL OR inv.rl_window_start < now() - rl_window THEN
    UPDATE public.invitations SET rl_window_start = now(), rl_count = 1 WHERE id = inv.id;
  ELSIF inv.rl_count >= rl_limit THEN
    RAISE EXCEPTION 'rate_limited';
  ELSE
    UPDATE public.invitations SET rl_count = rl_count + 1 WHERE id = inv.id;
  END IF;

  IF _answers IS NULL OR jsonb_typeof(_answers) <> 'object' THEN
    RAISE EXCEPTION 'invalid_payload: answers deve ser um objeto';
  END IF;
  SELECT count(*) INTO n_keys FROM jsonb_object_keys(_answers);
  IF n_keys < 1 OR n_keys > 200 THEN
    RAISE EXCEPTION 'invalid_payload: numero de itens fora do limite (1..200)';
  END IF;
  IF pg_column_size(_answers) > 16384 THEN
    RAISE EXCEPTION 'invalid_payload: tamanho excede 16KB';
  END IF;

  FOR kv IN SELECT key, value FROM jsonb_each(_answers) LOOP
    IF NOT (kv.key = ANY (allowed_keys)) THEN
      RAISE EXCEPTION 'invalid_payload: item "%" nao pertence ao instrumento do ciclo', kv.key;
    END IF;
    IF jsonb_typeof(kv.value) <> 'number' THEN
      RAISE EXCEPTION 'invalid_payload: valor nao numerico em "%"', kv.key;
    END IF;
    IF is_srq THEN
      IF (kv.value)::numeric NOT IN (0,1) THEN
        RAISE EXCEPTION 'invalid_payload: SRQ-20 aceita apenas 0 ou 1 em "%"', kv.key;
      END IF;
    ELSE
      IF (kv.value)::numeric < 0 OR (kv.value)::numeric > 100 THEN
        RAISE EXCEPTION 'invalid_payload: valor fora de 0..100 em "%"', kv.key;
      END IF;
    END IF;
  END LOOP;

  INSERT INTO public.responses (cycle_id, unit_id, answers)
  VALUES (inv.cycle_id, inv.unit_id, _answers)
  RETURNING id INTO new_id;

  UPDATE public.invitations SET uses = uses + 1 WHERE id = inv.id;
  RETURN new_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_response(text, jsonb) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.dashboard_response_count()
RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT count(*)::int
  FROM public.responses r
  JOIN public.cycles c ON c.id = r.cycle_id
  WHERE c.organization_id = current_org();
$$;

GRANT EXECUTE ON FUNCTION public.dashboard_response_count() TO authenticated;

CREATE OR REPLACE FUNCTION public.cycle_response_counts()
RETURNS TABLE (cycle_id uuid, n_responses integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT r.cycle_id, count(*)::int
  FROM public.responses r
  JOIN public.cycles c ON c.id = r.cycle_id
  WHERE c.organization_id = current_org()
  GROUP BY r.cycle_id;
$$;

GRANT EXECUTE ON FUNCTION public.cycle_response_counts() TO authenticated;