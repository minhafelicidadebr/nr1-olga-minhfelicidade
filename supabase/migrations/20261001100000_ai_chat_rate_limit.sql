-- AI_CHAT_RATE_LIMIT — distributed, transactional rate limiting for the
-- public, unauthenticated AI chat endpoint
-- ============================================================================
-- CONTEXT (PR #33 review finding): the public "Sra. EstratégIA" chat route
-- (src/routes/api/public/estrategia-chat.ts) runs on Cloudflare Workers.
-- Multiple Worker instances/isolates do not share in-process memory, so the
-- in-process sliding-window limiter introduced earlier in this same PR
-- (src/lib/rate-limit.server.ts) does not actually bound aggregate traffic
-- across a distributed deployment — each isolate has its own independent
-- counter. That limiter is removed by this same change in favor of the
-- control below.
--
-- WHY A DB-BACKED RPC AND NOT A CLOUDFLARE RATE LIMITING BINDING: a Cloudflare
-- Rate Limiting binding must be provisioned on the real Cloudflare account
-- (and declared in wrangler.jsonc) before it exists at all — that is an
-- external, account-level configuration change outside this repository, and
-- this wave is explicitly restricted to NOT deploy and NOT touch anything
-- that only takes effect via a real deployment. A transactional Postgres RPC,
-- by contrast, is fully testable against the same local/ephemeral database
-- this project's CI already stands up (`supabase start` + `db reset --local`
-- + pgTAP), requires no external provisioning, and mirrors a pattern already
-- proven in this codebase (`invitations.rl_window_start`/`rl_count`, used by
-- `submit_response`). This migration is created and exercised ONLY against
-- CI's local/ephemeral database — it is not applied to any public/production
-- database by this change (see docs/P1_MIGRATION_SAFETY_CONFIRMATION.md for
-- why no automation in this repo could do that even if intended).
--
-- DESIGN:
--   - public.ai_chat_rate_limits: one row per (scope, key), where scope is
--     'visitor' or 'ip'. Atomic check-and-increment happens inside a single
--     SQL function: an idempotent `INSERT ... ON CONFLICT DO NOTHING` seeds
--     the bucket if it doesn't exist yet (safe under concurrent first
--     requests for the same brand-new key — see the inline comment at the
--     seed statement for why a plain `SELECT ... FOR UPDATE` followed by a
--     conditional `INSERT` is NOT safe here), followed by `SELECT ... FOR
--     UPDATE` on the now-guaranteed-to-exist row, so every concurrent
--     request for the same key serializes through one lock point (no race
--     where two concurrent requests both read "under limit" and both
--     proceed, and no unhandled unique-violation on simultaneous bucket
--     creation).
--   - public.check_and_increment_ai_rate_limit(...): SECURITY DEFINER,
--     granted ONLY to service_role. The chat route already calls Postgres
--     exclusively via `supabaseAdmin` (service_role) for persistence, so this
--     keeps the same trust boundary — no anon/authenticated grant exists,
--     because no legitimate caller other than this trusted server route
--     should ever invoke it.
--   - Fail-closed on the caller's input (missing/blank key is rejected), but
--     the ROUTE (not this migration) is responsible for failing closed when
--     the RPC call itself errors (e.g. DB unavailable) — see
--     src/routes/api/public/estrategia-chat.ts, which denies the request
--     rather than silently allowing unlimited calls if the limiter cannot be
--     consulted.
--   - 'global' scope (single sentinel key): a platform-wide call quota,
--     reserved atomically before the paid gateway call, in addition to the
--     per-visitor/per-IP scopes — bounds aggregate spend across every
--     visitor combined, not just any one identity.
--   - Table growth: no cron/scheduler exists in this project. Cleanup is
--     opportunistic (1% chance per successful call) and only ever deletes
--     rows whose window ended more than a full hour ago — far beyond any
--     realistic _window_seconds this app configures — so a bucket that
--     could still be the "current window" for any in-flight request is
--     never touched.
-- ============================================================================

BEGIN;

