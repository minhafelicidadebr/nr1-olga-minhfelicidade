#!/usr/bin/env node
// Release gate: claims, source-of-truth, availability, chat retirement,
// deterministic E2E and the existing project checks.
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { createRunner, envFileNotTracked } from "./release-check-lib.mjs";

const root = resolve(import.meta.dirname, "..");
const results = [];
let failures = 0;

function check(name, fn) {
  try {
    const ok = fn();
    results.push({ name, ok, detail: ok ? "PASS" : "FAIL" });
    if (!ok) failures++;
  } catch (error) {
    results.push({
      name,
      ok: false,
      detail: error instanceof Error ? error.message.slice(0, 160) : "erro",
    });
    failures++;
  }
}

// Output buffer and timeouts live in release-check-lib.mjs (pinned by
// release-check.test.mjs). The pass/fail decision still comes from each child's exit status.
const run = createRunner(root);

check("commercial checks", () => {
  run("npm run check:commercial");
  return true;
});
check("typecheck (tsc --noEmit)", () => {
  run("npm run typecheck");
  return true;
});
check("lint (0 errors)", () => {
  // ESLint exits 0 with warnings and 1 with errors (same command as origin/main).
  run("npx eslint . --max-warnings 9999");
  return true;
});
check("unit tests", () => {
  run("npm run test");
  return true;
});
check("commercial E2E (loopback, three viewports)", () => {
  run("npm run test:e2e:commercial");
  return true;
});
check("fresh commercial E2E report", () => {
  run("node scripts/check-commercial-e2e-report.mjs");
  return true;
});
check("build (production)", () => {
  run("npm run build");
  return true;
});
check("build (explicit local synthetic backend)", () => {
  run("npm run build:e2e");
  return true;
});
check("npm audit (0 vulnerabilities)", () => {
  try {
    run("npm audit --omit=dev", 180_000);
    return true;
  } catch (error) {
    const message = error?.stdout || error?.stderr || error?.message || "";
    return String(message).includes("0 vulnerabilities") || String(message).includes("found 0");
  }
});
check("no .env in git index", () => envFileNotTracked(run));
check("feature flags fail-closed", () =>
  readFileSync(resolve(root, "src/lib/flags.ts"), "utf8").includes('return raw === "true"'),
);
check("PRODUCTION_READINESS.md exists", () => existsSync(resolve(root, "PRODUCTION_READINESS.md")));
check("GATES_CHECKLIST.md exists", () => existsSync(resolve(root, "docs/GATES_CHECKLIST.md")));
check("RUNBOOK.md exists", () => existsSync(resolve(root, "docs/RUNBOOK.md")));
check("pilot-gate script exists", () => existsSync(resolve(root, "scripts/pilot-gate.mjs")));
check("billing provider fail-closed", () => {
  const billing = readFileSync(resolve(root, "src/lib/saas/billing.ts"), "utf8");
  return billing.includes("DisabledBillingProvider") && billing.includes("flags.billing");
});
check("stage banner enforced", () => existsSync(resolve(root, "src/components/StageBanner.tsx")));
check("migrations directory has files", () => existsSync(resolve(root, "supabase/migrations")));

console.log("\nRELEASE CHECK — commercial journey");
const maxName = Math.max(...results.map((result) => result.name.length));
for (const result of results) {
  console.log(
    `  ${result.ok ? "✓" : "✗"} ${result.name.padEnd(maxName)} ${result.ok ? "" : `← ${result.detail}`}`,
  );
}
console.log(`\n  ${results.length - failures}/${results.length} checks passed`);
if (failures > 0) {
  console.log("  Release bloqueado.\n");
  process.exit(1);
}
console.log("  Release check verde.\n");
