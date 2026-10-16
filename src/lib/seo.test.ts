import { describe, expect, it } from "vitest";
import { absoluteUrl, PUBLIC_ORIGIN } from "./seo";

describe("absoluteUrl", () => {
  it("creates the canonical public origin and removes query/hash", () => {
    expect(absoluteUrl("/services?utm_source=x#investimento")).toBe(`${PUBLIC_ORIGIN}/services`);
    expect(absoluteUrl("services")).toBe(`${PUBLIC_ORIGIN}/services`);
    expect(absoluteUrl("/")).toBe(`${PUBLIC_ORIGIN}/`);
  });

  it("rejects an external origin", () => {
    expect(() => absoluteUrl("https://example.com/services")).toThrow();
    expect(() => absoluteUrl("//example.com/services")).toThrow();
  });
});
