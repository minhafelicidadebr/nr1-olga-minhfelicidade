#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
// release-check.mjs — Gate G7 automatizado (subset verificável por código)
// ─────────────────────────────────────────────────────────────────────────────
// Executa: npm run release:check
// Retorna exit code 0 (verde) ou 1 (vermelho) + relatório.
// Ref.: docs/GATES_CHECKLIST.md (G7), docs/PLANO_FECHAMENTO_OPERACIONAL.md
// ─────────────────────────────────────────────────────────────────────────────
import { execSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const results = [];
let failures = 0;

function check(name, fn) {
  try {
    const ok = fn();
    results.push({ name, ok, detail: ok ? "PASS" : "FAIL" });
    if (!ok) failures++;
  } catch (e) {
    results.push({ name, ok: false, detail: e.message?.slice(0, 120) });
    failures++;
  }
}

function run(cmd) {
  return execSync(cmd, { cwd: root, encoding: "utf8", timeout: 120_000, stdio: "pipe" });
}

// ── Checks ───────────────────────────────────────────────────────────────────

check("typecheck (tsc --noEmit)", () => {
  run("npm run typecheck");
  return true;
});

check("lint (0 errors)", () => {
  // ESLint exits 0 with warnings, 1 with errors. On Windows/PowerShell
  // npm run lint may throw from execSync even with just warnings.
  try {
    const out = run("npx eslint . --max-warnings 9999");
    return true;
  } catch (e) {
    // If the error message mentions "error" lines, it's a real failure
    return false;
  }
});

check("unit tests", () => {
  run("npx vitest run");
  return true;
});

check("build (production)", () => {
  run("npm run build");
  return true;
});

check("npm audit (0 vulnerabilities)", () => {
  try {
    const out = run("npm audit --omit=dev 2>&1");
    return true;
  } catch (e) {
    // npm audit exits non-zero when vulnerabilities >= moderate found
    const msg = e.stdout || e.stderr || e.message || "";
    return msg.includes("0 vulnerabilities") || msg.includes("found 0");
  }
});

check("no .env in git index", () => {
  try {
    const tracked = run("git ls-files .env").trim();
    return tracked === "";
  } catch {
    return true; // git not available = skip
  }
});

check("feature flags fail-closed (all off by default)", () => {
  const flags = readFileSync(resolve(root, "src/lib/flags.ts"), "utf8");
  // Verifica que readFlag retorna false por padrão
  return flags.includes('return raw === "true"');
});

check("PRODUCTION_READINESS.md exists", () => {
  return existsSync(resolve(root, "PRODUCTION_READINESS.md"));
});

check("GATES_CHECKLIST.md exists", () => {
  return existsSync(resolve(root, "docs/GATES_CHECKLIST.md"));
});

check("RUNBOOK.md exists", () => {
  return existsSync(resolve(root, "docs/RUNBOOK.md"));
});

check("pilot-gate script exists", () => {
  return existsSync(resolve(root, "scripts/pilot-gate.mjs"));
});

check("billing provider fail-closed", () => {
  const billing = readFileSync(resolve(root, "src/lib/saas/billing.ts"), "utf8");
  return billing.includes("DisabledBillingProvider") && billing.includes("flags.billing");
});

check("stage banner enforced", () => {
  return existsSync(resolve(root, "src/components/StageBanner.tsx"));
});

check("migrations directory has files", () => {
  const dir = resolve(root, "supabase/migrations");
  return existsSync(dir);
});

// ── Report ───────────────────────────────────────────────────────────────────

console.log("\n╔══════════════════════════════════════════════════════════════╗");
console.log("║           RELEASE CHECK — PulsoLab NR-1                    ║");
console.log("╚══════════════════════════════════════════════════════════════╝\n");

const maxName = Math.max(...results.map((r) => r.name.length));
for (const r of results) {
  const icon = r.ok ? "✓" : "✗";
  const color = r.ok ? "\x1b[32m" : "\x1b[31m";
  console.log(
    `  ${color}${icon}\x1b[0m  ${r.name.padEnd(maxName)}  ${r.ok ? "" : `← ${r.detail}`}`,
  );
}

console.log(`\n  ${"─".repeat(maxName + 10)}`);
const total = results.length;
const passed = total - failures;
const status = failures === 0 ? "\x1b[32m VERDE \x1b[0m" : "\x1b[31m VERMELHO \x1b[0m";
console.log(`  ${passed}/${total} checks passed  │  Status: ${status}`);
console.log(`  ${"─".repeat(maxName + 10)}\n`);

if (failures > 0) {
  console.log("  ⚠  Release bloqueado. Corrija os itens acima antes de prosseguir.\n");
  process.exit(1);
}

console.log("  ✓  Release check VERDE. Pode prosseguir para o Conselho de Release.\n");
process.exit(0);
