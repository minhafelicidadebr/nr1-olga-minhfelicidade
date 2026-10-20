#!/usr/bin/env node
// Network-safety gate for the commercial journey and the E2E suites.
//
// What this proves (and what it deliberately does NOT claim):
//  - COMMERCIAL_E2E / build:e2e / the E2E wrapper are fail-closed: loopback
//    backend + synthetic key only, no privileged credential or gateway token,
//    and they abort BEFORE any request or bundle is produced.
//  - Track S keeps its own strictness (no fallback, no .env inheritance, no
//    historic persistent project).
//  - Ordinary modes keep the origin/main resolution (precedence + public
//    fallback), so a publication build without VITE_* does not throw. This gate
//    does NOT assert "no fallback anywhere": the fallback is a public value by
//    design and removing it is a separate, pipeline-verified change.
//  - The authenticated CI job (explicit local VITE_* from `supabase status`)
//    stays accepted.
// Static checks read the repository; behavioral checks run the real guards in
// child processes with hostile environments. No network request is made.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  COMMERCIAL_SECRET_KEYS,
  LOCAL_BACKEND_ORIGIN,
  SYNTHETIC_E2E_KEY,
} from "./check-e2e-network-safety.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const require = createRequire(import.meta.url);
const failures = [];
const fail = (message) => failures.push(message);
const read = (file) => readFileSync(resolve(root, file), "utf8");
const indexOrFail = (text, needle, label) => {
  const index = text.indexOf(needle);
  if (index < 0) fail(`${label}: trecho esperado ausente (${needle.slice(0, 60)})`);
  return index;
};

// ── Static: vite.config.ts ────────────────────────────────────────────────
const vite = read("vite.config.ts");
const trackSStart = indexOrFail(vite, "if (mode === TRACK_S_MODE) {", "vite.config.ts");
const ordinaryStart = indexOrFail(vite, "Modes existentes", "vite.config.ts");
const trackS =
  trackSStart >= 0 && ordinaryStart > trackSStart ? vite.slice(trackSStart, ordinaryStart) : "";
if (/FALLBACK_BACKEND_/.test(trackS))
  fail("vite.config.ts: o Track S não pode usar FALLBACK_BACKEND_*.");
if (!trackS.includes("HISTORIC_PROJECT_REF") || !trackS.includes("throw new Error")) {
  fail("vite.config.ts: o Track S perdeu a falha explícita para o projeto persistente histórico.");
}

const e2eUrl = vite.match(/const COMMERCIAL_E2E_URL = "([^"]+)"/)?.[1];
const e2eKey = vite.match(/const COMMERCIAL_E2E_KEY = "([^"]+)"/)?.[1];
const e2eForbidden = [
  ...(vite.match(/const COMMERCIAL_E2E_FORBIDDEN_ENV = \[([\s\S]*?)\];/)?.[1] ?? "").matchAll(
    /"([A-Z0-9_]+)"/g,
  ),
].map((match) => match[1]);
if (e2eUrl !== LOCAL_BACKEND_ORIGIN)
  fail("vite.config.ts: COMMERCIAL_E2E_URL diverge do guard E2E.");
if (e2eKey !== SYNTHETIC_E2E_KEY) fail("vite.config.ts: COMMERCIAL_E2E_KEY diverge do guard E2E.");
if ([...e2eForbidden].sort().join() !== [...COMMERCIAL_SECRET_KEYS].sort().join()) {
  fail("vite.config.ts: a lista de credenciais proibidas diverge do guard E2E.");
}
const guardCall = indexOrFail(
  vite,
  'if (process.env.COMMERCIAL_E2E === "1") assertCommercialE2EBackend(url, key);',
  "vite.config.ts",
);
const fallbackKeyUse = vite.lastIndexOf("FALLBACK_BACKEND_KEY;");
if (guardCall >= 0 && fallbackKeyUse >= 0 && guardCall < fallbackKeyUse) {
  fail("vite.config.ts: o guard COMMERCIAL_E2E precisa rodar depois da resolução ordinária.");
}
const e2eFunction = vite.slice(
  vite.indexOf("function assertCommercialE2EBackend("),
  vite.indexOf("function readEnvFile("),
);
if (/FALLBACK_BACKEND_/.test(e2eFunction))
  fail("vite.config.ts: o E2E comercial não pode usar fallback.");

