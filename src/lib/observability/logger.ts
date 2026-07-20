// ─────────────────────────────────────────────────────────────────────────────
// Observabilidade (Onda 5) — logging estruturado com redação de segredos/PII.
// ─────────────────────────────────────────────────────────────────────────────
// Emite JSON de uma linha (amigável a coletores). NUNCA loga valores de chaves
// sensíveis (tokens, senhas, respostas de trabalhadores). Redação fail-safe:
// qualquer chave que "pareça" sensível é mascarada. Ref.: PLANO §12.4.
// ─────────────────────────────────────────────────────────────────────────────

export type LogLevel = "debug" | "info" | "warn" | "error";

const SENSITIVE_KEY =
  /(token|secret|password|senha|authorization|api[-_]?key|cookie|answers|payload|email|cpf|cnpj)/i;
const REDACTED = "[REDACTED]";

/** Redige recursivamente valores de chaves sensíveis. Puro e determinístico. */
export function redact(value: unknown, depth = 0): unknown {
  if (depth > 6) return "[MAX_DEPTH]";
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = SENSITIVE_KEY.test(k) ? REDACTED : redact(v, depth + 1);
  }
  return out;
}

export type LogFields = Record<string, unknown>;

function emit(level: LogLevel, message: string, fields?: LogFields) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    message,
    ...(fields ? (redact(fields) as LogFields) : {}),
  };
  const line = JSON.stringify(entry);
  // eslint-disable-next-line no-console
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const logger = {
  debug: (m: string, f?: LogFields) => emit("debug", m, f),
  info: (m: string, f?: LogFields) => emit("info", m, f),
  warn: (m: string, f?: LogFields) => emit("warn", m, f),
  error: (m: string, f?: LogFields) => emit("error", m, f),
};

// ── Métricas simples (contadores em memória; base para exportação futura) ────
const counters = new Map<string, number>();

/** Incrementa um contador nomeado (ex.: "submit_response.ok"). */
export function incr(metric: string, by = 1): void {
  counters.set(metric, (counters.get(metric) ?? 0) + by);
}

/** Snapshot dos contadores (para healthcheck/observabilidade). */
export function metricsSnapshot(): Record<string, number> {
  return Object.fromEntries(counters);
}

/** Reset (uso em testes). */
export function resetMetrics(): void {
  counters.clear();
}
