import { describe, it, expect, vi, afterEach } from "vitest";
import {
  validateManifest,
  getInstrument,
  listInstruments,
  assertUsableForRealCampaign,
  assertVersionUsableForRealCampaign,
  registerInstrument,
  getInstrumentByVersionId,
  DEMO_INSTRUMENT_CODE,
} from "./registry";
import { flags } from "@/lib/flags";
import { DEMO_INSTRUMENT } from "./demo-instrument";
import { computeReleaseHash, canonicalize } from "./releaseHash";
import type { InstrumentManifest } from "./types";

/** Constrói um manifesto sintético válido, isolado por prefixo único para
 * não colidir com o DEMO_INSTRUMENT nem com outros testes deste arquivo. */
function buildSyntheticManifest(overrides: Partial<InstrumentManifest> = {}): InstrumentManifest {
  return {
    id: "test_registry_id_1",
    code: "test_registry_code_1",
    name: "Manifesto sintético de teste",
    description: "",
    version: "1.0.0",
    status: "draft",
    license: {
      name: "Licença sintética de teste",
      holder: "Detentor sintético de teste",
      source: "Fonte sintética de teste",
      adaptationNotes: "",
    },
    scales: [
      {
        id: "test_registry_scale_1",
        name: "Escala sintética",
        type: "ordinal",
        points: [
          { value: 0, label: "Nunca" },
          { value: 100, label: "Sempre" },
        ],
      },
    ],
    dimensions: [
      { key: "test_registry_dim_1", label: "Dimensão sintética", help: "", polarity: "positive" },
    ],
    items: [
      {
        id: "test_registry_item_1",
        dimensionKey: "test_registry_dim_1",
        text: "Item sintético de teste",
        scaleId: "test_registry_scale_1",
        reverseScored: false,
      },
    ],
    scoring: {
      method: "mean_by_dimension",
      normalizedRange: [0, 100],
      missingData: { minItemsPerDimension: 1, policy: "exclude" },
    },
    approvals: [],
    changelog: [],
    ...overrides,
  };
}

