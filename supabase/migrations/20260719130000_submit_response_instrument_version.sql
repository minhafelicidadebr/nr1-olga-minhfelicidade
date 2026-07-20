-- ============================================================================
-- ONDA 1 (fecho) — submit_response RESOLVE WHITELIST GOVERNADA COM FALLBACK LEGADO
-- ----------------------------------------------------------------------------
-- Ref.: .kiro/specs/copsoq-instrumento-canonico/design.md — Requirements 7.3, 7.4.
--
-- Propósito (Requirements 7.3/7.4): quando um ciclo está vinculado a uma
-- versão governada do Instrument Registry (`cycles.instrument_version_id IS
-- NOT NULL`), `submit_response` passa a resolver a whitelist de chaves do
-- payload a partir de `public.instrument_version_item_ids(...)` — e não mais
-- do enum hardcoded — e a exigir que `public.instrument_version_status(...)`
-- seja `'production_approved'` no momento da submissão, rejeitando com
-- `instrument_not_approved` caso a versão vinculada tenha sido retirada (ou
-- nunca tenha sido aprovada) após a abertura do ciclo.
--
-- NÃO REGRESSÃO (crítico): para QUALQUER ciclo com
-- `instrument_version_id IS NULL` — que é o estado de TODOS os ciclos
-- existentes hoje, já que a coluna é aditiva e nullable (migration
-- `20260719110000_cycle_instrument_version_binding.sql`) — o comportamento
-- desta função é EXATAMENTE o mesmo de antes desta migration: mesmo advisory
-- lock, mesmas validações de invitation, mesmo rate limit, mesma validação
-- estrutural de payload, mesma resolução de `allowed_keys` via enum
-- `cycle_instrument` + arrays hardcoded (`demo_keys`/`srq_keys`), mesma
-- validação de valor (0/1 para SRQ-20, 0..100 para os demais) e mesmo
-- INSERT/UPDATE finais. Nenhuma linha do caminho legado (bloco `ELSE`
-- abaixo) foi alterada em relação à definição anterior desta função.
--
-- Limitação pragmática (documentada, não resolvida nesta task): no caminho
-- GOVERNADO (instrument_version_id presente), a validação de FAIXA de valor
-- por chave permanece fixa em 0..100 — a mesma faixa usada hoje pelo
-- manifesto de demonstração não-SRQ. O Requirement 7.3 define apenas a
-- resolução da whitelist de IDs de item a partir do manifesto governado, não
-- a faixa/escala de valor por versão. Generalizar a faixa por versão exigiria
-- que o manifesto trouxesse essa informação de forma consultável pelo banco
-- (hoje ela só existe em `instrument_scales`/`registry.ts`, não é lida por
-- esta função). Até que isso exista, manter 0..100 aqui é a opção mais
-- simples e conservadora, e é reavaliada quando um instrumento governado com
-- escala diferente precisar aceitar respostas reais.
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
  -- Whitelist do instrumento de demonstração (16 dimensões) — Onda 1.
  -- Usada apenas no caminho legado (instrument_version_id IS NULL).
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
  v_status public.instrument_status;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(_token));

  SELECT * INTO inv FROM public.invitations WHERE token = _token FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'invalid_token'; END IF;
  IF inv.expires_at IS NOT NULL AND inv.expires_at < now() THEN RAISE EXCEPTION 'expired'; END IF;
  IF inv.uses >= inv.max_uses THEN RAISE EXCEPTION 'exhausted'; END IF;

  SELECT id, instrument, instrument_version_id INTO cyc FROM public.cycles WHERE id = inv.cycle_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'cycle_not_found'; END IF;

  IF cyc.instrument_version_id IS NOT NULL THEN
    -- Caminho GOVERNADO (Requirements 7.3, 7.4): whitelist resolvida a
    -- partir do Instrument Registry, com gate de status vigente.
    is_srq := false;
    v_status := public.instrument_version_status(cyc.instrument_version_id);
    IF v_status IS DISTINCT FROM 'production_approved' THEN
      RAISE EXCEPTION 'instrument_not_approved: versao vinculada ao ciclo nao esta aprovada para producao';
    END IF;
    allowed_keys := public.instrument_version_item_ids(cyc.instrument_version_id);
  ELSE
    -- Caminho LEGADO — idêntico ao comportamento anterior a esta migration.
    is_srq := (cyc.instrument::text = 'srq20');
    allowed_keys := CASE WHEN is_srq THEN srq_keys ELSE demo_keys END;
  END IF;

  -- Rate limit por janela deslizante.
  IF inv.rl_window_start IS NULL OR inv.rl_window_start < now() - rl_window THEN
    UPDATE public.invitations SET rl_window_start = now(), rl_count = 1 WHERE id = inv.id;
  ELSIF inv.rl_count >= rl_limit THEN
    RAISE EXCEPTION 'rate_limited';
  ELSE
    UPDATE public.invitations SET rl_count = rl_count + 1 WHERE id = inv.id;
  END IF;

  -- Validação estrutural de payload.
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

  -- Whitelist de chaves + validação de valor por instrumento.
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
