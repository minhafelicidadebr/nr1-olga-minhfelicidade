import type { InstrumentManifest } from "./types";

// ─────────────────────────────────────────────────────────────────────────────
// Release hash — integridade de versão do instrumento (Onda 1).
// ─────────────────────────────────────────────────────────────────────────────
// Gera um hash determinístico do conteúdo científico do manifesto (itens,
// escalas, dimensões, polaridades, scoring). Muda se o instrumento mudar —
// exigindo nova aprovação. Ignora campos não-científicos (changelog, approvals).
// ─────────────────────────────────────────────────────────────────────────────

/** Serialização canônica: chaves ordenadas, sem espaços. */
export function canonicalize(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(",")}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalize(obj[k])}`).join(",")}}`;
}

/** Extrai apenas a substância científica que define a versão. */
export function scientificCore(m: InstrumentManifest) {
  return {
    code: m.code,
    version: m.version,
    scales: m.scales,
    dimensions: m.dimensions,
    items: m.items,
    scoring: m.scoring,
  };
}

/** SHA-256 hex determinístico do núcleo científico do manifesto. */
export async function computeReleaseHash(m: InstrumentManifest): Promise<string> {
  const payload = canonicalize(scientificCore(m));
  const bytes = new TextEncoder().encode(payload);
  const buf = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
