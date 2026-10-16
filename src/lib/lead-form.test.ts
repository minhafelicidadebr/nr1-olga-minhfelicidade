import { describe, expect, it } from "vitest";
import { validateLeadInput } from "./lead-form";

const valid = {
  email: "buyer@example.com",
  organizationName: "Organização sintética",
  headcount: "200",
  sector: "Tecnologia",
  consent: true,
  source: "services_page",
};

describe("validateLeadInput", () => {
  it("accepts the reference limit and preserves normalized fields", () => {
    expect(validateLeadInput(valid)).toEqual({
      ok: true,
      value: {
        email: "buyer@example.com",
        organizationName: "Organização sintética",
        headcount: 200,
        sector: "Tecnologia",
        source: "services_page",
      },
    });
  });

  it.each(["201", "1000000"])(
    "accepts headcount %s as interest without changing validation",
    (headcount) => {
      expect(validateLeadInput({ ...valid, headcount }).ok).toBe(true);
    },
  );

  it.each(["1.5", "-1", "+1", "1e3", "1000001"])(
    "rejects invalid headcount %s before a request",
    (headcount) => {
      expect(validateLeadInput({ ...valid, headcount })).toMatchObject({
        ok: false,
        error: { field: "headcount" },
      });
    },
  );

  it("requires consent and a known source", () => {
    expect(validateLeadInput({ ...valid, consent: false })).toMatchObject({
      ok: false,
      error: { field: "consent" },
    });
    expect(validateLeadInput({ ...valid, source: "unknown" })).toMatchObject({
      ok: false,
      error: { field: "source" },
    });
  });
});
