import { describe, it, expect } from "vitest";
import { isSyntheticDemoFrom, productStageFrom, readFlagFrom, type EnvSource } from "./flags";

// Garantia central da Onda 0: TODAS as operações reais estão desligadas por
// padrão (fail-closed). Este teste falha se a lógica de leitura passar a aceitar
// qualquer coisa além da string exata "true".
//
// POR QUE INJEÇÃO E NÃO STUB DE AMBIENTE (28/07/2026): o Vite inlina
// `import.meta.env` como objeto literal em tempo de transformação, então
// `flags.ts` carrega uma cópia congelada. Nem `vi.stubEnv` nem `delete` na
// chave em runtime alteram o que o módulo enxerga — verificado empiricamente.
// A versão anterior deste teste limpava apenas `process.env` e passava por
// acidente: com um `.env` local definindo `VITE_FLAG_*="true"`, os cinco casos
// quebravam. Testar as funções puras com ambiente injetado é hermético e ainda
// cobre o canal `VITE_`, que antes não tinha cobertura alguma.

const EMPTY: EnvSource = {};

const ALL_FLAGS = [
  "FLAG_REAL_CAMPAIGNS",
  "FLAG_RISK_ENGINE",
  "FLAG_OFFICIAL_DOCUMENTS",
  "FLAG_PUBLIC_MANAGER_SELF_SIGNUP",
  "FLAG_BILLING",
] as const;

describe("readFlagFrom — fail-closed", () => {
  it("ambiente vazio deixa todas as flags desligadas", () => {
    for (const f of ALL_FLAGS) {
      expect(readFlagFrom(EMPTY, f)).toBe(false);
    }
  });

  it("apenas a string exata 'true' habilita", () => {
    expect(readFlagFrom({ FLAG_RISK_ENGINE: "true" }, "FLAG_RISK_ENGINE")).toBe(true);
  });

  it("qualquer outro valor é tratado como desligado", () => {
    for (const raw of ["1", "yes", "TRUE", "True", "on", " true", "true ", "", "false"]) {
      expect(readFlagFrom({ FLAG_RISK_ENGINE: raw }, "FLAG_RISK_ENGINE")).toBe(false);
      expect(readFlagFrom({ VITE_FLAG_RISK_ENGINE: raw }, "FLAG_RISK_ENGINE")).toBe(false);
    }
  });

  it("undefined e chave ausente ficam desligados", () => {
    expect(readFlagFrom({ FLAG_BILLING: undefined }, "FLAG_BILLING")).toBe(false);
    expect(readFlagFrom({}, "FLAG_BILLING")).toBe(false);
  });

  it("o canal VITE_ habilita — cobre o caminho do cliente", () => {
    expect(readFlagFrom({ VITE_FLAG_RISK_ENGINE: "true" }, "FLAG_RISK_ENGINE")).toBe(true);
  });

  it("VITE_ tem precedência sobre a variável sem prefixo", () => {
    expect(readFlagFrom({ VITE_FLAG_BILLING: "true", FLAG_BILLING: "false" }, "FLAG_BILLING")).toBe(
      true,
    );
    expect(readFlagFrom({ VITE_FLAG_BILLING: "false", FLAG_BILLING: "true" }, "FLAG_BILLING")).toBe(
      false,
    );
  });

  it("uma flag ligada não liga as outras", () => {
    const env: EnvSource = { FLAG_BILLING: "true" };
    expect(readFlagFrom(env, "FLAG_BILLING")).toBe(true);
    for (const f of ALL_FLAGS.filter((x) => x !== "FLAG_BILLING")) {
      expect(readFlagFrom(env, f)).toBe(false);
    }
  });
});

describe("productStageFrom", () => {
  it("estágio padrão é demo_sintetica", () => {
    expect(productStageFrom(EMPTY)).toBe("demo_sintetica");
  });

  it("estágio inválido cai para demo_sintetica", () => {
    expect(productStageFrom({ PRODUCT_STAGE: "qualquer" })).toBe("demo_sintetica");
    expect(productStageFrom({ VITE_PRODUCT_STAGE: "prod" })).toBe("demo_sintetica");
    expect(productStageFrom({ VITE_PRODUCT_STAGE: "" })).toBe("demo_sintetica");
  });

  it("estágios válidos são reconhecidos nos dois canais", () => {
    expect(productStageFrom({ VITE_PRODUCT_STAGE: "piloto" })).toBe("piloto");
    expect(productStageFrom({ VITE_PRODUCT_STAGE: "producao" })).toBe("producao");
    expect(productStageFrom({ PRODUCT_STAGE: "piloto" })).toBe("piloto");
  });

  it("VITE_ tem precedência", () => {
    expect(
      productStageFrom({ VITE_PRODUCT_STAGE: "producao", PRODUCT_STAGE: "demo_sintetica" }),
    ).toBe("producao");
  });
});

describe("isSyntheticDemoFrom", () => {
  it("true quando nada está habilitado", () => {
    expect(isSyntheticDemoFrom(EMPTY)).toBe(true);
  });

  it("false se qualquer operação real for liberada", () => {
    for (const f of ["FLAG_REAL_CAMPAIGNS", "FLAG_RISK_ENGINE", "FLAG_OFFICIAL_DOCUMENTS"]) {
      expect(isSyntheticDemoFrom({ [f]: "true" })).toBe(false);
    }
  });

  it("false fora do estágio demo_sintetica", () => {
    expect(isSyntheticDemoFrom({ VITE_PRODUCT_STAGE: "piloto" })).toBe(false);
    expect(isSyntheticDemoFrom({ VITE_PRODUCT_STAGE: "producao" })).toBe(false);
  });

  it("billing e self-signup não afetam o gate de demo sintética", () => {
    // Não tocam dado de trabalhador nem produzem documento/classificação.
    expect(isSyntheticDemoFrom({ FLAG_BILLING: "true" })).toBe(true);
    expect(isSyntheticDemoFrom({ FLAG_PUBLIC_MANAGER_SELF_SIGNUP: "true" })).toBe(true);
  });
});
