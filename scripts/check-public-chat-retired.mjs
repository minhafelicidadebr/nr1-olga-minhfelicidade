#!/usr/bin/env node
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const route = readFileSync(resolve(root, "src/routes/api/public/estrategia-chat.ts"), "utf8");
const edgeEntry = readFileSync(
  resolve(root, "supabase/functions/estrategia-chat/index.ts"),
  "utf8",
);
const edgeHandler = readFileSync(
  resolve(root, "supabase/functions/estrategia-chat/retired.ts"),
  "utf8",
);
const edge = `${edgeEntry}\n${edgeHandler}`;
const vitestConfig = readFileSync(resolve(root, "vitest.config.ts"), "utf8");
const publicFiles = [
  "src/routes/index.tsx",
  "src/routes/services.tsx",
  "src/routes/como-funciona.tsx",
  "src/routes/signup.index.tsx",
  "src/routes/signup.collaborator.tsx",
  "src/routes/signup.sst.tsx",
  "src/routes/login.tsx",
  "src/components/landing/ConversionKit.tsx",
  "src/components/landing/PublicEstrategIAChat.tsx",
];

if (!route.includes("status: 410") || !route.includes("handleRetiredPublicChat")) {
  throw new Error("A rota pública de chat não está tombstoneada com 410.");
}
if (
  !edgeHandler.includes("RETIRED_CHAT_STATUS = 410") ||
  !edgeHandler.includes("status: RETIRED_CHAT_STATUS") ||
  !edgeEntry.includes('from "./retired.ts"') ||
  !edgeEntry.includes("Deno.serve(handleRetiredPublicChat)")
) {
  throw new Error("A Edge Function local não está tombstoneada com 410 via retired.ts.");
}
if (
  /fetch\s*\(|Deno\.env|process\.env|LOVABLE_API_KEY|SYSTEM_PROMPT|SOURCES|from\s+["'](?:https?:|npm:|jsr:|@supabase)/i.test(
    edge.replace(/\/\/.*$/gm, ""),
  )
) {
  throw new Error("A Edge Function local ainda contém gateway, prompt, fonte ou persistência.");
}
// The 410 test must be executed by the unit-test gate (Vitest), not only by Deno.
if (
  !vitestConfig.includes("supabase/functions/**/*.test.ts") ||
  !existsSync(resolve(root, "supabase/functions/estrategia-chat/handler.test.ts")) ||
  readFileSync(
    resolve(root, "supabase/functions/estrategia-chat/handler.test.ts"),
    "utf8",
  ).includes("Deno.test")
) {
  throw new Error("O teste do tombstone da Edge Function não está no gate Vitest executado.");
}
for (const relative of publicFiles) {
  const absolute = resolve(root, relative);
  if (!existsSync(absolute)) continue;
  const content = readFileSync(absolute, "utf8");
  if (
    /PublicEstrategIAChat|ESTRATEGIA_OPEN_EVENT|askEstrategia|EstrategIADrawer|estrategia\.functions|LOVABLE_API_KEY|ai\.gateway/i.test(
      content,
    )
  ) {
    throw new Error(`Superfície pública ainda alcança chat/IA: ${relative}`);
  }
}
console.log("commercial public chat: PASS (local tombstone 410; no remote status asserted)");
