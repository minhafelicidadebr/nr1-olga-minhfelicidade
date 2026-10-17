#!/usr/bin/env node
// Resolves the Vite config for a mode WITHOUT building or serving anything and
// prints the public backend that would be baked into the bundle. Used only by
// scripts/check-commercial-network-safety.mjs to prove, from the real config,
// which backend each mode resolves to (or that it aborts).
//
// Usage: node scripts/vite-backend-probe.mjs <mode> <absolute vite.config.ts> <root>
// Output: `RESULT {json}` on success, `ERROR <message>` (exit 3) on abort.
import { loadConfigFromFile } from "vite";

const [, , mode, configFile, root] = process.argv;
try {
  const loaded = await loadConfigFromFile({ command: "build", mode }, configFile, root);
  const define = loaded?.config?.define ?? {};
  console.log(
    `RESULT ${JSON.stringify({
      url: define["import.meta.env.VITE_SUPABASE_URL"] ?? null,
      key: define["import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY"] ?? null,
      stage: define["import.meta.env.VITE_PRODUCT_STAGE"] ?? null,
    })}`,
  );
} catch (error) {
  console.log(`ERROR ${error instanceof Error ? error.message : String(error)}`);
  process.exit(3);
}