describe("registry", () => {
  // Restaura spies em `flags` (usados nos testes de gate) para não vazar entre casos.
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("valida o manifesto de demo contra o schema", () => {
    expect(() => validateManifest(DEMO_INSTRUMENT)).not.toThrow();
  });

  it("rejeita manifesto com item apontando para dimensão inexistente", () => {
    const bad = {
      ...DEMO_INSTRUMENT,
      items: [
        {
          id: "x",
          dimensionKey: "nao_existe",
          text: "t",
          scaleId: DEMO_INSTRUMENT.scales[0].id,
          reverseScored: false,
        },
      ],
    };
    expect(() => validateManifest(bad)).toThrow();
  });

  it("resolve e lista instrumentos", () => {
    expect(getInstrument(DEMO_INSTRUMENT_CODE)?.code).toBe(DEMO_INSTRUMENT_CODE);
    expect(listInstruments().length).toBeGreaterThanOrEqual(1);
  });

  it("bloqueia uso do instrumento demo em campanha real (fail-closed)", () => {
    // Demo não é production_approved E flags de campanha real estão off por padrão.
    expect(() => assertUsableForRealCampaign(DEMO_INSTRUMENT_CODE)).toThrow(/not_approved/);
  });

  it("lança para instrumento inexistente", () => {
    expect(() => assertUsableForRealCampaign("inexistente_v9")).toThrow(/not_found/);
  });

  it("getInstrumentByVersionId resolve o DEMO_INSTRUMENT pelo seu id", () => {
    expect(getInstrumentByVersionId(DEMO_INSTRUMENT.id)).toEqual(DEMO_INSTRUMENT);
  });

  it("getInstrumentByVersionId retorna undefined (sem fallback) para id inexistente", () => {
    expect(getInstrumentByVersionId("test_registry_versao_inexistente")).toBeUndefined();
  });

  it("registerInstrument adiciona um manifesto sintético resolvível por getInstrument e getInstrumentByVersionId", () => {
    const synthetic = buildSyntheticManifest({
      id: "test_registry_register_ok",
      code: "test_registry_register_ok_code",
    });
    registerInstrument(synthetic);
    expect(getInstrumentByVersionId("test_registry_register_ok")).toEqual(synthetic);
    expect(getInstrument("test_registry_register_ok_code")).toEqual(synthetic);
  });

  it("registerInstrument lança ao tentar registrar um id já existente", () => {
    const synthetic = buildSyntheticManifest({
      id: "test_registry_duplicado",
      code: "test_registry_duplicado_code_1",
    });
    registerInstrument(synthetic);
    const duplicate = buildSyntheticManifest({
      id: "test_registry_duplicado",
      code: "test_registry_duplicado_code_2",
    });
    expect(() => registerInstrument(duplicate)).toThrow(/instrument_already_registered/);
  });

  it("registerInstrument propaga o erro de validateManifest para manifesto estruturalmente inválido", () => {
    const invalid = {
      ...buildSyntheticManifest({ id: "test_registry_invalido" }),
      items: [
        {
          id: "test_registry_invalido_item",
          dimensionKey: "dimensao_inexistente",
          text: "t",
          scaleId: "test_registry_scale_1",
          reverseScored: false,
        },
      ],
    };
    expect(() => registerInstrument(invalid as unknown as InstrumentManifest)).toThrow();
  });

  it("assertVersionUsableForRealCampaign lança instrument_not_found para versionId inexistente", () => {
    expect(() =>
      assertVersionUsableForRealCampaign("test_registry_gate_versao_inexistente"),
    ).toThrow(/instrument_not_found/);
  });

  it("assertVersionUsableForRealCampaign lança instrument_not_approved para o DEMO_INSTRUMENT (status demo)", () => {
    expect(() => assertVersionUsableForRealCampaign(DEMO_INSTRUMENT.id)).toThrow(
      /instrument_not_approved/,
    );
  });

  it("assertVersionUsableForRealCampaign lança real_campaigns_disabled para manifesto production_approved com flag off (fail-closed)", () => {
    // O gate depende de `flags.realCampaigns`, que lê `import.meta.env` — e o
    // Vite inlina esse objeto em tempo de transformação, tornando-o imutável em
    // runtime. Um `.env` local com VITE_FLAG_REAL_CAMPAIGNS="true" faria este
    // caso passar batido. O spy no getter garante que estamos realmente
    // exercitando o caminho "flag desligada", independente do ambiente.
    vi.spyOn(flags, "realCampaigns", "get").mockReturnValue(false);

    const approved = buildSyntheticManifest({
      id: "test_registry_gate_approved",
      code: "test_registry_gate_approved_code",
      status: "production_approved",
    });
    registerInstrument(approved);
    expect(() => assertVersionUsableForRealCampaign("test_registry_gate_approved")).toThrow(
      /real_campaigns_disabled/,
    );
  });

  it("assertVersionUsableForRealCampaign permite manifesto production_approved com flag on", () => {
    // Contraparte do caso acima: com a flag ligada, o gate deixa passar e
    // devolve o manifesto. Antes não havia cobertura do caminho autorizado.
    vi.spyOn(flags, "realCampaigns", "get").mockReturnValue(true);

    const approved = buildSyntheticManifest({
      id: "test_registry_gate_approved_on",
      code: "test_registry_gate_approved_on_code",
      status: "production_approved",
    });
    registerInstrument(approved);
    const resolved = assertVersionUsableForRealCampaign("test_registry_gate_approved_on");
    expect(resolved.id).toBe("test_registry_gate_approved_on");
  });
});

describe("releaseHash", () => {
  it("canonicalize é estável independente da ordem das chaves", () => {
    expect(canonicalize({ a: 1, b: 2 })).toBe(canonicalize({ b: 2, a: 1 }));
  });

  it("hash é determinístico para o mesmo manifesto", async () => {
    const h1 = await computeReleaseHash(DEMO_INSTRUMENT);
    const h2 = await computeReleaseHash(DEMO_INSTRUMENT);
    expect(h1).toBe(h2);
    expect(h1).toMatch(/^[0-9a-f]{64}$/);
  });

  it("hash muda quando o conteúdo científico muda", async () => {
    const base = await computeReleaseHash(DEMO_INSTRUMENT);
    const mutated = {
      ...DEMO_INSTRUMENT,
      items: DEMO_INSTRUMENT.items.map((it, i) => (i === 0 ? { ...it, text: "alterado" } : it)),
    };
    const after = await computeReleaseHash(mutated);
    expect(after).not.toBe(base);
  });

  it("hash NÃO muda quando apenas changelog/approvals mudam", async () => {
    const base = await computeReleaseHash(DEMO_INSTRUMENT);
    const meta = { ...DEMO_INSTRUMENT, changelog: ["nota nova"], approvals: [] };
    const after = await computeReleaseHash(meta);
    expect(after).toBe(base);
  });
});
