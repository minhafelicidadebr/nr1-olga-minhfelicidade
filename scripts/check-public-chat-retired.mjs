#!/usr/bin/env node
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const route = readFileSync(resolve(root, "src/routes/api/public/estrategia-chat.ts"), "utf8");
const edge = readFileSync(resolve(root, "supabase/functions/estrategia-chat/index.ts"), "utf8");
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
  !edge.includes("status: 410") ||
  /fetch\(|LOVABLE_API_KEY|SYSTEM_PROMPT|SOURCES|gateway/i.test(edge)
) {
  throw new Error("A Edge Function local ainda contém gateway, prompt ou fonte de chat.");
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
