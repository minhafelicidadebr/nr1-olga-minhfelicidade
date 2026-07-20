#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
// Pilot Gate (Onda 5) — verificação executável de prontidão para piloto.
// ─────────────────────────────────────────────────────────────────────────────
// Uso: `npm run pilot-gate`
// Verifica pré-condições concretas e imprime PASS/FAIL. Sai com código 1 se
// qualquer gate obrigatório falhar. NÃO substitui revisão humana (G3), mas
// impede regressões óbvias (flags reabertas, migrations/docs ausentes).
// ─────────────────────────────────────────────────────────────────────────────
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const results = [];
const ok = (name, pass, detail = "") => results.push({ name, pass, detail });

// 1) Migrations obrigatórias das ondas 0–4.
const migDir = join(root, "supabase", "migrations");
const migrations = existsSync(migDir) ? readdirSync(migDir) : [];
const requiredMig = [
  ["contenção Onda 0", /onda0_containment_fail_closed/],
  ["instrument registry", /instrument_registry/],
  ["anti-correlação", /anticorrelation_integrity/],
  ["audit hardening", /audit_chain_hardening/],
  ["risk governance", /risk_governance/],
  ["saas control plane", /saas_control_plane/],
  ["payload whitelist + aggregate rpc", /payload_whitelist_aggregate_rpc/],
];
for (const [label, re] of requiredMig) {
  ok(
    `migration: ${label}`,
    migrations.some((m) => re.test(m)),
  );
}

// 2) Documentos de governança.
for (const p of [
  "PRODUCTION_READINESS.md",
  "docs/RUNBOOK.md",
  "docs/adr/ADR-0001-instrumento-canonico.md",
  "docs/adr/ADR-0002-privacidade-anti-correlacao.md",
  "docs/adr/ADR-0003-risk-governance.md",
]) {
  ok(`doc: ${p}`, existsSync(join(root, p)));
}

// 3) Módulos-núcleo.
for (const p of [
  "src/lib/flags.ts",
  "src/lib/instruments/registry.ts",
  "src/lib/instruments/scoring.ts",
  "src/lib/risk/governance.ts",
  "src/lib/saas/entitlements.ts",
  "src/lib/saas/billing.ts",
  "src/lib/observability/logger.ts",
]) {
  ok(`module: ${p}`, existsSync(join(root, p)));
}

// 4) Fail-closed: nenhuma flag de operação real ligada no .env (se existir).
const envPath = join(root, ".env");
const REAL_FLAGS = [
  "VITE_FLAG_REAL_CAMPAIGNS",
  "VITE_FLAG_RISK_ENGINE",
  "VITE_FLAG_OFFICIAL_DOCUMENTS",
  "VITE_FLAG_PUBLIC_MANAGER_SELF_SIGNUP",
  "VITE_FLAG_BILLING",
];
if (existsSync(envPath)) {
  const env = readFileSync(envPath, "utf8");
  for (const f of REAL_FLAGS) {
    const m = env.match(new RegExp(`^${f}\\s*=\\s*"?(\\w+)"?`, "m"));
    const val = m ? m[1] : "unset";
    ok(`flag fail-closed: ${f}`, val !== "true", val === "true" ? "LIGADA!" : `= ${val}`);
  }
  const stage = env.match(/^VITE_PRODUCT_STAGE\s*=\s*"?(\w+)"?/m);
  ok(
    "stage não é produção",
    !stage || stage[1] !== "producao",
    stage ? `= ${stage[1]}` : "unset (default demo_sintetica)",
  );
} else {
  ok(".env ausente (usa defaults fail-closed)", true, "ok");
}

// ── Relatório ────────────────────────────────────────────────────────────────
let failed = 0;
console.log("\nPILOT GATE — verificação de prontidão\n" + "=".repeat(44));
for (const r of results) {
  const tag = r.pass ? "PASS" : "FAIL";
  if (!r.pass) failed++;
  console.log(`[${tag}] ${r.name}${r.detail ? "  (" + r.detail + ")" : ""}`);
}
console.log("=".repeat(44));
console.log(`${results.length - failed}/${results.length} checks OK`);

if (failed > 0) {
  console.error(`\n${failed} gate(s) falharam. Piloto BLOQUEADO até correção.`);
  process.exit(1);
}
console.log("\nGates automáticos OK. Requer ainda G3 humano (ver docs/PILOT_GATE.md).");
