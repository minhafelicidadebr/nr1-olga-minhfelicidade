import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  enabledRealOperationFlagsFrom,
  externalEffectsAllowedFrom,
  isSyntheticDemoFrom,
  productStageFrom,
  readFlagFrom,
  type EnvSource,
} from "@/lib/flags";
import { stageBannerContentFrom, stageBannerLabel } from "@/lib/stage-banner";
import { StageBannerView } from "./StageBanner";

const REAL_FLAGS = ["FLAG_REAL_CAMPAIGNS", "FLAG_RISK_ENGINE", "FLAG_OFFICIAL_DOCUMENTS"] as const;

function contentOf(env: EnvSource) {
  const content = stageBannerContentFrom(env);
  if (!content) throw new Error("banner content expected");
  return content;
}

function visibleText(env: EnvSource): string {
  const { label, short, message, controlsNote } = contentOf(env);
  return [label, short, message, controlsNote ?? ""].join(" ");
}

describe("StageBanner default and pilot states (fail-closed)", () => {
  it("uses the synthetic demo label when the stage is absent", () => {
    const env = {};
    expect(productStageFrom(env)).toBe("demo_sintetica");
    expect(isSyntheticDemoFrom(env)).toBe(true);
    const content = contentOf(env);
    expect(content.label).toBe("DEMO SINTÉTICA");
    expect(content.controlsNote).toBeNull();
    expect(content.message).toContain("dados sintéticos");
  });

  it("does not call a pilot without flags an official pilot", () => {
    const env = { VITE_PRODUCT_STAGE: "piloto" };
    expect(productStageFrom(env)).toBe("piloto");
    expect(isSyntheticDemoFrom(env)).toBe(false);
    const content = contentOf(env);
    expect(content.label).toBe("PILOTO CONTROLADO");
    expect(content.controlsNote).toBeNull();
    expect(visibleText(env)).not.toMatch(/PILOTO OFICIAL/i);
    // A declared stage never replaces the gates.
    expect(content.message).toContain("não abre nenhum gate");
    expect(content.message).toContain("não autoriza coleta real");
  });

  it("treats unknown stage values as the synthetic demo, never as a pilot", () => {
    for (const raw of ["PILOTO OFICIAL", "oficial", "prod", "", "true"]) {
      const env = { VITE_PRODUCT_STAGE: raw };
      expect(productStageFrom(env), raw).toBe("demo_sintetica");
      expect(contentOf(env).label, raw).toBe("DEMO SINTÉTICA");
    }
  });

  it("shows no banner in production", () => {
    expect(stageBannerContentFrom({ VITE_PRODUCT_STAGE: "producao" })).toBeNull();
    expect(stageBannerLabel("producao")).toBe("PRODUÇÃO");
  });
});

describe("StageBanner mixed stage and flag configurations", () => {
  it("keeps the demo wording when the stage is absent but a real-operation flag is enabled", () => {
    const env = { FLAG_REAL_CAMPAIGNS: "true" };
    // Stage wording comes only from the declared stage.
    expect(productStageFrom(env)).toBe("demo_sintetica");
    const content = contentOf(env);
    expect(content.label).toBe("DEMO SINTÉTICA");
    expect(visibleText(env)).not.toMatch(/PRÉ-PRODUÇÃO|Estágio piloto declarado|PILOTO/);
    // The flag state is shown separately, in neutral wording.
    expect(content.controlsNote).toContain("campanhas reais");
    expect(content.controlsNote).not.toContain("motor de risco");
    expect(content.controlsNote).toContain("independentes do estágio declarado");
    expect(content.controlsNote).toContain("não substituem autorização");
    // Display never couples permissions: the other flags and external effects stay closed.
    expect(readFlagFrom(env, "FLAG_RISK_ENGINE")).toBe(false);
    expect(readFlagFrom(env, "FLAG_OFFICIAL_DOCUMENTS")).toBe(false);
    expect(externalEffectsAllowedFrom(env)).toBe(false);
    expect(isSyntheticDemoFrom(env)).toBe(false);
  });

  it("keeps the pilot label and lists only the enabled flags", () => {
    const env = {
      VITE_PRODUCT_STAGE: "piloto",
      VITE_FLAG_RISK_ENGINE: "true",
      FLAG_OFFICIAL_DOCUMENTS: "true",
    };
    expect(enabledRealOperationFlagsFrom(env)).toEqual([
      "FLAG_RISK_ENGINE",
      "FLAG_OFFICIAL_DOCUMENTS",
    ]);
    const content = contentOf(env);
    expect(content.label).toBe("PILOTO CONTROLADO");
    expect(content.controlsNote).toContain("motor de risco, documentos oficiais");
    expect(content.controlsNote).not.toContain("campanhas reais");
    expect(visibleText(env)).not.toMatch(/PILOTO OFICIAL/i);
    expect(readFlagFrom(env, "FLAG_REAL_CAMPAIGNS")).toBe(false);
  });

  it("never lets a flag change the stage label", () => {
    for (const stageEnv of [{}, { VITE_PRODUCT_STAGE: "piloto" }]) {
      const baseline = contentOf(stageEnv).label;
      for (const flag of REAL_FLAGS) {
        const env = { ...stageEnv, [flag]: "true" };
        expect(contentOf(env).label, `${JSON.stringify(stageEnv)} + ${flag}`).toBe(baseline);
        expect(productStageFrom(env)).toBe(productStageFrom(stageEnv));
      }
      const all = Object.fromEntries(REAL_FLAGS.map((flag) => [flag, "true"]));
      expect(contentOf({ ...stageEnv, ...all }).label).toBe(baseline);
    }
  });

  it("ignores flags that are not real-operation flags and non-true values", () => {
    const env = {
      FLAG_BILLING: "true",
      FLAG_EXTERNAL_EFFECTS: "true",
      FLAG_PUBLIC_MANAGER_SELF_SIGNUP: "true",
      FLAG_REAL_CAMPAIGNS: "1",
      FLAG_RISK_ENGINE: "TRUE",
    };
    expect(enabledRealOperationFlagsFrom(env)).toEqual([]);
    expect(contentOf(env).controlsNote).toBeNull();
  });
});

describe("StageBannerView rendering", () => {
  it("renders the demo label and the flag note as separate elements in the mixed state", () => {
    const html = renderToStaticMarkup(
      <StageBannerView content={contentOf({ FLAG_REAL_CAMPAIGNS: "true" })} />,
    );
    expect(html).toContain('role="status"');
    expect(html).toContain("DEMO SINTÉTICA");
    expect(html).toContain('data-testid="stage-banner-controls"');
    expect(html).toContain("campanhas reais");
    expect(html).not.toMatch(/PRÉ-PRODUÇÃO|PILOTO/);
  });

  it("renders no flag note for the default and pilot states", () => {
    for (const env of [{}, { VITE_PRODUCT_STAGE: "piloto" }]) {
      const html = renderToStaticMarkup(<StageBannerView content={contentOf(env)} />);
      expect(html).not.toContain("stage-banner-controls");
      expect(html).not.toMatch(/PILOTO OFICIAL/i);
    }
  });
});
