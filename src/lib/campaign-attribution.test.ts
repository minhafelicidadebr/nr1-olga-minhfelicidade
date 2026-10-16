import { describe, expect, it } from "vitest";
import { parseCampaignQuery } from "./campaign-attribution";

describe("parseCampaignQuery", () => {
  it("accepts only the three single campaign values", () => {
    expect(
      parseCampaignQuery("?utm_source=partner&utm_medium=content&utm_campaign=readiness"),
    ).toEqual({
      utm_source: "partner",
      utm_medium: "content",
      utm_campaign: "readiness",
    });
    expect(parseCampaignQuery(new URLSearchParams("utm_source=partner"))).toEqual({
      utm_source: "partner",
    });
    expect(parseCampaignQuery({ utm_campaign: " launch ", other: "discard" })).toEqual({
      utm_campaign: "launch",
    });
  });

  it("rejects duplicate, array, unknown, and unsafe values", () => {
    expect(parseCampaignQuery("utm_source=a&utm_source=b")).toEqual({});
    expect(parseCampaignQuery({ utm_source: ["a", "b"] })).toEqual({});
    expect(parseCampaignQuery("utm_content=ignored&utm_term=ignored&plan=trial&token=x")).toEqual(
      {},
    );
    expect(parseCampaignQuery("utm_medium=%0Aunsafe")).toEqual({});
    expect(parseCampaignQuery("utm_source=campanha%C3%A1")).toEqual({});
    expect(parseCampaignQuery(`utm_campaign=${"x".repeat(65)}`)).toEqual({});
    expect(parseCampaignQuery("utm_campaign=unsafe%2Fpath")).toEqual({});
  });
});
