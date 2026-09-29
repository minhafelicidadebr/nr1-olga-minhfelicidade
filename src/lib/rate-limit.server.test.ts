import { describe, expect, it, beforeEach, vi } from "vitest";
import { checkRateLimit, RateLimitError, __resetRateLimitsForTests } from "./rate-limit.server";

describe("checkRateLimit", () => {
  beforeEach(() => {
    __resetRateLimitsForTests();
    vi.useRealTimers();
  });

  it("allows requests under the limit", () => {
    for (let i = 0; i < 5; i++) {
      expect(() => checkRateLimit("key-a", { limit: 5, windowMs: 60_000 })).not.toThrow();
    }
  });

  it("throws RateLimitError once the limit is exceeded within the window", () => {
    for (let i = 0; i < 3; i++) {
      checkRateLimit("key-b", { limit: 3, windowMs: 60_000 });
    }
    expect(() => checkRateLimit("key-b", { limit: 3, windowMs: 60_000 })).toThrow(RateLimitError);
  });

  it("tracks independent keys independently", () => {
    for (let i = 0; i < 3; i++) checkRateLimit("key-c1", { limit: 3, windowMs: 60_000 });
    // A different key must not be affected by key-c1's usage.
    expect(() => checkRateLimit("key-c2", { limit: 3, windowMs: 60_000 })).not.toThrow();
  });

  it("resets the window after windowMs has elapsed", () => {
    vi.useFakeTimers();
    const now = Date.now();
    vi.setSystemTime(now);
    checkRateLimit("key-d", { limit: 1, windowMs: 1000 });
    expect(() => checkRateLimit("key-d", { limit: 1, windowMs: 1000 })).toThrow(RateLimitError);
    vi.setSystemTime(now + 1001);
    expect(() => checkRateLimit("key-d", { limit: 1, windowMs: 1000 })).not.toThrow();
  });

  it("reports a retryAfterMs consistent with the remaining window", () => {
    vi.useFakeTimers();
    const now = Date.now();
    vi.setSystemTime(now);
    checkRateLimit("key-e", { limit: 1, windowMs: 5000 });
    vi.setSystemTime(now + 2000);
    try {
      checkRateLimit("key-e", { limit: 1, windowMs: 5000 });
      throw new Error("expected RateLimitError");
    } catch (error) {
      expect(error).toBeInstanceOf(RateLimitError);
      expect((error as RateLimitError).retryAfterMs).toBe(3000);
    }
  });
});
