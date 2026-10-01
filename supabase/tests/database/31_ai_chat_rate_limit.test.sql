BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(26);

-- ============================================================================
-- AI_CHAT_RATE_LIMIT
-- ----------------------------------------------------------------------------
-- Proves check_and_increment_ai_rate_limit(...) is fail-closed on bad input,
-- service_role-only (no anon/authenticated grant), never persists a raw key
-- (only its SHA-256 hash), and correctly implements a sliding window: allows
-- up to _limit requests per window, blocks the (_limit + 1)th with a positive
-- retry_after_seconds, and resets after the window elapses.
--
-- SCOPE NOTE: every call in this file runs sequentially inside ONE pgTAP
-- session/transaction, so this file proves the function's LOGIC is correct
-- (including the idempotent-seed-then-lock bucket creation added to fix a
-- real concurrency bug — scenario 6 below exercises that exact code path),
-- but it CANNOT prove behavior under genuinely concurrent transactions (two
-- separate database connections/transactions racing each other). That is
-- proven separately by scripts/smoke-ai-rate-limit-concurrency.mjs, which
-- issues real concurrent HTTP requests against the local PostgREST stack
-- (each opening its own connection/transaction) and is run in CI's database
-- job after this pgTAP suite.
-- ============================================================================

-- ── 1: anon cannot execute the RPC at all ───────────────────────────────────
SET LOCAL ROLE anon;
SELECT throws_ok(
  $$SELECT * FROM public.check_and_increment_ai_rate_limit('visitor', 'anon-probe', 5, 60)$$,
  NULL, NULL, '1: anon cannot execute check_and_increment_ai_rate_limit');
RESET ROLE;

-- ── 2: authenticated cannot execute the RPC either (service_role only) ────
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-0000000b1001', 'airl-authenticated@test.invalid');
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000b1001","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT * FROM public.check_and_increment_ai_rate_limit('visitor', 'auth-probe', 5, 60)$$,
  NULL, NULL, '2: authenticated cannot execute check_and_increment_ai_rate_limit');
RESET ROLE;

-- ── 3: invalid scope is rejected ────────────────────────────────────────────
SELECT throws_ok(
  $$SELECT * FROM public.check_and_increment_ai_rate_limit('bogus', 'k', 5, 60)$$,
  'P0001', NULL, '3: an unrecognized scope is rejected');

-- ── 4: empty/NULL key is rejected ───────────────────────────────────────────
SELECT throws_ok(
  $$SELECT * FROM public.check_and_increment_ai_rate_limit('visitor', '', 5, 60)$$,
  'P0001', NULL, '4: an empty key is rejected');
SELECT throws_ok(
  $$SELECT * FROM public.check_and_increment_ai_rate_limit('visitor', NULL, 5, 60)$$,
  'P0001', NULL, '4b: a NULL key is rejected');

-- ── 5: invalid limit/window are rejected ────────────────────────────────────
SELECT throws_ok(
  $$SELECT * FROM public.check_and_increment_ai_rate_limit('visitor', 'k', 0, 60)$$,
  'P0001', NULL, '5: limit=0 is rejected');
SELECT throws_ok(
  $$SELECT * FROM public.check_and_increment_ai_rate_limit('visitor', 'k', 5, 0)$$,
  'P0001', NULL, '5b: window_seconds=0 is rejected');

-- ── 6: first call for a fresh key is allowed, and seeds request_count=1 ────
-- (not 0) — exercises the idempotent INSERT ... ON CONFLICT DO NOTHING seed
-- followed by SELECT ... FOR UPDATE and the final increment; the seeded row
-- itself holds request_count=0 only transiently inside the function body,
-- never visible to another statement.
SELECT ok(
  (SELECT allowed FROM public.check_and_increment_ai_rate_limit('visitor', 'visitor-aaa', 3, 60)),
  '6: the first request for a fresh visitor key is allowed');
SELECT is(
  (SELECT request_count FROM public.ai_chat_rate_limits
     WHERE scope = 'visitor' AND key_hash = encode(extensions.digest('visitor:visitor-aaa', 'sha256'), 'hex')),
  1, '6b: the fresh key''s bucket shows request_count=1 after exactly one call (seed-then-increment, not seed-at-1)');

-- ── 7: calls up to the limit are allowed; the (_limit+1)th is blocked ──────
SELECT ok(
  (SELECT allowed FROM public.check_and_increment_ai_rate_limit('visitor', 'visitor-aaa', 3, 60)),
  '7: the 2nd request (within limit=3) is allowed');
SELECT ok(
  (SELECT allowed FROM public.check_and_increment_ai_rate_limit('visitor', 'visitor-aaa', 3, 60)),
  '7b: the 3rd request (within limit=3) is allowed');
