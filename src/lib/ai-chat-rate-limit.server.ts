// Distributed, transactional rate limiting for the public AI chat endpoint.
// Backed by public.check_and_increment_ai_rate_limit (see
// supabase/migrations/20261001100000_ai_chat_rate_limit.sql for the full
// design rationale, including why this is a DB-backed RPC rather than a
// Cloudflare Rate Limiting binding).
//
// FAIL-CLOSED CONTRACT: if the rate-limit check itself cannot be completed
// (the RPC call throws — e.g. the database is unreachable), callers of
// `enforceAiChatRateLimit` MUST treat that as "deny", never "allow". This
// module enforces that by having checkOne re-throw as a
// RateLimitUnavailableError rather than returning an "allowed" result on
// error — there is no code path in this module that silently permits an
// unlimited, unmetered call to the paid AI gateway when the limiter is down.
//
// The raw visitor token / IP is passed to the RPC as-is; the RPC itself is
// the single place that hashes it before storage (SHA-256, see the
// migration) — hashing it a second time here would add no real security
// benefit (both sides of this boundary are trusted server code) and would
// just make the two layers harder to reason about together.

export type RateLimitScope = "visitor" | "ip" | "global";

export class RateLimitExceededError extends Error {
  constructor(public readonly retryAfterSeconds: number) {
    super("rate_limited");
  }
}

/** Thrown when the limiter itself could not be consulted. Callers must deny the request, not allow it. */
export class RateLimitUnavailableError extends Error {
  constructor(cause: unknown) {
    super("rate_limit_unavailable");
    this.cause = cause;
  }
}

async function checkOne(
  scope: RateLimitScope,
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  type RateLimitRow = { allowed: boolean; retry_after_seconds: number };
  const call = () =>
    (supabaseAdmin as unknown as { rpc: (name: string, args: Record<string, unknown>) => Promise<{
      data: RateLimitRow[] | null;
      error: { message: string } | null;
    }> }).rpc("check_and_increment_ai_rate_limit", {
      _scope: scope,
      _key: key,
      _limit: limit,
      _window_seconds: windowSeconds,
    });
  let result: Awaited<ReturnType<typeof call>>;
  try {
    result = await call();
  } catch (error) {
    throw new RateLimitUnavailableError(error);
  }
  if (result.error) throw new RateLimitUnavailableError(result.error);
  const row = result.data?.[0];
  if (!row) throw new RateLimitUnavailableError(new Error("empty_rate_limit_response"));
  if (!row.allowed) throw new RateLimitExceededError(row.retry_after_seconds);
}

const VISITOR_LIMIT = { limit: 12, windowSeconds: 60 };
const IP_LIMIT = { limit: 30, windowSeconds: 60 };
// A client with no trusted IP (see getTrustedClientIp) still gets a bucket of
// its own, shared by every such client — a stricter ceiling than the IP
// bucket, since this is the lowest-signal, highest-risk case (we cannot
// distinguish one such client from another at all).
const UNTRUSTED_IP_LIMIT = { limit: 10, windowSeconds: 60 };
// Platform-wide ceiling on paid AI calls, across every visitor/IP combined.
// A single fixed key ("quota") under the 'global' scope. This is the control
// requested as a "teto de consumo" — it is expressed as a call-count quota
// per period, NOT a monetary ceiling, because this codebase has no
// verifiable, currently-wired pricing for the upstream AI gateway (see
// gatewayError() in src/routes/api/public/estrategia-chat.ts, which only
// relays the gateway's own 402/429 — this app does not track or compute a
// dollar cost per call). Asserting an exact monetary cap here would be an
// unverifiable claim; the call-count quota is the control this codebase can
// actually enforce and prove.
const GLOBAL_QUOTA = { limit: 500, windowSeconds: 3600 };
const GLOBAL_QUOTA_KEY = "quota";

/**
 * Returns the client IP from a header that is set by the edge infrastructure
 * itself and CANNOT be forged by the visitor's own request, or null if no
 * such trusted source is present.
 *
 * `cf-connecting-ip` is set by Cloudflare's edge (this app's deploy target —
 * see wrangler.jsonc / @cloudflare/vite-plugin) and is documented by
 * Cloudflare as always being overwritten at the edge, discarding any
 * client-supplied value with that same header name before the request
 * reaches the Worker. `x-forwarded-for` is deliberately NOT used as a
 * fallback here: unlike cf-connecting-ip, it is a plain, client-settable
 * request header on paths that are not behind Cloudflare's edge (e.g. local
 * dev, direct origin access), so trusting it would let a visitor spoof an
 * arbitrary IP and bypass the per-IP bucket entirely. When this header is
 * absent, the caller falls back to a single shared "no trusted IP" bucket
 * (see enforceAiChatRateLimit) rather than skipping the IP-scoped check.
 */
export function getTrustedClientIp(request: Request): string | null {
  const value = request.headers.get("cf-connecting-ip");
  return value && value.trim() !== "" ? value.trim() : null;
}

/**
 * Enforces, in order: the platform-wide global quota, the per-visitor
 * window, and the per-IP (or per-"untrusted-ip-bucket") window. The global
 * check runs FIRST and is checked/reserved regardless of which visitorToken
 * or IP is making the request — a determined caller rotating both does not
 * bypass it, because it is keyed by a single fixed sentinel, not by any
 * caller-supplied identity. Throws RateLimitExceededError if any one check
 * is exceeded, or RateLimitUnavailableError if the limiter could not be
 * consulted — in both cases the caller MUST deny the request (fail closed),
 * never proceed to call the paid AI gateway.
 */
export async function enforceAiChatRateLimit(
  visitorToken: string,
  clientIp: string | null,
): Promise<void> {
  await checkOne("global", GLOBAL_QUOTA_KEY, GLOBAL_QUOTA.limit, GLOBAL_QUOTA.windowSeconds);
  await checkOne("visitor", visitorToken, VISITOR_LIMIT.limit, VISITOR_LIMIT.windowSeconds);
  if (clientIp) {
    await checkOne("ip", clientIp, IP_LIMIT.limit, IP_LIMIT.windowSeconds);
  } else {
    await checkOne(
      "ip",
      "untrusted-ip-bucket",
      UNTRUSTED_IP_LIMIT.limit,
      UNTRUSTED_IP_LIMIT.windowSeconds,
    );
  }
}
