// @lovable.dev/vite-tanstack-config already provides the framework plugins.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { loadEnv, type ConfigEnv } from "vite";

const LOCAL_BACKEND_URL = "http://127.0.0.1:54321";
const LOCAL_BACKEND_KEY = "e2e-local-publishable-key";
const HISTORIC_PROJECT_REF = "taoxjkinvloceuoqewci";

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

function resolvePublicBackend(mode: string): { url: string; key: string } {
  const fileEnv = loadEnv(mode, process.cwd(), ["VITE_", "SUPABASE_"]);
  const url =
    process.env.VITE_SUPABASE_URL ||
    fileEnv.VITE_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    fileEnv.SUPABASE_URL ||
    LOCAL_BACKEND_URL;
  const key =
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    fileEnv.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    fileEnv.SUPABASE_PUBLISHABLE_KEY ||
    LOCAL_BACKEND_KEY;

  if (!isLoopback(url)) {
    throw new Error(
      `A build deve usar somente um backend Supabase HTTP loopback; configuração recebida: ${url}`,
    );
  }
  if (url.includes(HISTORIC_PROJECT_REF) || url.includes("supabase.co")) {
    throw new Error("A build comercial não pode apontar para um projeto Supabase persistente.");
  }
  if (process.env.COMMERCIAL_E2E === "1" && !isLoopback(url)) {
    throw new Error("COMMERCIAL_E2E exige backend HTTP loopback.");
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
