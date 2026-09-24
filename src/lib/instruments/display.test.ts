import { describe, it, expect } from "vitest";
import {
  CYCLE_INSTRUMENTS,
  describeInstrument,
  estimateMinutes,
  instrumentShortLabel,
  listInstrumentOptions,
} from "./display";
import { DEMO_INSTRUMENT } from "./demo-instrument";
import { getInstrument } from "./registry";
import { COPSOQ2_BR_SHORT_VERSION_ID } from "./copsoq2-br-short";

describe("mapeamento enum → Registry", () => {
  it("copsoq_short resolve um manifesto real no Registry", () => {
    // Guarda contra typo no code: se o mapeamento quebrar, registryItemCount
    // vira null e a UI passaria a esconder a informação silenciosamente.
    const d = describeInstrument("copsoq_short");
    expect(d.registryItemCount).not.toBeNull();
    expect(d.registryItemCount).toBeGreaterThan(0);
  });

  it("copsoq_medium resolve um manifesto real no Registry", () => {
    const d = describeInstrument("copsoq_medium");
    expect(d.registryItemCount).not.toBeNull();
    expect(d.registryItemCount).toBeGreaterThan(0);
  });

  it("a contagem vem do manifesto, não de literal na UI", () => {
    const curto = getInstrument("copsoq2_curto_pt_v1");
    const medio = getInstrument("copsoq2_medio_pt_v1");
    expect(curto).toBeDefined();
    expect(medio).toBeDefined();
    expect(describeInstrument("copsoq_short").registryItemCount).toBe(curto!.items.length);
    expect(describeInstrument("copsoq_medium").registryItemCount).toBe(medio!.items.length);
  });

  it("o médio tem mais itens que o curto", () => {
    const curto = describeInstrument("copsoq_short").registryItemCount!;
    const medio = describeInstrument("copsoq_medium").registryItemCount!;
    expect(medio).toBeGreaterThan(curto);
  });

  it("copsoq_long e copsoq_iii_brasil não têm manifesto registrado", () => {
    expect(describeInstrument("copsoq_long").registryItemCount).toBeNull();
    expect(describeInstrument("copsoq_iii_brasil").registryItemCount).toBeNull();
  });
});

describe("honestidade do rótulo — nenhuma opção promete coleta que não entrega", () => {
  it("nenhuma opção é usável em campanha real hoje", () => {
    // Nenhum manifesto está production_approved (ADR-0001). Se algum dia
    // estiver, este teste falha e obriga revisão consciente.
    for (const opt of listInstrumentOptions()) {
      expect(opt.usableForRealCampaign).toBe(false);
    }
  });

  it("sem binding, as opções COPSOQ são nominais e renderizam o DEMO", () => {
    for (const v of [
      "copsoq_short",
      "copsoq_medium",
      "copsoq_long",
      "copsoq_iii_brasil",
    ] as const) {
      const d = describeInstrument(v, null);
      expect(d.nominalOnly).toBe(true);
      expect(d.effectiveItemCount).toBe(DEMO_INSTRUMENT.items.length);
      expect(d.effectiveManifestName).toBe(DEMO_INSTRUMENT.name);
    }
  });

  it("o hint de opção nominal informa quantos itens serão respondidos de fato", () => {
    const d = describeInstrument("copsoq_medium", null);
    expect(d.hint).toContain(String(DEMO_INSTRUMENT.items.length));
    expect(d.hint).toMatch(/demonstra/i);
  });

  it("o hint de opção nominal revela o status do manifesto governado", () => {
    const d = describeInstrument("copsoq_short", null);
    expect(d.hint).toMatch(/in_review|draft|demo|retired/);
    expect(d.hint).toMatch(/ainda não pode coletar/i);
  });

  it("quando não há manifesto, o hint diz isso em vez de inventar número", () => {
    const d = describeInstrument("copsoq_long", null);
    expect(d.hint).toMatch(/não há manifesto registrado/i);
    // Não deve aparecer nenhuma promessa de 119 itens.
    expect(d.hint).not.toContain("119");
  });

  it("nenhum hint contém as contagens hardcoded que a UI prometia antes", () => {
    // A UI antiga dizia 41q/76q/119q como se o respondente fosse vê-las.
    for (const opt of listInstrumentOptions(null)) {
      expect(opt.hint).not.toMatch(/\b119\b/);
    }
  });
});

describe("caminho governado (com binding)", () => {
  it("com binding resolvido, usa o manifesto vinculado e deixa de ser nominal", () => {
    const d = describeInstrument("copsoq_short", DEMO_INSTRUMENT.id);
    expect(d.nominalOnly).toBe(false);
    expect(d.effectiveItemCount).toBe(DEMO_INSTRUMENT.items.length);
    expect(d.effectiveManifestName).toBe(DEMO_INSTRUMENT.name);
    expect(d.status).toBe(DEMO_INSTRUMENT.status);
  });

  it("binding para manifesto não aprovado não libera coleta real", () => {
    const d = describeInstrument("copsoq_short", DEMO_INSTRUMENT.id);
    expect(d.usableForRealCampaign).toBe(false);
  });

  it("binding inexistente cai no caminho legado, sem quebrar", () => {
    const d = describeInstrument("copsoq_short", "versao_que_nao_existe");
    expect(d.nominalOnly).toBe(true);
    expect(d.effectiveItemCount).toBe(DEMO_INSTRUMENT.items.length);
  });
});

