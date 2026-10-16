import { describe, expect, it } from "vitest";
import { handleRetiredPublicChat } from "./estrategia-chat";

describe("retired public chat", () => {
  it.each(["GET", "POST"])("returns 410 for %s without a backend call", async (method) => {
    const response = handleRetiredPublicChat(
      new Request("https://example.test/api/public/estrategia-chat", { method }),
    );
    expect(response.status).toBe(410);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.text()).toBe("Este canal público não está disponível.");
  });
});
