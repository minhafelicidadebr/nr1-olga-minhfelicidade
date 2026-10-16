// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, cloudflare (build-only),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... } }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { loadEnv, type ConfigEnv } from "vite";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

// ─────────────────────────────────────────────────────────────────────────────
// TRACK S — por que este arquivo passou a ser consciente do `mode`
// ─────────────────────────────────────────────────────────────────────────────
// AUDITORIA (27/08/2026) do @lovable.dev/vite-tanstack-config, dist/index.js:
//
//   const loadedEnv = loadEnv(mode, process.cwd(), "VITE_");            // ~708
//   for (...) envDefine[`import.meta.env.${key}`] = JSON.stringify(value);
//   let config = { define: envDefine, ... };
//   if (options.vite) config = mergeConfig(config, options.vite);       //  741
//
// Duas conclusões, ambas verificadas no código do pacote:
//
//  1. SÓ variáveis com prefixo `VITE_` chegam ao bundle. Nada sem esse prefixo é
//     injetado — nem `TRACK_S_DB_URL`, nem senha de banco, nem chave
//     `service_role`. Não existe, em nenhum ponto, injeção indiscriminada de
//     `process.env` no bundle.
//
//  2. `options.vite.define` é mesclado DEPOIS de `envDefine`, e em `mergeConfig`
//     o segundo argumento vence. Ou seja: o `define` deste arquivo SOBRESCREVIA
//     o valor carregado do arquivo de ambiente do mode.
//
// O item 2 era um defeito sério para o Track S. A versão anterior resolvia
// `VITE_SUPABASE_URL` a partir de `process.env` apenas, e `process.env` NÃO é
// populado por arquivos `.env` — quem faz isso é o `loadEnv` do Vite. Logo
// `vite build --mode track-s` carregaria `.env.track-s.local` e, em seguida,
// este `define` substituiria a URL pelo FALLBACK codificado abaixo, que é o
// backend Lovable de PRODUÇÃO. O resultado seria um bundle "de demonstração"
// silenciosamente apontado para o backend real, com usuários e leads
// persistentes — exatamente o acidente que o Track S existe para evitar.
//
// Nos modes já existentes a resolução permanece a mesma, e o Track S não é
// mode padrão de nada.
// ─────────────────────────────────────────────────────────────────────────────

// Fallbacks públicos (URL + publishable key são públicos por design). Eles
// existem porque o build de publicação pode não receber as VITE_* no ambiente,
// e um throw aqui derruba o deploy inteiro ("error during build").
const FALLBACK_BACKEND_URL = "https://taoxjkinvloceuoqewci.supabase.co";
const FALLBACK_BACKEND_KEY = "sb_publishable_HGSJWYEqRfFihY0sL3VfDw_A5YHdGBT";

/** Mode dedicado ao ambiente sintético de demonstração. */
const TRACK_S_MODE = "track-s";
const TRACK_S_ENV_FILE = ".env.track-s.local";
const HISTORIC_PROJECT_REF = "taoxjkinvloceuoqewci";

/**
 * Lê UM arquivo dotenv. Existe porque `loadEnv` do Vite MESCLA
 * `.env` + `.env.local` + `.env.<mode>` + `.env.<mode>.local`, e `.env` é
 * carregado em QUALQUER mode.
 *
 * Observado na prática ao validar esta mudança: um build `--mode track-s` sem
 * `.env.track-s.local` herdou a URL do `.env` do repositório (produção) — o
 * guard abaixo é que barrou. Com o arquivo presente a precedência resolve
 * certo, mas uma chave OMITIDA nele continuaria sendo herdada silenciosamente
 * do `.env`, produzindo um bundle MISTO (URL do Track S com key de produção, ou
 * o inverso). Isso é pior que um erro, porque parece funcionar.
 *
 * No Track S, portanto, as duas variáveis públicas têm origem ÚNICA e explícita.
 */
function readEnvFile(path: string): Record<string, string> {
  if (!existsSync(path)) return {};
  const result: Record<string, string> = {};
  for (const rawLine of readFileSync(path, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const k = line.slice(0, eq).trim();
    let v = line.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    result[k] = v;
  }
  return result;
}

function resolvePublicBackend(mode: string): { url: string; key: string } {
  if (mode === TRACK_S_MODE) {
    // ── Track S: origem única, sem fallback, sem herança de .env ────────────
    const trackS = readEnvFile(resolve(process.cwd(), TRACK_S_ENV_FILE));
    const url = trackS.VITE_SUPABASE_URL;
    const key = trackS.VITE_SUPABASE_PUBLISHABLE_KEY;

    const missing = [
      ...(!url ? ["VITE_SUPABASE_URL"] : []),
      ...(!key ? ["VITE_SUPABASE_PUBLISHABLE_KEY"] : []),
    ];
    if (missing.length > 0) {
      throw new Error(
        `[track-s] ${TRACK_S_ENV_FILE} nao define: ${missing.join(", ")}. ` +
          "O mode track-s NAO tem fallback e NAO herda do .env: sem configuracao " +
          "explicita neste arquivo o build falha, para nunca apontar a demonstracao " +
          "para o backend de producao. Use .env.track-s.example como template.",
      );
    }

    if (url.includes(HISTORIC_PROJECT_REF)) {
      throw new Error(
        "[track-s] VITE_SUPABASE_URL aponta para o projeto persistente historico " +
          `(${HISTORIC_PROJECT_REF}). O Track S exige backend NOVO e isolado — ` +
          "aquele possui usuarios e leads reais.",
      );
    }

    return { url, key };
  }

  // ── Modes existentes: comportamento preservado ──────────────────────────
  // Prefixos limitados de propósito: `loadEnv` com prefixo "" traria todo o
  // process.env para dentro da config, ampliando superfície sem necessidade.
  const fileEnv = loadEnv(mode, process.cwd(), ["VITE_", "SUPABASE_"]);
  const url =
    fileEnv.VITE_SUPABASE_URL ||
    fileEnv.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    FALLBACK_BACKEND_URL;
  const key =
    fileEnv.VITE_SUPABASE_PUBLISHABLE_KEY ||
    fileEnv.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    FALLBACK_BACKEND_KEY;

  return { url, key };
}

// Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
// @cloudflare/vite-plugin builds from this — wrangler.jsonc main alone is insufficient.
export default async (env: ConfigEnv) => {
  const { url, key } = resolvePublicBackend(env.mode);

  return defineConfig({
    tanstackStart: {
      server: { entry: "server" },
    },
    vite: {
      define: {
        "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(url),
        "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify(key),
        "process.env.SUPABASE_URL": JSON.stringify(url),
        "process.env.SUPABASE_PUBLISHABLE_KEY": JSON.stringify(key),
        // MVP oficial: estágio declarado "piloto" (piloto controlado assistido).
        // Flags de operação real continuam fail-closed e independentes.
        "import.meta.env.VITE_PRODUCT_STAGE": JSON.stringify(process.env.VITE_PRODUCT_STAGE || "piloto"),
      },
    },
  })(env);
};
