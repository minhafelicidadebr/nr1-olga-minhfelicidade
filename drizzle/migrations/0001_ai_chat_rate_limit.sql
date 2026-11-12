CREATE TABLE IF NOT EXISTS public.ai_chat_rate_limits (
  scope text NOT NULL CHECK (scope IN ('visitor', 'ip', 'global')),
  key_hash text NOT NULL,
  window_start timestamptz NOT NULL DEFAULT now(),
  request_count integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (scope, key_hash)
);
ALTER TABLE public.ai_chat_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ai_chat_rate_limits FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.ai_chat_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.check_and_increment_ai_rate_limit(
  _scope text, _key text, _limit integer, _window_seconds integer
) RETURNS TABLE (allowed boolean, retry_after_seconds integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_key_hash text;
  v_row record;
  v_now timestamptz := clock_timestamp();
  v_elapsed numeric;
BEGIN
  IF _scope NOT IN ('visitor','ip','global') THEN RAISE EXCEPTION 'invalid_scope'; END IF;
  IF _key IS NULL OR btrim(_key) = '' THEN RAISE EXCEPTION 'key_required'; END IF;
  IF _limit IS NULL OR _limit < 1 THEN RAISE EXCEPTION 'invalid_limit'; END IF;
  IF _window_seconds IS NULL OR _window_seconds < 1 THEN RAISE EXCEPTION 'invalid_window'; END IF;
  v_key_hash := encode(extensions.digest(_scope || ':' || _key, 'sha256'), 'hex');
  INSERT INTO public.ai_chat_rate_limits (scope, key_hash, window_start, request_count, updated_at)
  VALUES (_scope, v_key_hash, v_now, 0, v_now) ON CONFLICT (scope, key_hash) DO NOTHING;
  SELECT * INTO v_row FROM public.ai_chat_rate_limits WHERE scope=_scope AND key_hash=v_key_hash FOR UPDATE;
  v_elapsed := extract(epoch FROM (v_now - v_row.window_start));
  IF v_elapsed >= _window_seconds THEN
    UPDATE public.ai_chat_rate_limits SET window_start=v_now, request_count=1, updated_at=v_now
     WHERE scope=_scope AND key_hash=v_key_hash;
    RETURN QUERY SELECT true, 0; RETURN;
  END IF;
  IF v_row.request_count >= _limit THEN
    RETURN QUERY SELECT false, ceil(_window_seconds - v_elapsed)::integer; RETURN;
  END IF;
  UPDATE public.ai_chat_rate_limits SET request_count=request_count+1, updated_at=v_now
   WHERE scope=_scope AND key_hash=v_key_hash;
  IF random() < 0.01 THEN
    DELETE FROM public.ai_chat_rate_limits WHERE updated_at < v_now - interval '1 hour';
  END IF;
  RETURN QUERY SELECT true, 0;
END;
$$;
REVOKE ALL ON FUNCTION public.check_and_increment_ai_rate_limit(text,text,integer,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_and_increment_ai_rate_limit(text,text,integer,integer) TO service_role;