DO $$
BEGIN
  IF to_regprocedure('extensions.digest(bytea,text)') IS NULL
     AND to_regprocedure('extensions.digest(text,text)') IS NULL THEN
    RAISE EXCEPTION 'ai_chat_rate_limit_precondition_failed: extensions.digest (pgcrypto) missing';
  END IF;
END $$;

-- 'global' is a platform-wide quota scope (one single row, key_hash of a
-- fixed sentinel key), reserved atomically BEFORE the paid AI gateway call,
-- in addition to the per-visitor/per-IP scopes above. This bounds aggregate
-- spend across every visitor combined, not just any one visitor/IP.
CREATE TABLE IF NOT EXISTS public.ai_chat_rate_limits (
  scope text NOT NULL CHECK (scope IN ('visitor', 'ip', 'global')),
  key_hash text NOT NULL,
  window_start timestamptz NOT NULL DEFAULT now(),
  request_count integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (scope, key_hash)
);

COMMENT ON TABLE public.ai_chat_rate_limits IS
  'Sliding-window rate-limit counters for the public AI chat endpoint. '
  'key_hash is SHA-256 of the visitor token or client IP — never the raw '
  'value — so a leak of this table does not expose visitor tokens or IPs in '
  'plaintext. Mutated exclusively through check_and_increment_ai_rate_limit; '
  'no direct DML grant exists for any client role.';

