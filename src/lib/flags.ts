// ─────────────────────────────────────────────────────────────────────────────
// Feature Flags — Onda 0 (Contenção e Verdade)
// ─────────────────────────────────────────────────────────────────────────────
// Política: FAIL-CLOSED. Toda operação real (que toca dados de trabalhadores,
// scoring, classificação de risco, geração de documentos "conformes" ou cobrança)
// está DESLIGADA por padrão e só pode ser habilitada explicitamente via variável
// de ambiente APÓS o fechamento dos bloqueadores P0 documentados em
// PRODUCTION_READINESS.md.
//
// Enquanto o núcleo científico, de privacidade e de risco não for reconstruído
// e validado, o produto opera exclusivamente em modo DEMO SINTÉTICA.
//
// Ref.: PLANO-ELEVACAO-180-APP-C-SAAS-PREMIUM §4 (Onda 0) e §15 (Backlog P0).
//
// TESTABILIDADE (28/07/2026): as funções puras `readFlagFrom`, `productStageFrom`
// e `isSyntheticDemoFrom` recebem a fonte de ambiente por parâmetro. Isso existe
// porque o Vite INLINA `import.meta.env` como objeto literal em tempo de
// transformação — cada módulo carrega sua própria cópia congelada, e nenhum
// stub de runtime (`vi.stubEnv`, delete na chave) consegue alterar o que este
// módulo vê. Sem injeção, o invariante fail-closed é intestável.
// ─────────────────────────────────────────────────────────────────────────────

/** Fonte de variáveis de ambiente (injetável para teste). */
export type EnvSource = Record<string, string | undefined>;

export const PRODUCT_STAGES = ["demo_sintetica", "piloto", "producao"] as const;
export type ProductStage = (typeof PRODUCT_STAGES)[number];

/** Ambiente real: `import.meta.env` (cliente Vite) + `process.env` (servidor). */
function ambientEnv(): EnvSource {
  const viteEnv =
    typeof import.meta !== "undefined" &&
    (import.meta as ImportMeta & { env?: Record<string, string> }).env
      ? (import.meta as ImportMeta & { env?: Record<string, string> }).env
      : undefined;
  const processEnv = typeof process !== "undefined" && process.env ? process.env : undefined;
  return { ...(processEnv as EnvSource | undefined), ...(viteEnv as EnvSource | undefined) };
}

/**
 * Lê uma flag booleana de uma fonte de ambiente. Retorna `false` para qualquer
 * valor que não seja exatamente a string "true" (fail-closed). O prefixo
 * `VITE_` tem precedência, espelhando o que o cliente enxerga.
 */
export function readFlagFrom(env: EnvSource, name: string): boolean {
  const raw = env[`VITE_${name}`] ?? env[name];
  return raw === "true";
}

/**
 * Lê uma flag booleana do ambiente. Retorna `false` para qualquer valor que não
 * seja exatamente a string "true" (fail-closed). Funciona tanto no cliente
 * (import.meta.env com prefixo VITE_) quanto no servidor (process.env).
 */
function readFlag(name: string): boolean {
  return readFlagFrom(ambientEnv(), name);
}

/** Resolve o estágio do produto a partir de uma fonte de ambiente. */
export function productStageFrom(env: EnvSource): ProductStage {
  const raw = env.VITE_PRODUCT_STAGE ?? env.PRODUCT_STAGE;
  if (raw === "piloto" || raw === "producao") return raw;
  return "demo_sintetica";
}

/**
 * Estágio declarado do produto. Controla o banner global de verdade.
 * Valores: "demo_sintetica" (padrão) | "piloto" | "producao".
 */
export function productStage(): ProductStage {
  return productStageFrom(ambientEnv());
}

/** Nomes das flags que liberam operação real (usado pelo gate de demo). */
const REAL_OPERATION_FLAGS = [
  "FLAG_REAL_CAMPAIGNS",
  "FLAG_RISK_ENGINE",
  "FLAG_OFFICIAL_DOCUMENTS",
] as const;

/** Versão injetável de `isSyntheticDemo`. */
export function isSyntheticDemoFrom(env: EnvSource): boolean {
  return (
    productStageFrom(env) === "demo_sintetica" &&
    REAL_OPERATION_FLAGS.every((f) => !readFlagFrom(env, f))
  );
}

export const flags = {
  /** Permite ABRIR campanhas/ciclos que coletam respostas de trabalhadores reais. */
  get realCampaigns(): boolean {
    return readFlag("FLAG_REAL_CAMPAIGNS");
  },
  /** Permite executar o motor de classificação de risco (compute_cycle_risk). */
  get riskEngine(): boolean {
    return readFlag("FLAG_RISK_ENGINE");
  },
  /** Permite gerar documentos "oficiais" (não-demo) com selo de conformidade. */
  get officialDocuments(): boolean {
    return readFlag("FLAG_OFFICIAL_DOCUMENTS");
  },
  /** Permite auto-atribuição pública de papel manager por código de convite. */
  get publicManagerSelfSignup(): boolean {
    return readFlag("FLAG_PUBLIC_MANAGER_SELF_SIGNUP");
  },
  /** Habilita cobrança / billing SaaS. */
  get billing(): boolean {
    return readFlag("FLAG_BILLING");
  },
} as const;

/** Conveniência: estamos em modo demo sintética (nenhuma operação real liberada)? */
export function isSyntheticDemo(): boolean {
  return isSyntheticDemoFrom(ambientEnv());
}
