import { describe, expect, it, vi, beforeEach } from "vitest";

// ─────────────────────────────────────────────────────────────────────────────
// HTTP-level tests against the REAL route handler functions
// (handleGetChatHistory / handlePostChatMessage), with the AI provider and
// the rate limiter mocked. Unlike src/lib/ai-chat-rate-limit.server.test.ts
// (which only proves the limiter helper's own logic), this file proves what
// actually happens at the Response boundary: status codes, headers, and
// — critically — whether the paid AI gateway (streamText) was ever reached
// on a path that should have been blocked before it.
// ─────────────────────────────────────────────────────────────────────────────

const {
  enforceAiChatRateLimitMock,
  getTrustedClientIpMock,
  sanitizeMessagesMock,
  validateVisitorTokenMock,
  getChatSessionMock,
  persistConversationMock,
  streamTextMock,
  createOpenAIMock,
} = vi.hoisted(() => ({
  enforceAiChatRateLimitMock:
    vi.fn<(visitorToken: string, clientIp: string | null) => Promise<void>>(),
  getTrustedClientIpMock: vi.fn<(request: Request) => string | null>(() => "203.0.113.7"),
  sanitizeMessagesMock: vi.fn<(input: unknown) => unknown>((input) => input),
  validateVisitorTokenMock: vi.fn<(token: unknown) => string>((token) => {
    if (typeof token !== "string" || !token) throw new Error("Identificador de conversa inválido.");
    return token;
  }),
  getChatSessionMock: vi.fn<(token: string) => Promise<unknown>>(),
  persistConversationMock: vi.fn<(token: string, messages: unknown) => Promise<void>>(),
  streamTextMock:
    vi.fn<(options: Record<string, unknown>) => { toUIMessageStreamResponse: () => Response }>(),
  createOpenAIMock: vi.fn(() => ({ responses: () => "fake-model" })),
}));

vi.mock("@/lib/ai-chat-rate-limit.server", async () => {
  const actual = await vi.importActual<typeof import("@/lib/ai-chat-rate-limit.server")>(
    "@/lib/ai-chat-rate-limit.server",
  );
  return {
    ...actual,
    enforceAiChatRateLimit: enforceAiChatRateLimitMock,
    getTrustedClientIp: getTrustedClientIpMock,
  };
});

vi.mock("@/lib/public-estrategia.server", () => ({
  sanitizeMessages: sanitizeMessagesMock,
  validateVisitorToken: validateVisitorTokenMock,
  getChatSession: getChatSessionMock,
  persistConversation: persistConversationMock,
}));

vi.mock("ai", async () => {
  const actual = await vi.importActual<typeof import("ai")>("ai");
  return {
    ...actual,
    streamText: streamTextMock,
  };
});
vi.mock("@ai-sdk/openai", () => ({
  createOpenAI: createOpenAIMock,
}));

import { RateLimitExceededError, RateLimitUnavailableError } from "@/lib/ai-chat-rate-limit.server";
import { handleGetChatHistory, handlePostChatMessage } from "./estrategia-chat";

