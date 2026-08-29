import { describe, expect, it } from "vitest";
import {
  environmentClassFrom,
  expectedDataClassificationFrom,
  externalEffectsAllowedFrom,
  type EnvSource,
} from "./flags";
import {
  ExternalEffectBlockedError,
  assertExternalEffectAllowedFrom,
  isExternalEffectAllowedFrom,
} from "./external-effects";

// ─────────────────────────────────────────────────────────────────────────────
// Contrato de ambiente + fronteira de efeitos reais (Track S).
// As funções recebem a fonte de ambiente por parâmetro porque o Vite INLINA
// `import.meta.env` em tempo de transformação — sem injeção, o invariante
// fail-closed é intestável (mesma razão documentada em flags.ts).
// ─────────────────────────────────────────────────────────────────────────────

const DEMO: EnvSource = { VITE_PRODUCT_STAGE: "demo_sintetica" };
const TEST_STAGE: EnvSource = { VITE_PRODUCT_STAGE: "piloto" };
const PROD: EnvSource = { VITE_PRODUCT_STAGE: "producao" };
const PROD_RELEASED: EnvSource = {
  VITE_PRODUCT_STAGE: "producao",
  VITE_FLAG_EXTERNAL_EFFECTS: "true",
};

describe("contrato de ambiente — derivado do estágio, sem segunda fonte de verdade", () => {
  it("mapeia estágio para environment_class do banco", () => {
    expect(environmentClassFrom(DEMO)).toBe("DEMO");
    expect(environmentClassFrom(TEST_STAGE)).toBe("TEST");
    expect(environmentClassFrom(PROD)).toBe("PRODUCTION");
  });

  it("deriva a data_classification esperada", () => {
    expect(expectedDataClassificationFrom(DEMO)).toBe("SYNTHETIC");
    expect(expectedDataClassificationFrom(TEST_STAGE)).toBe("REAL");
    expect(expectedDataClassificationFrom(PROD)).toBe("REAL");
  });

  it("ambiente ausente resolve para o estágio mais restritivo", () => {
    expect(environmentClassFrom({})).toBe("DEMO");
    expect(expectedDataClassificationFrom({})).toBe("SYNTHETIC");
  });

  it("valor inválido de estágio NÃO escala privilégio", () => {
    for (const raw of ["PRODUCTION", "prod", "producao ", "", "true", "1"]) {
      const env: EnvSource = { VITE_PRODUCT_STAGE: raw };
      expect(environmentClassFrom(env)).toBe("DEMO");
      expect(expectedDataClassificationFrom(env)).toBe("SYNTHETIC");
    }
  });
});

describe("efeitos colaterais reais — fail-closed em três níveis", () => {
  it("bloqueia sem nenhuma configuração", () => {
    expect(externalEffectsAllowedFrom({})).toBe(false);
    expect(isExternalEffectAllowedFrom({})).toBe(false);
  });

  it("bloqueia em DEMO, mesmo com a flag ligada", () => {
    expect(externalEffectsAllowedFrom({ ...DEMO, VITE_FLAG_EXTERNAL_EFFECTS: "true" })).toBe(false);
  });

  it("bloqueia em TEST/piloto, mesmo com a flag ligada", () => {
    expect(externalEffectsAllowedFrom({ ...TEST_STAGE, VITE_FLAG_EXTERNAL_EFFECTS: "true" })).toBe(
      false,
    );
  });

  it("bloqueia em PRODUCTION sem a flag explícita", () => {
    expect(externalEffectsAllowedFrom(PROD)).toBe(false);
  });

  it("permite SOMENTE em PRODUCTION com a flag explicitamente 'true'", () => {
    expect(externalEffectsAllowedFrom(PROD_RELEASED)).toBe(true);
  });

  it("qualquer valor de flag diferente de 'true' bloqueia", () => {
    for (const raw of ["TRUE", "1", "yes", "on", " true", ""]) {
      expect(externalEffectsAllowedFrom({ ...PROD, VITE_FLAG_EXTERNAL_EFFECTS: raw })).toBe(false);
    }
  });
});

describe("assertExternalEffectAllowedFrom — lança, não retorna false", () => {
  it("lança em ambiente de demonstração, com canal e ambiente na mensagem", () => {
    try {
      assertExternalEffectAllowedFrom(DEMO, "email");
      throw new Error("deveria ter lancado");
    } catch (e) {
      expect(e).toBeInstanceOf(ExternalEffectBlockedError);
      const err = e as ExternalEffectBlockedError;
      expect(err.channel).toBe("email");
      expect(err.environment).toBe("DEMO");
      expect(err.message).toContain("external_effect_blocked");
    }
  });

  it("bloqueia todos os canais em DEMO", () => {
    for (const channel of [
      "email",
      "sms",
      "whatsapp",
      "billing_charge",
      "customer_webhook",
      "corporate_integration",
    ] as const) {
      expect(() => assertExternalEffectAllowedFrom(DEMO, channel)).toThrow(
        ExternalEffectBlockedError,
      );
    }
  });

  it("não lança em PRODUCTION liberada", () => {
    expect(() => assertExternalEffectAllowedFrom(PROD_RELEASED, "email")).not.toThrow();
  });
});
