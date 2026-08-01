// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, cloudflare (build-only),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... } }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

// Fallbacks públicos (URL + publishable key são públicos por design). Eles
// existem porque o build de publicação pode não receber as VITE_* no ambiente,
// e um throw aqui derruba o deploy inteiro ("error during build").
const FALLBACK_BACKEND_URL = "https://taoxjkinvloceuoqewci.supabase.co";
const FALLBACK_BACKEND_KEY = "sb_publishable_HGSJWYEqRfFihY0sL3VfDw_A5YHdGBT";

const PUBLIC_BACKEND_URL =
  process.env.VITE_SUPABASE_URL ||
  process.env.SUPABASE_URL ||
  FALLBACK_BACKEND_URL;
const PUBLIC_BACKEND_KEY =
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  FALLBACK_BACKEND_KEY;


// Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
// @cloudflare/vite-plugin builds from this — wrangler.jsonc main alone is insufficient.
export default defineConfig({
  tanstackStart: {
    server: { entry: "server" },
  },
  vite: {
    define: {
      "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(PUBLIC_BACKEND_URL),
      "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify(PUBLIC_BACKEND_KEY),
      "process.env.SUPABASE_URL": JSON.stringify(PUBLIC_BACKEND_URL),
      "process.env.SUPABASE_PUBLISHABLE_KEY": JSON.stringify(PUBLIC_BACKEND_KEY),
    },
  },
});
