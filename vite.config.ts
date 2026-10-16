// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { loadEnv, type ConfigEnv } from "vite";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const TRACK_S_MODE = "track-s";
const TRACK_S_ENV_FILE = ".env.track-s.local";
const HISTORIC_PROJECT_REF = "taoxjkinvloceuoqewci";
const LOCAL_BACKEND_URL = "http://127.0.0.1:54321";
const LOCAL_BACKEND_KEY = "e2e-local-publishable-key";

function isLoopback(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "http:" && ["127.0.0.1", "localhost", "::1"].includes(parsed.hostname)
    );
  } catch {
    return false;
  }
}

function readEnvFile(path: string): Record<string, string> {
  if (!existsSync(path)) return {};
  const result: Record<string, string> = {};
  for (const rawLine of readFileSync(path, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }
  return result;
}

function resolvePublicBackend(mode: string): { url: string; key: string } {
  if (mode === TRACK_S_MODE) {
    const trackS = readEnvFile(resolve(process.cwd(), TRACK_S_ENV_FILE));
    const url = trackS.VITE_SUPABASE_URL;
    const key = trackS.VITE_SUPABASE_PUBLISHABLE_KEY;
    const missing = [
      ...(!url ? ["VITE_SUPABASE_URL"] : []),
      ...(!key ? ["VITE_SUPABASE_PUBLISHABLE_KEY"] : []),
    ];
    if (missing.length > 0) {
      throw new Error(
        `[track-s] ${TRACK_S_ENV_FILE} nao define: ${missing.join(", ")}. O mode track-s nao tem fallback e nao herda do .env.`,
      );
    }
    if (url.includes(HISTORIC_PROJECT_REF)) {
      throw new Error("[track-s] o backend persistente historico nao e permitido.");
    }
    return { url, key };
  }

  // Normal builds require an explicit public configuration. There is no
  // production fallback: deployment supplies its authorized endpoint, while
  // local commercial validation uses the loopback wrapper.
  const fileEnv = loadEnv(mode, process.cwd(), ["VITE_", "SUPABASE_"]);
  const url =
    process.env.VITE_SUPABASE_URL ||
    fileEnv.VITE_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    fileEnv.SUPABASE_URL ||
    "";
  const key =
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    fileEnv.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    fileEnv.SUPABASE_PUBLISHABLE_KEY ||
    "";

  if (!url || !key) {
    throw new Error(
      "Build bloqueado: VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY devem ser configurados explicitamente; nenhum fallback persistente e permitido.",
    );
  }
  if (url.includes(HISTORIC_PROJECT_REF)) {
    throw new Error(
      "Build bloqueado: o projeto Supabase persistente historico nao e fallback autorizado.",
    );
  }

  if (process.env.COMMERCIAL_E2E === "1") {
    if (url !== LOCAL_BACKEND_URL || key !== LOCAL_BACKEND_KEY || !isLoopback(url)) {
      throw new Error("COMMERCIAL_E2E exige backend loopback e chave sintética conhecidas.");
    }
    for (const keyName of [
      "SUPABASE_SERVICE_ROLE_KEY",
      "VITE_SUPABASE_SERVICE_ROLE_KEY",
      "SUPABASE_ACCESS_TOKEN",
      "LOVABLE_API_KEY",
      "OPENAI_API_KEY",
      "ANTHROPIC_API_KEY",
      "AI_GATEWAY_API_KEY",
    ]) {
      if (process.env[keyName]) {
        throw new Error(`COMMERCIAL_E2E não aceita a credencial ${keyName}.`);
      }
    }
  }

  return { url, key };
}

export default async (env: ConfigEnv) => {
  const { url, key } = resolvePublicBackend(env.mode);
  const buildCommit = process.env.VITE_BUILD_COMMIT || "";

  return defineConfig({
    tanstackStart: {
      server: { entry: "server" },
    },
    vite: {
      define: {
        "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(url),
        "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify(key),
        "import.meta.env.VITE_BUILD_COMMIT": JSON.stringify(buildCommit),
        "process.env.SUPABASE_URL": JSON.stringify(url),
        "process.env.SUPABASE_PUBLISHABLE_KEY": JSON.stringify(key),
      },
    },
  })(env);
};
