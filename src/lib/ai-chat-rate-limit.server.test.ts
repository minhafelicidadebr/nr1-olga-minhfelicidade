import { describe, expect, it, vi, beforeEach } from "vitest";

// Mock the dynamic import target used inside ai-chat-rate-limit.server.ts so
// we can control exactly what the RPC call returns/throws without touching a
// real database. This mirrors the module's own dynamic `import(...)` call
// site (`await import("@/integrations/supabase/client.server")`).
const rpcMock = vi.fn();
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { rpc: (...args: unknown[]) => rpcMock(...args) },
}));

import {
  enforceAiChatRateLimit,
  getTrustedClientIp,
  RateLimitExceededError,
  RateLimitUnavailableError,
} from "./ai-chat-rate-limit.server";

function allowedResult() {
  return { data: [{ allowed: true, retry_after_seconds: 0 }], error: null };
}
function blockedResult(retryAfterSeconds: number) {
  return { data: [{ allowed: false, retry_after_seconds: retryAfterSeconds }], error: null };
}

describe("getTrustedClientIp", () => {
  it("returns the cf-connecting-ip header value when present", () => {
    const request = new Request("https://example.com", {
      headers: { "cf-connecting-ip": "203.0.113.7" },
    });
    expect(getTrustedClientIp(request)).toBe("203.0.113.7");
  });

  it("returns null when cf-connecting-ip is absent, even if x-forwarded-for is present", () => {
    // x-forwarded-for is attacker-controllable on paths not behind
    // Cloudflare's edge; it must never be trusted as a fallback.
    const request = new Request("https://example.com", {
      headers: { "x-forwarded-for": "1.2.3.4" },
    });
    expect(getTrustedClientIp(request)).toBeNull();
  });

  it("returns null when cf-connecting-ip is an empty string", () => {
    const request = new Request("https://example.com", {
      headers: { "cf-connecting-ip": "" },
    });
    expect(getTrustedClientIp(request)).toBeNull();
  });
});