SELECT ok(
  NOT (SELECT allowed FROM public.check_and_increment_ai_rate_limit('visitor', 'visitor-aaa', 3, 60)),
  '7c: the 4th request (over limit=3) is blocked');
SELECT ok(
  (SELECT retry_after_seconds FROM public.check_and_increment_ai_rate_limit('visitor', 'visitor-aaa', 3, 60)) > 0,
  '7d: a blocked request reports a positive retry_after_seconds');

-- ── 8: a DIFFERENT key is tracked independently (not affected by 'visitor-aaa') ─
SELECT ok(
  (SELECT allowed FROM public.check_and_increment_ai_rate_limit('visitor', 'visitor-bbb', 3, 60)),
  '8: a different visitor key is unaffected by another key''s usage');

-- ── 9: 'visitor' and 'ip' scopes are tracked independently for the SAME key string ─
SELECT ok(
  (SELECT allowed FROM public.check_and_increment_ai_rate_limit('ip', 'visitor-aaa', 3, 60)),
  '9: the ip scope with the same literal key string is an independent counter from the visitor scope');

-- ── 10: raw key is never persisted — only its SHA-256 hash is stored ──────
SELECT is(
  (SELECT count(*)::int FROM public.ai_chat_rate_limits WHERE key_hash = 'visitor-aaa'),
  0, '10: the raw key string is never stored as key_hash');
SELECT ok(
  (SELECT count(*)::int FROM public.ai_chat_rate_limits
     WHERE scope = 'visitor' AND key_hash = encode(extensions.digest('visitor:visitor-aaa', 'sha256'), 'hex')) = 1,
  '10b: the stored key_hash matches the documented SHA-256(scope || '':'' || key) scheme');

-- ── 11: no direct table access for anon/authenticated ──────────────────────
SELECT ok(
  NOT has_table_privilege('anon', 'public.ai_chat_rate_limits', 'SELECT,INSERT,UPDATE,DELETE'),
  '11: anon has zero direct access to ai_chat_rate_limits');
SELECT ok(
  NOT has_table_privilege('authenticated', 'public.ai_chat_rate_limits', 'SELECT,INSERT,UPDATE,DELETE'),
  '11b: authenticated has zero direct access to ai_chat_rate_limits');

-- ── 12: a short window resets after it elapses ──────────────────────────────
SELECT ok(
  (SELECT allowed FROM public.check_and_increment_ai_rate_limit('visitor', 'visitor-short-window', 1, 1)),
  '12: first request against a 1-second, limit=1 window is allowed');
SELECT ok(
  NOT (SELECT allowed FROM public.check_and_increment_ai_rate_limit('visitor', 'visitor-short-window', 1, 1)),
  '12b: a second immediate request against the same 1-second window is blocked');
SELECT pg_sleep(1.1);
SELECT ok(
  (SELECT allowed FROM public.check_and_increment_ai_rate_limit('visitor', 'visitor-short-window', 1, 1)),
  '12c: after the window elapses, a new request is allowed again');

-- ── 13: the 'global' scope is accepted and enforces its own limit ─────────
SELECT ok(
  (SELECT allowed FROM public.check_and_increment_ai_rate_limit('global', 'quota', 2, 60)),
  '13: the global scope accepts a request (not rejected as an invalid_scope)');
SELECT ok(
  (SELECT allowed FROM public.check_and_increment_ai_rate_limit('global', 'quota', 2, 60)),
  '13b: the global scope allows a second request within its own limit=2');
SELECT ok(
  NOT (SELECT allowed FROM public.check_and_increment_ai_rate_limit('global', 'quota', 2, 60)),
  '13c: the global scope blocks the 3rd request once its own limit=2 is reached');

-- ── 14: opportunistic cleanup never removes a still-valid (recent) bucket ──
-- Call the function many times (forcing the 1%-probability cleanup branch to
-- very likely execute at least once across these calls) and confirm the
-- fresh 'visitor-aaa' bucket from scenario 6/7 above (updated well within
-- the last hour) still exists afterward — the cleanup predicate
-- (`updated_at < now() - interval '1 hour'`) must never touch it.
DO $$
BEGIN
  FOR i IN 1..200 LOOP
    PERFORM public.check_and_increment_ai_rate_limit(
      'visitor', 'cleanup-churn-' || i, 1000000, 60);
  END LOOP;
END $$;
SELECT ok(
  (SELECT count(*)::int FROM public.ai_chat_rate_limits
     WHERE scope = 'visitor' AND key_hash = encode(extensions.digest('visitor:visitor-aaa', 'sha256'), 'hex')) = 1,
  '14: a bucket updated well within the last hour survives many opportunistic-cleanup-eligible calls');

SELECT * FROM finish();
ROLLBACK;
