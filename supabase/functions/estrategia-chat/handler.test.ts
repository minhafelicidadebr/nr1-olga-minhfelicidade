import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { handleRetiredPublicChat, RETIRED_CHAT_MESSAGE, RETIRED_CHAT_STATUS } from "./retired";

// Runs under Vitest (`npm test`, CI "Unit tests"), not Deno: the handler is a
// pure function of a Request. No remote function, gateway or database is called.
const functionDir = dirname(fileURLToPath(import.meta.url));
const source = (file: string) => readFileSync(resolve(functionDir, file), "utf8");

afterEach(() => {
  vi.restoreAllMocks();
});

describe("retired public chat Edge Function", () => {
  it("answers 410 with the fixed message for every method", async () => {
    for (const method of ["POST", "GET", "OPTIONS", "PUT", "DELETE"]) {
      const response = handleRetiredPublicChat(new Request("https://example.test/", { method }));
      expect(response.status, method).toBe(RETIRED_CHAT_STATUS);
      expect(RETIRED_CHAT_STATUS).toBe(410);
      expect(await response.text(), method).toBe(RETIRED_CHAT_MESSAGE);
      expect(response.headers.get("Cache-Control"), method).toBe("no-store");
    }
  });

  it("never reads the request body, so no conversation is stored or echoed", async () => {
    const request = new Request("https://example.test/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "user", content: "dado de teste" }] }),
    });
    const response = handleRetiredPublicChat(request);
    expect(request.bodyUsed).toBe(false);
    expect(await response.text()).not.toContain("dado de teste");
  });

  it("makes no network call", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(() => {
      throw new Error("network call attempted by the retired chat handler");
    });
    handleRetiredPublicChat(new Request("https://example.test/", { method: "POST", body: "x" }));
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("is wired to Deno.serve without gateway, persistence, secrets or env access", () => {
    const entrypoint = source("index.ts");
    const handler = source("retired.ts");
    expect(entrypoint).toContain('from "./retired.ts"');
    expect(entrypoint).toContain("Deno.serve(handleRetiredPublicChat)");
    for (const [name, text] of [
      ["index.ts", entrypoint],
      ["retired.ts", handler],
    ]) {
      expect(text, `${name} must not call out`).not.toMatch(/\bfetch\s*\(/);
      expect(text, `${name} must not read env`).not.toMatch(/Deno\.env|process\.env/);
      expect(text, `${name} must not hold secrets or prompts`).not.toMatch(
        /LOVABLE_API_KEY|OPENAI|ANTHROPIC|SYSTEM_PROMPT|SOURCES|ai\.gateway/i,
      );
      expect(text, `${name} must not import remote or database modules`).not.toMatch(
        /from\s+["'](?:https?:|npm:|jsr:|@supabase)/,
      );
    }
  });
});
