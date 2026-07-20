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
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Lê uma flag booleana do ambiente. Retorna `false` para qualquer valor que não
 * seja exatamente a string "true" (fail-closed). Funciona tanto no cliente
 * (import.meta.env com prefixo VITE_) quanto no servidor (process.env).
 */
function readFlag(name: string): boolean {
  // Cliente (Vite): apenas variáveis com prefixo VITE_ são expostas.
  const viteEnv =
    typeof import.meta !== "undefined" &&
    (import.meta as ImportMeta & { env?: Record<string, string> }).env
      ? (import.meta as ImportMeta & { env?: Record<string, string> }).env
      : undefined;
  const fromVite = viteEnv?.[`VITE_${name}`];

  // Servidor (Node / Cloudflare Worker).
  const fromProcess = typeof process !== "undefined" && process.env ? process.env[name] : undefined;

  const raw = fromVite ?? fromProcess;
  return raw === "true";
}

/**
 * Estágio declarado do produto. Controla o banner global de verdade.
 * Valores: "demo_sintetica" (padrão) | "piloto" | "producao".
 */
export function productStage(): "demo_sintetica" | "piloto" | "producao" {
  const viteEnv =
    typeof import.meta !== "undefined" &&
    (import.meta as ImportMeta & { env?: Record<string, string> }).env
      ? (import.meta as ImportMeta & { env?: Record<string, string> }).env
      : undefined;
  const raw =
    viteEnv?.VITE_PRODUCT_STAGE ??
    (typeof process !== "undefined" && process.env ? process.env.PRODUCT_STAGE : undefined);
  if (raw === "piloto" || raw === "producao") return raw;
  return "demo_sintetica";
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
  return (
    productStage() === "demo_sintetica" &&
    !flags.realCampaigns &&
    !flags.riskEngine &&
    !flags.officialDocuments
  );
}
