import { describe, expect, it } from "vitest";
import { isSyntheticDemoFrom, productStageFrom } from "@/lib/flags";
import { stageBannerLabel } from "./StageBanner";

describe("StageBanner fail-closed labels", () => {
  it("uses the synthetic demo label when the stage is absent", () => {
    const env = {};
    expect(productStageFrom(env)).toBe("demo_sintetica");
    expect(isSyntheticDemoFrom(env)).toBe(true);
    expect(stageBannerLabel(productStageFrom(env), isSyntheticDemoFrom(env))).toBe(
      "DEMO SINTÉTICA",
    );
  });

  it("does not call a pilot without flags an official pilot", () => {
    const env = { VITE_PRODUCT_STAGE: "piloto" };
    expect(productStageFrom(env)).toBe("piloto");
    expect(isSyntheticDemoFrom(env)).toBe(false);
    expect(stageBannerLabel(productStageFrom(env), isSyntheticDemoFrom(env))).toBe(
      "PILOTO CONTROLADO",
    );
    expect(stageBannerLabel(productStageFrom(env), isSyntheticDemoFrom(env))).not.toContain(
      "PILOTO OFICIAL",
    );
  });
});