// Call order inside enforceAiChatRateLimit is: 1) global quota, 2) visitor,
// 3) ip (or untrusted-ip-bucket). Tests below are written against that order.
describe("enforceAiChatRateLimit", () => {
  beforeEach(() => {
    rpcMock.mockReset();
  });

  it("resolves without throwing when the global, visitor, and IP checks are all allowed", async () => {
    rpcMock.mockResolvedValue(allowedResult());
    await expect(enforceAiChatRateLimit("visitor-1", "203.0.113.7")).resolves.toBeUndefined();
    expect(rpcMock).toHaveBeenCalledTimes(3);
  });

  it("checks the global quota FIRST, with a fixed sentinel key independent of visitor/IP", async () => {
    rpcMock.mockResolvedValue(allowedResult());
    await enforceAiChatRateLimit("visitor-xyz", "203.0.113.7");
    expect(rpcMock).toHaveBeenNthCalledWith(1, "check_and_increment_ai_rate_limit", {
      _scope: "global",
      _key: expect.any(String),
      _limit: expect.any(Number),
      _window_seconds: expect.any(Number),
    });
  });

  it("checks the visitor scope second, with the given visitor token as the key", async () => {
    rpcMock.mockResolvedValue(allowedResult());
    await enforceAiChatRateLimit("visitor-xyz", "203.0.113.7");
    expect(rpcMock).toHaveBeenNthCalledWith(2, "check_and_increment_ai_rate_limit", {
      _scope: "visitor",
      _key: "visitor-xyz",
      _limit: expect.any(Number),
      _window_seconds: expect.any(Number),
    });
  });

  it("checks the ip scope third, with the given IP when one is provided", async () => {
    rpcMock.mockResolvedValue(allowedResult());
    await enforceAiChatRateLimit("visitor-xyz", "203.0.113.7");
    expect(rpcMock).toHaveBeenNthCalledWith(3, "check_and_increment_ai_rate_limit", {
      _scope: "ip",
      _key: "203.0.113.7",
      _limit: expect.any(Number),
      _window_seconds: expect.any(Number),
    });
  });

  it("falls back to a shared untrusted-ip bucket when clientIp is null (no silent skip of the IP check)", async () => {
    rpcMock.mockResolvedValue(allowedResult());
    await enforceAiChatRateLimit("visitor-xyz", null);
    expect(rpcMock).toHaveBeenCalledTimes(3);
    expect(rpcMock).toHaveBeenNthCalledWith(3, "check_and_increment_ai_rate_limit", {
      _scope: "ip",
      _key: "untrusted-ip-bucket",
      _limit: expect.any(Number),
      _window_seconds: expect.any(Number),
    });
  });

  it("throws RateLimitExceededError when the GLOBAL quota is exceeded, before any visitor/IP check runs", async () => {
    rpcMock.mockResolvedValueOnce(blockedResult(120));
    const error = await enforceAiChatRateLimit("visitor-irrelevant", "203.0.113.7").catch((e) => e);
    expect(error).toBeInstanceOf(RateLimitExceededError);
    expect((error as InstanceType<typeof RateLimitExceededError>).retryAfterSeconds).toBe(120);
    // Must stop after the global check fails — visitor and IP checks (and,
    // in the real route, the paid AI gateway call) must never run.
    expect(rpcMock).toHaveBeenCalledTimes(1);
  });

  it("the global quota blocks a request even with a never-before-seen visitorToken AND a never-before-seen IP", async () => {
    // Proves the global check does not depend on, and is not bypassed by,
    // the caller supplying a brand-new identity on both axes at once.
    rpcMock.mockResolvedValueOnce(blockedResult(45));
    const error = await enforceAiChatRateLimit(
      `brand-new-visitor-${Math.random()}`,
      `203.0.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`,
    ).catch((e) => e);
    expect(error).toBeInstanceOf(RateLimitExceededError);
    expect(rpcMock).toHaveBeenNthCalledWith(
      1,
      "check_and_increment_ai_rate_limit",
      expect.objectContaining({ _scope: "global" }),
    );
  });

  it("throws RateLimitExceededError with the reported retry_after_seconds when the visitor is over its limit", async () => {
    rpcMock.mockResolvedValueOnce(allowedResult()).mockResolvedValueOnce(blockedResult(42));
    const error = await enforceAiChatRateLimit("visitor-over-limit", "203.0.113.7").catch((e) => e);
    expect(error).toBeInstanceOf(RateLimitExceededError);
    expect((error as InstanceType<typeof RateLimitExceededError>).retryAfterSeconds).toBe(42);
    // Must stop after the visitor check fails — the IP check (and, in the
    // real route, the paid AI gateway call) must never run.
    expect(rpcMock).toHaveBeenCalledTimes(2);
  });

  it("throws RateLimitExceededError when global and visitor are fine but the IP is over its limit", async () => {
    rpcMock
      .mockResolvedValueOnce(allowedResult())
      .mockResolvedValueOnce(allowedResult())
      .mockResolvedValueOnce(blockedResult(7));
    const error = await enforceAiChatRateLimit("visitor-ok", "203.0.113.7").catch((e) => e);
    expect(error).toBeInstanceOf(RateLimitExceededError);
    expect((error as InstanceType<typeof RateLimitExceededError>).retryAfterSeconds).toBe(7);
  });

  it("rotating the visitorToken does not bypass the IP-scoped limit", async () => {
    // Same IP, two different (rotated) visitor tokens. Global and visitor
    // checks pass both times (fresh token = fresh visitor bucket), but the
    // SECOND call's IP check is reported as blocked by the RPC — proving the
    // IP bucket is keyed independently of visitorToken and is not reset by
    // rotating it.
    rpcMock
      .mockResolvedValueOnce(allowedResult()) // global check, call 1
      .mockResolvedValueOnce(allowedResult()) // visitor check, token A
      .mockResolvedValueOnce(allowedResult()) // ip check, call 1
      .mockResolvedValueOnce(allowedResult()) // global check, call 2
      .mockResolvedValueOnce(allowedResult()) // visitor check, token B (rotated)
      .mockResolvedValueOnce(blockedResult(30)); // ip check, call 2 — same IP, now over limit

    await enforceAiChatRateLimit("visitor-token-A", "203.0.113.7");
    const error = await enforceAiChatRateLimit("visitor-token-B-rotated", "203.0.113.7").catch(
      (e) => e,
    );
    expect(error).toBeInstanceOf(RateLimitExceededError);
    expect(rpcMock).toHaveBeenNthCalledWith(
      3,
      "check_and_increment_ai_rate_limit",
      expect.objectContaining({ _scope: "ip", _key: "203.0.113.7" }),
    );
    expect(rpcMock).toHaveBeenNthCalledWith(
      6,
      "check_and_increment_ai_rate_limit",
      expect.objectContaining({ _scope: "ip", _key: "203.0.113.7" }),
    );
  });

  it("throws RateLimitUnavailableError (fail-closed) when the RPC call itself rejects", async () => {
    rpcMock.mockRejectedValue(new Error("connection refused"));
    await expect(enforceAiChatRateLimit("visitor-1", "203.0.113.7")).rejects.toBeInstanceOf(
      RateLimitUnavailableError,
    );
  });

  it("throws RateLimitUnavailableError (fail-closed) when the RPC resolves with a Postgres error", async () => {
    rpcMock.mockResolvedValue({ data: null, error: { message: "db unavailable" } });
    await expect(enforceAiChatRateLimit("visitor-1", "203.0.113.7")).rejects.toBeInstanceOf(
      RateLimitUnavailableError,
    );
  });

  it("throws RateLimitUnavailableError (fail-closed) when the RPC resolves with no rows", async () => {
    rpcMock.mockResolvedValue({ data: [], error: null });
    await expect(enforceAiChatRateLimit("visitor-1", "203.0.113.7")).rejects.toBeInstanceOf(
      RateLimitUnavailableError,
    );
  });
});