ALTER TABLE public.ai_chat_rate_limits ENABLE ROW LEVEL SECURITY;
-- No policy at all: deny-by-default for anon/authenticated. The only access
-- path is the SECURITY DEFINER function below (service_role bypasses RLS
-- regardless, consistent with every other sensitive table in this project).
REVOKE ALL ON TABLE public.ai_chat_rate_limits FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.check_and_increment_ai_rate_limit(
  _scope text,
  _key text,
  _limit integer,
  _window_seconds integer
) RETURNS TABLE (allowed boolean, retry_after_seconds integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_key_hash text;
  v_row record;
  -- clock_timestamp(), NOT now(): now()/transaction_timestamp() is frozen at
  -- the start of the enclosing transaction, which is correct for most of
  -- this codebase's audit/consistency logic but wrong here — a sliding
  -- window must observe real wall-clock time advancing within a single
  -- statement/transaction (this matters in particular for pgTAP tests that
  -- call pg_sleep() between two calls inside the same test transaction).
  v_now timestamptz := clock_timestamp();
  v_elapsed_seconds numeric;
BEGIN
  IF _scope NOT IN ('visitor', 'ip', 'global') THEN
    RAISE EXCEPTION 'invalid_scope';
  END IF;
  IF _key IS NULL OR btrim(_key) = '' THEN
    RAISE EXCEPTION 'key_required';
  END IF;
  IF _limit IS NULL OR _limit < 1 THEN
    RAISE EXCEPTION 'invalid_limit';
  END IF;
  IF _window_seconds IS NULL OR _window_seconds < 1 THEN
    RAISE EXCEPTION 'invalid_window';
  END IF;

  -- Hash the raw key before it ever touches storage. Never persist the raw
  -- visitor token or IP address.
  v_key_hash := encode(extensions.digest(_scope || ':' || _key, 'sha256'), 'hex');

  -- CONCURRENCY-SAFE BUCKET CREATION (fixes a real race in the original
  -- version of this function): `SELECT ... FOR UPDATE` on a row that does
  -- not exist yet locks nothing — if two requests for a brand-new key arrive
  -- concurrently, BOTH would previously observe NOT FOUND and both attempt
  -- `INSERT`, and the second one would hit the (scope, key_hash) PRIMARY KEY
  -- and fail with a raw, unhandled 23505 instead of being correctly counted
  -- as the window's 2nd request. Idempotent seed first (ON CONFLICT DO
  -- NOTHING; whichever concurrent transaction's INSERT commits first "wins"
  -- the initial row, harmlessly), THEN take the row lock. After the seed,
  -- the row is guaranteed to exist, so `SELECT ... FOR UPDATE` always finds
  -- and locks it, and every subsequent request against the same key
  -- (including the "other" concurrent first request, which now blocks on
  -- the lock instead of racing an INSERT) serializes correctly through this
  -- single lock point.
  INSERT INTO public.ai_chat_rate_limits (scope, key_hash, window_start, request_count, updated_at)
  VALUES (_scope, v_key_hash, v_now, 0, v_now)
  ON CONFLICT (scope, key_hash) DO NOTHING;

  SELECT * INTO v_row
    FROM public.ai_chat_rate_limits
   WHERE scope = _scope AND key_hash = v_key_hash
   FOR UPDATE;

  v_elapsed_seconds := extract(epoch FROM (v_now - v_row.window_start));

  IF v_elapsed_seconds >= _window_seconds THEN
    -- Window has elapsed: reset to a fresh window with this request counted.
    UPDATE public.ai_chat_rate_limits
       SET window_start = v_now, request_count = 1, updated_at = v_now
     WHERE scope = _scope AND key_hash = v_key_hash;
    RETURN QUERY SELECT true, 0;
    RETURN;
  END IF;

  IF v_row.request_count >= _limit THEN
    RETURN QUERY SELECT false, ceil(_window_seconds - v_elapsed_seconds)::integer;
    RETURN;
  END IF;

  UPDATE public.ai_chat_rate_limits
     SET request_count = request_count + 1, updated_at = v_now
   WHERE scope = _scope AND key_hash = v_key_hash;

  -- Opportunistic cleanup, not a cron job (none exists in this project — see
  -- module header). Runs with low probability on successful calls only, so
  -- it never adds latency/risk to the hot path on every request, and never
  -- runs as a side effect of a REJECTED call (keeps the function's "write
  -- nothing extra on failure" shape simple). Deletes only rows whose window
  -- ended strictly more than one full window ago — i.e. buckets that are
  -- unambiguously stale, never a bucket that could still be "the current
  -- window" for some other in-flight request. This bounds table growth
  -- without a scheduler and without ever deleting a still-valid counter.
  IF random() < 0.01 THEN
    DELETE FROM public.ai_chat_rate_limits
     WHERE updated_at < v_now - interval '1 hour';
  END IF;

  RETURN QUERY SELECT true, 0;
END;
$$;

COMMENT ON FUNCTION public.check_and_increment_ai_rate_limit(text,text,integer,integer) IS
  'Atomic check-and-increment for a sliding-window rate limit. Returns '
  'allowed=false with retry_after_seconds > 0 once the caller has exceeded '
  '_limit requests within _window_seconds. service_role only — called from '
  'the trusted public AI chat server route, never directly by a client.';

REVOKE ALL ON FUNCTION public.check_and_increment_ai_rate_limit(text,text,integer,integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_and_increment_ai_rate_limit(text,text,integer,integer)
  TO service_role;

-- ── POSTCONDITION CHECKS ─────────────────────────────────────────────────────
DO $$
BEGIN
  IF has_table_privilege('anon', 'public.ai_chat_rate_limits', 'SELECT,INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'ai_chat_rate_limit_postcondition_failed: anon has DML on ai_chat_rate_limits';
  END IF;
  IF has_table_privilege('authenticated', 'public.ai_chat_rate_limits', 'SELECT,INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'ai_chat_rate_limit_postcondition_failed: authenticated has DML on ai_chat_rate_limits';
  END IF;
  IF has_function_privilege('anon', 'public.check_and_increment_ai_rate_limit(text,text,integer,integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'ai_chat_rate_limit_postcondition_failed: anon can execute check_and_increment_ai_rate_limit';
  END IF;
  IF has_function_privilege('authenticated', 'public.check_and_increment_ai_rate_limit(text,text,integer,integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'ai_chat_rate_limit_postcondition_failed: authenticated can execute check_and_increment_ai_rate_limit';
  END IF;
  IF NOT has_function_privilege('service_role', 'public.check_and_increment_ai_rate_limit(text,text,integer,integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'ai_chat_rate_limit_postcondition_failed: service_role cannot execute check_and_increment_ai_rate_limit';
  END IF;
END $$;

COMMIT;