function postRequest(body: unknown, headers: Record<string, string> = {}) {
  return new Request("https://example.com/api/public/estrategia-chat", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

const VALID_BODY = {
  visitorToken: "11111111-1111-4111-8111-111111111111",
  messages: [{ id: "m1", role: "user", parts: [{ type: "text", text: "oi" }] }],
};

describe("handlePostChatMessage", () => {
  beforeEach(() => {
    enforceAiChatRateLimitMock.mockReset();
    getTrustedClientIpMock.mockClear();
    sanitizeMessagesMock.mockClear();
    validateVisitorTokenMock.mockClear();
    persistConversationMock.mockReset();
    streamTextMock.mockReset();
    createOpenAIMock.mockClear();
    process.env["LOVABLE_API_KEY"] = "test-key";
    streamTextMock.mockReturnValue({
      toUIMessageStreamResponse: () => new Response("stream-ok", { status: 200 }),
    });
  });

  it("returns HTTP 429 with a Retry-After header when the rate limit is exceeded, and never calls the AI gateway", async () => {
    enforceAiChatRateLimitMock.mockRejectedValue(new RateLimitExceededError(37));

    const response = await handlePostChatMessage(postRequest(VALID_BODY));

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("37");
    expect(streamTextMock).not.toHaveBeenCalled();
  });

  it("returns HTTP 503 when the rate limiter is unavailable, and never calls the AI gateway", async () => {
    enforceAiChatRateLimitMock.mockRejectedValue(new RateLimitUnavailableError(new Error("down")));

    const response = await handlePostChatMessage(postRequest(VALID_BODY));

    expect(response.status).toBe(503);
    expect(streamTextMock).not.toHaveBeenCalled();
  });

  it("is blocked by the global quota even with distinct, never-before-seen visitorToken and IP — the AI gateway is still never called", async () => {
    // Simulate the RPC-backed global check itself reporting exhaustion
    // (enforceAiChatRateLimit's own unit tests already prove the global
    // check runs first/independently of visitor+IP identity; this test
    // proves the ROUTE correctly turns that into a blocked HTTP response
    // regardless of which identities were supplied).
    enforceAiChatRateLimitMock.mockRejectedValue(new RateLimitExceededError(600));
    getTrustedClientIpMock.mockReturnValueOnce("198.51.100.42");

    const response = await handlePostChatMessage(
      postRequest({
        visitorToken: "22222222-2222-4222-8222-222222222222",
        messages: VALID_BODY.messages,
      }),
    );

    expect(response.status).toBe(429);
    expect(streamTextMock).not.toHaveBeenCalled();
  });

  it("calls the AI gateway and returns its streamed response on the allowed path", async () => {
    enforceAiChatRateLimitMock.mockResolvedValue(undefined);

    const response = await handlePostChatMessage(postRequest(VALID_BODY));

    expect(streamTextMock).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("stream-ok");
  });

  it("passes maxOutputTokens and an abortSignal to streamText (output/duration ceilings)", async () => {
    enforceAiChatRateLimitMock.mockResolvedValue(undefined);

    await handlePostChatMessage(postRequest(VALID_BODY));

    expect(streamTextMock).toHaveBeenCalledTimes(1);
    const callArgs = streamTextMock.mock.calls[0][0];
    expect(callArgs.maxOutputTokens).toBeGreaterThan(0);
    expect(callArgs.abortSignal).toBeInstanceOf(AbortSignal);
  });

  it("returns HTTP 400 for an invalid visitorToken, and never calls the AI gateway", async () => {
    const response = await handlePostChatMessage(postRequest({ visitorToken: "", messages: [] }));
    expect(response.status).toBe(400);
    expect(streamTextMock).not.toHaveBeenCalled();
    expect(enforceAiChatRateLimitMock).not.toHaveBeenCalled();
  });

  it("returns HTTP 500 when LOVABLE_API_KEY is not configured, and never calls the AI gateway", async () => {
    enforceAiChatRateLimitMock.mockResolvedValue(undefined);
    delete process.env["LOVABLE_API_KEY"];

    const response = await handlePostChatMessage(postRequest(VALID_BODY));

    expect(response.status).toBe(500);
    expect(streamTextMock).not.toHaveBeenCalled();
  });
});

describe("handleGetChatHistory", () => {
  beforeEach(() => {
    getChatSessionMock.mockReset();
    validateVisitorTokenMock.mockClear();
  });

  it("returns HTTP 400 for a missing/invalid visitorToken query param", async () => {
    const response = await handleGetChatHistory(
      new Request("https://example.com/api/public/estrategia-chat"),
    );
    expect(response.status).toBe(400);
  });

  it("returns the chat session history with a no-store cache header on success", async () => {
    getChatSessionMock.mockResolvedValue({ sessionId: "s1", messages: [] });
    const response = await handleGetChatHistory(
      new Request(
        "https://example.com/api/public/estrategia-chat?visitorToken=11111111-1111-4111-8111-111111111111",
      ),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ sessionId: "s1", messages: [] });
  });
});
