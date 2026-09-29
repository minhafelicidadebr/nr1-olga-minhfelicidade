// In-process sliding-window rate limiter for public, unauthenticated server
// routes. This is a first line of defense, not a distributed rate limiter:
// state lives in a single server process's memory, so it does not coordinate
// across multiple server instances or survive a cold start/restart. It is
// deliberately schema-free (no new table, no migration) so it can ship in a
// wave that must not touch supabase/migrations/. If the deployment target
// runs multiple concurrent server instances, a DB- or KV-backed limiter
// (mirroring the invitations.rl_window_start/rl_count sliding-window pattern
// already used by submit_response) is the recommended follow-up — that
// requires a migration and is intentionally left for a human decision.
//
// Usage: call `checkRateLimit(key, { limit, windowMs })` before doing
// expensive/costly work (e.g. before calling an AI provider). Throws
// RateLimitError when the caller has exceeded the window; the caller should
// translate that into an HTTP 429.

type Bucket = { count: number; windowStart: number };

const buckets = new Map<string, Bucket>();

// Bound memory usage: if the map grows past this, opportunistically evict
// the oldest-looking entries on the next write. This is a coarse safeguard,
// not a precise LRU — acceptable for a best-effort, single-process limiter.
const MAX_BUCKETS = 5000;

export class RateLimitError extends Error {
  constructor(public readonly retryAfterMs: number) {
    super("rate_limited");
  }
}

export function checkRateLimit(key: string, options: { limit: number; windowMs: number }): void {
  const now = Date.now();
  const existing = buckets.get(key);

  if (!existing || now - existing.windowStart >= options.windowMs) {
    if (buckets.size >= MAX_BUCKETS) {
      // Coarse eviction: drop any bucket whose window has already elapsed.
      for (const [k, v] of buckets) {
        if (now - v.windowStart >= options.windowMs) buckets.delete(k);
      }
    }
    buckets.set(key, { count: 1, windowStart: now });
    return;
  }

  if (existing.count >= options.limit) {
    throw new RateLimitError(options.windowMs - (now - existing.windowStart));
  }

  existing.count += 1;
}

/** Test-only: clears all rate-limit state between test cases. */
export function __resetRateLimitsForTests(): void {
  buckets.clear();
}