// ── Static: wrapper, Playwright config, package scripts, workflow ─────────
const wrapper = read("scripts/with-local-e2e-env.mjs");
const spawnAt = indexOrFail(wrapper, "spawnSync(executable", "with-local-e2e-env.mjs");
for (const guard of [
  "assertNoCommercialCredentials(process.env)",
  "assertCommercialE2EEnvironment(env)",
]) {
  const at = indexOrFail(wrapper, guard, "with-local-e2e-env.mjs");
  if (at >= 0 && spawnAt >= 0 && at > spawnAt)
    fail(`with-local-e2e-env.mjs: ${guard} precisa vir antes do spawn.`);
}

const playwrightConfig = read("playwright.config.ts");
if (
  !/if \(COMMERCIAL_E2E\) \{\s*assertCommercialE2EEnvironment\(process\.env\);/.test(
    playwrightConfig,
  )
) {
  fail("playwright.config.ts: o modo comercial precisa validar o ambiente ao carregar a config.");
}
if (
  !playwrightConfig.includes("E2E_ALLOW_EXTERNAL_CI") ||
  !playwrightConfig.includes("isLoopback(BASE_URL)")
) {
  fail(
    "playwright.config.ts: o modo autenticado perdeu o guard de BASE_URL loopback/CI autorizado.",
  );
}
// Web-font hosts: the root route links them (as on origin/main), so the commercial
// journey must neither request nor preconnect to them. Requests are fulfilled
// locally by the E2E fixture; preconnect hints cannot be routed, so the commercial
// Playwright config limits name resolution to loopback at the browser level.
const rootRoute = read("src/routes/__root.tsx");
const e2eFixtures = read("e2e/fixtures.ts");
for (const host of ["fonts.googleapis.com", "fonts.gstatic.com"]) {
  if (rootRoute.includes(host) && !e2eFixtures.includes(`"${host}"`)) {
    fail(`e2e/fixtures.ts: o guard precisa interceptar ${host}, linkado em src/routes/__root.tsx.`);
  }
}
if (!e2eFixtures.includes("route.fulfill")) {
  fail("e2e/fixtures.ts: as fontes externas precisam ser atendidas localmente (route.fulfill).");
}
if (
  !playwrightConfig.includes(
    "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost",
  )
) {
  fail("playwright.config.ts: o modo comercial precisa limitar a resolução de nomes ao loopback.");
}
if (!read("e2e/global-setup.ts").includes("assertLocal()")) {
  fail(
    "e2e/global-setup.ts: o setup autenticado precisa chamar assertLocal() antes de qualquer request.",
  );
}

const scripts = JSON.parse(read("package.json")).scripts;
for (const name of ["build:e2e", "test:e2e:commercial"]) {
  if (!String(scripts[name]).includes("with-local-e2e-env.mjs")) {
    fail(`package.json: ${name} precisa passar pelo wrapper E2E local.`);
  }
}
if (String(scripts.build).includes("with-local-e2e-env")) {
  fail("package.json: o build ordinário não pode depender do wrapper E2E.");
}

const workflow = read(".github/workflows/ci.yml");
if (/\$\{\{\s*secrets\./.test(workflow))
  fail("ci.yml: o workflow não deve referenciar secrets nesta entrega.");
for (const needle of [
  "  commercial-e2e:",
  "node scripts/check-commercial-e2e-report.mjs",
  "run: npm run build\n",
  "run: npm run build:e2e",
  "VITE_SUPABASE_URL: ${{ steps.supa.outputs.url }}",
]) {
  if (!workflow.includes(needle)) fail(`ci.yml: passo/job esperado ausente (${needle.trim()})`);
}

// ── Behavioral: hostile environments must abort before anything runs ──────
const SCOPED = /^(VITE_|SUPABASE_|COMMERCIAL_E2E$|E2E_|LOVABLE_|OPENAI_|ANTHROPIC_|AI_GATEWAY_)/;
function cleanEnv(extra = {}) {
  const env = {};
  for (const [key, value] of Object.entries(process.env)) if (!SCOPED.test(key)) env[key] = value;
  return { ...env, ...extra };
}
function run(args, env, cwd = root) {
  const result = spawnSync(process.execPath, args, {
    cwd,
    env,
    encoding: "utf8",
    timeout: 120_000,
  });
  return { status: result.status, output: `${result.stdout ?? ""}${result.stderr ?? ""}` };
}
function expectAbort(label, result, message, sentinel = "SENTINEL_RAN") {
  if (result.status === 0) fail(`${label}: deveria abortar, mas terminou com sucesso.`);
  if (!result.output.includes(message)) fail(`${label}: mensagem esperada ausente (${message}).`);
  if (result.output.includes(sentinel))
    fail(`${label}: o comando protegido executou apesar do guard.`);
}

const wrapperPath = resolve(root, "scripts/with-local-e2e-env.mjs");
const sentinelArgs = ["node", "-p", "'SENTINEL_RAN'"];
const wrapperCases = [
  [
    "wrapper/URL remota",
    { VITE_SUPABASE_URL: "https://example-remote.supabase.co" },
    "precisa ser loopback",
  ],
  [
    "wrapper/chave não sintética",
    { VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_not_synthetic" },
    "não é uma chave sintética",
  ],
  [
    "wrapper/service role",
    { SUPABASE_SERVICE_ROLE_KEY: "dummy" },
    "credencial SUPABASE_SERVICE_ROLE_KEY",
  ],
  ["wrapper/token de gateway", { LOVABLE_API_KEY: "dummy" }, "credencial LOVABLE_API_KEY"],
  ["wrapper/CI externo", { E2E_ALLOW_EXTERNAL_CI: "1" }, "autorização externa de CI"],
];
for (const [label, extra, message] of wrapperCases) {
  expectAbort(label, run([wrapperPath, ...sentinelArgs], cleanEnv(extra)), message);
}
const control = run(
  [
    wrapperPath,
    "node",
    "-p",
    "process.env.COMMERCIAL_E2E+process.env.VITE_SUPABASE_URL+process.env.VITE_SUPABASE_PUBLISHABLE_KEY",
  ],
  cleanEnv(),
);
if (
  control.status !== 0 ||
  !control.output.includes(`1${LOCAL_BACKEND_ORIGIN}${SYNTHETIC_E2E_KEY}`)
) {
  fail(
    `wrapper/controle: ambiente limpo deveria injetar loopback + chave sintética. Saída: ${control.output.trim()}`,
  );
}

const playwrightCli = require.resolve("@playwright/test/cli");
const configCases = [
  [
    "playwright/comercial URL remota",
    { COMMERCIAL_E2E: "1", VITE_SUPABASE_URL: "https://example-remote.supabase.co" },
    "precisa ser loopback",
  ],
  [
    "playwright/comercial chave não sintética",
    {
      COMMERCIAL_E2E: "1",
      VITE_SUPABASE_URL: LOCAL_BACKEND_ORIGIN,
      VITE_SUPABASE_PUBLISHABLE_KEY: "not-synthetic",
    },
    "não é uma chave sintética",
  ],
  [
    "playwright/comercial service role",
    { COMMERCIAL_E2E: "1", SUPABASE_SERVICE_ROLE_KEY: "dummy" },
    "credencial SUPABASE_SERVICE_ROLE_KEY",
  ],
  [
    "playwright/comercial token de gateway",
    { COMMERCIAL_E2E: "1", AI_GATEWAY_API_KEY: "dummy" },
    "credencial AI_GATEWAY_API_KEY",
  ],
  [
    "playwright/autenticado BASE_URL externa",
    { E2E_BASE_URL: "https://example.com" },
    "BASE_URL precisa ser loopback",
  ],
];
for (const [label, extra, message] of configCases) {
  expectAbort(label, run([playwrightCli, "test", "--list"], cleanEnv(extra)), message);
}

// ── Behavioral: what each mode of the real vite.config.ts resolves to ─────
const probePath = resolve(root, "scripts/vite-backend-probe.mjs");
const viteConfigPath = resolve(root, "vite.config.ts");
const emptyCwd = mkdtempSync(join(tmpdir(), "vite-backend-probe-"));
function probe(mode, extra = {}) {
  const result = run([probePath, mode, viteConfigPath, root], cleanEnv(extra), emptyCwd);
  const line = result.output.split(/\r?\n/).find((entry) => /^(RESULT|ERROR) /.test(entry)) ?? "";
  return line.startsWith("RESULT ")
    ? { ok: true, value: JSON.parse(line.slice(7)) }
    : { ok: false, message: line.slice(6) || result.output.trim() };
}
try {
  const e2eEnv = {
    COMMERCIAL_E2E: "1",
    VITE_SUPABASE_URL: LOCAL_BACKEND_ORIGIN,
    VITE_SUPABASE_PUBLISHABLE_KEY: SYNTHETIC_E2E_KEY,
  };
  const e2eAborts = [
    ["vite/e2e URL remota", { ...e2eEnv, VITE_SUPABASE_URL: "https://example-remote.supabase.co" }],
    [
      "vite/e2e chave não sintética",
      { ...e2eEnv, VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_not_synthetic" },
    ],
    ["vite/e2e sem VITE_* (sem fallback)", { COMMERCIAL_E2E: "1" }],
    ["vite/e2e service role", { ...e2eEnv, SUPABASE_SERVICE_ROLE_KEY: "dummy" }],
    ["vite/e2e token de gateway", { ...e2eEnv, LOVABLE_API_KEY: "dummy" }],
  ];
  for (const [label, extra] of e2eAborts) {
    const outcome = probe("production", extra);
    if (outcome.ok || !outcome.message.includes("[commercial-e2e]")) {
      fail(
        `${label}: o build E2E deveria abortar com [commercial-e2e]. Resultado: ${JSON.stringify(outcome)}`,
      );
    }
  }
  const e2eOk = probe("production", e2eEnv);
  if (!e2eOk.ok || e2eOk.value.url !== JSON.stringify(LOCAL_BACKEND_ORIGIN)) {
    fail(
      `vite/e2e loopback: deveria resolver ${LOCAL_BACKEND_ORIGIN}. Resultado: ${JSON.stringify(e2eOk)}`,
    );
  }

  const trackSOutcome = probe("track-s");
  if (trackSOutcome.ok || !trackSOutcome.message.includes("[track-s]")) {
    fail(
      `vite/track-s sem .env.track-s.local deveria abortar. Resultado: ${JSON.stringify(trackSOutcome)}`,
    );
  }

  // Ordinary modes: identical to origin/main (explicit value wins, otherwise the
  // public fallback; never a throw).
  const fallbackUrl = vite.match(/const FALLBACK_BACKEND_URL = "([^"]+)"/)?.[1];
  const explicit = probe("production", {
    VITE_SUPABASE_URL: "http://127.0.0.1:54321",
    VITE_SUPABASE_PUBLISHABLE_KEY: "local-anon-key",
  });
  if (
    !explicit.ok ||
    explicit.value.url !== JSON.stringify("http://127.0.0.1:54321") ||
    explicit.value.key !== JSON.stringify("local-anon-key")
  ) {
    fail(
      `vite/ordinário com VITE_* explícito (job e2e autenticado) deveria ser aceito. Resultado: ${JSON.stringify(explicit)}`,
    );
  }
  const implicit = probe("production");
  if (!implicit.ok || (fallbackUrl && implicit.value.url !== JSON.stringify(fallbackUrl))) {
    fail(
      `vite/ordinário sem VITE_* não pode lançar (publicação) e usa a resolução da main. Resultado: ${JSON.stringify(implicit)}`,
    );
  }
  if (implicit.ok && implicit.value.stage !== null) {
    fail("vite/ordinário: não pode haver default técnico para VITE_PRODUCT_STAGE.");
  }
} finally {
  rmSync(emptyCwd, { recursive: true, force: true });
}

if (failures.length > 0) {
  console.error(`commercial network safety: FAIL\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(
  "commercial network safety: PASS (E2E loopback/synthetic fail-closed; Track S strict; ordinary modes as on main)",
);
