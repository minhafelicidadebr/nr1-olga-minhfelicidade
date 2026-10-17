import {
  enabledRealOperationFlagsFrom,
  productStageFrom,
  type EnvSource,
  type ProductStage,
  type RealOperationFlag,
} from "./flags";

// Conteúdo do banner global de estágio (puro e testável).
//
// Regra de derivação:
//  - rótulo e mensagem de ESTÁGIO vêm somente de `productStage`;
//  - o estado das flags de operação real aparece em uma nota SEPARADA e neutra;
//  - nenhuma flag altera o estágio exibido e a exibição não concede permissão
//    (as flags continuam independentes e fail-closed em `flags.ts`).

export type StageBannerContent = {
  stage: Exclude<ProductStage, "producao">;
  label: string;
  short: string;
  message: string;
  controlsNote: string | null;
};

/** Rótulo do estágio DECLARADO. Flags não alteram o rótulo e nenhum rótulo promove piloto. */
export function stageBannerLabel(stage: ProductStage): string {
  switch (stage) {
    case "demo_sintetica":
      return "DEMO SINTÉTICA";
    case "piloto":
      return "PILOTO CONTROLADO";
    case "producao":
      return "PRODUÇÃO";
  }
}

const STAGE_COPY: Record<Exclude<ProductStage, "producao">, { short: string; message: string }> = {
  demo_sintetica: {
    short: "Dados sintéticos · não use dados reais",
    message:
      "Ambiente de demonstração com dados sintéticos. Não colete nem insira dados reais de trabalhadores. Métricas, riscos e documentos são ilustrativos e não constituem avaliação NR-1.",
  },
  piloto: {
    short: "Ambiente restrito",
    message:
      "Estágio piloto declarado. O estágio não abre nenhum gate de campanha, risco, documentos, licença ou revisão: cada um depende de seus próprios registros. Use somente dados sintéticos; o estágio não autoriza coleta real.",
  },
};

const CONTROL_LABELS: Record<RealOperationFlag, string> = {
  FLAG_REAL_CAMPAIGNS: "campanhas reais",
  FLAG_RISK_ENGINE: "motor de risco",
  FLAG_OFFICIAL_DOCUMENTS: "documentos oficiais",
};

/** Estado das flags, em linguagem neutra; `null` quando nenhuma está habilitada. */
export function stageBannerControlsNote(enabled: readonly RealOperationFlag[]): string | null {
  if (enabled.length === 0) return null;
  const names = enabled.map((flag) => CONTROL_LABELS[flag]).join(", ");
  return `Configuração do ambiente: ${names} habilitado(s) por flag. As flags são independentes do estágio declarado e não substituem autorização, revisão ou registros documentais.`;
}

/** Conteúdo do banner; `null` em produção (o banner não é exibido). */
export function stageBannerContent(
  stage: ProductStage,
  enabled: readonly RealOperationFlag[],
): StageBannerContent | null {
  if (stage === "producao") return null;
  return {
    stage,
    label: stageBannerLabel(stage),
    ...STAGE_COPY[stage],
    controlsNote: stageBannerControlsNote(enabled),
  };
}

/** Versão injetável (testes): estágio e flags lidos de uma mesma fonte de ambiente. */
export function stageBannerContentFrom(env: EnvSource): StageBannerContent | null {
  return stageBannerContent(productStageFrom(env), enabledRealOperationFlagsFrom(env));
}