describe("SRQ-20", () => {
  it("tem 20 itens e fica fora do Registry", () => {
    const d = describeInstrument("srq20");
    expect(d.effectiveItemCount).toBe(20);
    expect(d.registryItemCount).toBeNull();
    expect(d.nominalOnly).toBe(false);
  });

  it("o hint deixa claro que está fora do motor de risco", () => {
    expect(describeInstrument("srq20").hint).toMatch(/fora do motor de risco/i);
  });

  it("não é usável em campanha real", () => {
    expect(describeInstrument("srq20").usableForRealCampaign).toBe(false);
  });
});

describe("estimateMinutes", () => {
  it("cresce com o número de itens", () => {
    expect(estimateMinutes(76)).toBeGreaterThan(estimateMinutes(41));
    expect(estimateMinutes(41)).toBeGreaterThan(estimateMinutes(16));
  });

  it("nunca retorna zero", () => {
    expect(estimateMinutes(0)).toBe(1);
    expect(estimateMinutes(1)).toBe(1);
  });
});

describe("listInstrumentOptions / instrumentShortLabel", () => {
  it("cobre todas as opções do enum, sem duplicar", () => {
    const opts = listInstrumentOptions();
    expect(opts).toHaveLength(CYCLE_INSTRUMENTS.length);
    expect(new Set(opts.map((o) => o.value)).size).toBe(CYCLE_INSTRUMENTS.length);
  });

  it("toda opção tem label e hint preenchidos", () => {
    for (const o of listInstrumentOptions()) {
      expect(o.label.trim().length).toBeGreaterThan(0);
      expect(o.hint.trim().length).toBeGreaterThan(0);
      expect(o.effectiveItemCount).toBeGreaterThan(0);
    }
  });

  it("instrumentShortLabel devolve o valor cru para enum desconhecido", () => {
    expect(instrumentShortLabel("copsoq_short")).toMatch(/COPSOQ/);
    expect(instrumentShortLabel("valor_estranho")).toBe("valor_estranho");
  });

  it("cada valor do enum tem um rótulo distinto", () => {
    // As funções locais que este módulo substituiu usavam `else → médio`, então
    // `srq20` e `copsoq_iii_brasil` apareciam rotulados como "COPSOQ II médio".
    const labels = CYCLE_INSTRUMENTS.map((v) => instrumentShortLabel(v));
    expect(new Set(labels).size).toBe(CYCLE_INSTRUMENTS.length);
  });

  it("srq20 nunca é rotulado como COPSOQ", () => {
    expect(instrumentShortLabel("srq20")).not.toMatch(/COPSOQ/i);
    expect(instrumentShortLabel("srq20")).toMatch(/SRQ-20/);
  });

  it("copsoq_iii_brasil não é confundido com a versão média", () => {
    expect(instrumentShortLabel("copsoq_iii_brasil")).not.toMatch(/m[ée]di/i);
    expect(instrumentShortLabel("copsoq_iii_brasil")).toMatch(/III/);
  });
});

describe("MICRO-WAVE 28 — UI truth for the canonical BR Short binding", () => {
  it("copsoq_short bound to COPSOQ2_BR_SHORT_VERSION_ID shows 40 items / 23 dimensions, never 16", () => {
    const d = describeInstrument("copsoq_short", COPSOQ2_BR_SHORT_VERSION_ID);
    expect(d.effectiveItemCount).toBe(40);
    expect(d.effectiveDimensionCount).toBe(23);
    expect(d.effectiveItemCount).not.toBe(DEMO_INSTRUMENT.items.length);
  });

  it("copsoq_short bound to the canonical version is never presented as nominal/demo", () => {
    const d = describeInstrument("copsoq_short", COPSOQ2_BR_SHORT_VERSION_ID);
    expect(d.nominalOnly).toBe(false);
    expect(d.hint).not.toMatch(/Responde \d+ itens \(demonstra/i);
    expect(d.effectiveManifestName).not.toBe(DEMO_INSTRUMENT.name);
  });

  it("the canonical binding is still not usable for a real campaign (in_review, no promotion)", () => {
    const d = describeInstrument("copsoq_short", COPSOQ2_BR_SHORT_VERSION_ID);
    expect(d.usableForRealCampaign).toBe(false);
    expect(d.status).toBe("in_review");
  });

  it("without a binding, copsoq_short still falls back honestly to the demo's own 16-item metadata", () => {
    const d = describeInstrument("copsoq_short", null);
    expect(d.nominalOnly).toBe(true);
    expect(d.effectiveItemCount).toBe(DEMO_INSTRUMENT.items.length);
    expect(d.effectiveItemCount).toBe(16);
  });
});
