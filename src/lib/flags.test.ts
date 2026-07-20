import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { flags, productStage, isSyntheticDemo } from "./flags";

// Garantia central da Onda 0: TODAS as operações reais estão desligadas por
// padrão (fail-closed). Este teste falha se alguém habilitar acidentalmente
// uma flag sem o gate de ambiente correspondente.

describe("feature flags — fail-closed", () => {
  const KEYS = [
    "FLAG_REAL_CAMPAIGNS",
    "FLAG_RISK_ENGINE",
    "FLAG_OFFICIAL_DOCUMENTS",
    "FLAG_PUBLIC_MANAGER_SELF_SIGNUP",
    "FLAG_BILLING",
    "PRODUCT_STAGE",
  ];
  const saved: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const k of KEYS) {
      saved[k] = process.env[k];
      delete process.env[k];
    }
  });
  afterEach(() => {
    for (const k of KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  it("todas as flags de operação real são false por padrão", () => {
    expect(flags.realCampaigns).toBe(false);
    expect(flags.riskEngine).toBe(false);
    expect(flags.officialDocuments).toBe(false);
    expect(flags.publicManagerSelfSignup).toBe(false);
    expect(flags.billing).toBe(false);
  });

  it("qualquer valor diferente de 'true' é tratado como desligado", () => {
    process.env.FLAG_RISK_ENGINE = "1";
    expect(flags.riskEngine).toBe(false);
    process.env.FLAG_RISK_ENGINE = "yes";
    expect(flags.riskEngine).toBe(false);
    process.env.FLAG_RISK_ENGINE = "TRUE";
    expect(flags.riskEngine).toBe(false);
  });

  it("estágio padrão é demo_sintetica", () => {
    expect(productStage()).toBe("demo_sintetica");
  });

  it("estágio inválido cai para demo_sintetica", () => {
    process.env.PRODUCT_STAGE = "qualquer";
    expect(productStage()).toBe("demo_sintetica");
  });

  it("isSyntheticDemo é true quando nada está habilitado", () => {
    expect(isSyntheticDemo()).toBe(true);
  });
});
