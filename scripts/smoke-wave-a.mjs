// ============================================================================
// SMOKE Wave A — verificação funcional pela API real (PostgREST + GoTrue)
// ----------------------------------------------------------------------------
// Prova, contra o stack local em execução, que:
//   - a allowlist de EXECUTE não quebrou os caminhos reais do aplicativo;
//   - a allowlist bloqueia de fato o que deve bloquear (não só no catálogo);
//   - o login de um usuário sintético funciona;
//   - o isolamento de tenant vale pela API, não apenas em SQL direto;
//   - a fronteira sintética resiste a um PATCH direto no REST.
//
// Uso:
//   node scripts/smoke-wave-a.mjs
// Variáveis (default = supabase local padrão):
//   SUPABASE_URL, SUPABASE_ANON_KEY
// ============================================================================

const URL = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? "http://127.0.0.1:54321";
const ANON =
  process.env.SUPABASE_ANON_KEY ??
  process.env.SUPABASE_PUBLISHABLE_KEY ??
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";

const ORG_AURORA = "00000000-0000-4000-8000-00005a000001";
const ORG_HORIZONTE = "00000000-0000-4000-8000-00005b000001";
const CYCLE_AURORA = "00000000-0000-4000-8000-00005a300001";
const DEMO_OWNER = "owner.aurora@demo.invalid";
const DEMO_PASSWORD = "demo-synthetic-2026";
const REQUEST_TIMEOUT_MS = Number(process.env.SMOKE_REQUEST_TIMEOUT_MS ?? 5_000);

if (!Number.isFinite(REQUEST_TIMEOUT_MS) || REQUEST_TIMEOUT_MS < 100) {
  throw new Error("SMOKE_REQUEST_TIMEOUT_MS deve ser um numero >= 100");
}

let pass = 0;
let fail = 0;
let requestSequence = 0;
const results = [];
const nativeFetch = globalThis.fetch;

function check(name, ok) {
  if (ok) pass++;
  else fail++;
  // Detalhes de response body são deliberadamente omitidos: podem conter PII,
  // tokens ou dados de tenant. A telemetria sanitizada já registra status/classe.
  results.push(`${ok ? "ok  " : "FAIL"}  ${name}`);
}

function maskedEndpoint(input) {
  try {
    return `[MASKED_HOST]${new globalThis.URL(String(input)).pathname}`;
  } catch {
    return "[INVALID_ENDPOINT]";
  }
}

function responseClass(status) {
  if (status === 401 || status === 403) return "AUTH_ERROR";
  if (status >= 400) return "HTTP_ERROR";
  return "PASS";
}

// Instrumenta também o login, que usa fetch diretamente. O timeout permanece
// ativo até o body ser consumido, evitando que headers rápidos escondam body
// bloqueado. Erros viram respostas sintéticas para o smoke continuar e listar
// todas as falhas, em vez de travar ou abortar no primeiro request.
globalThis.fetch = async (input, init = {}) => {
  const id = ++requestSequence;
  const method = init.method ?? "GET";
  const endpoint = maskedEndpoint(input);
  const started = performance.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let finished = false;

  const finish = (klass, status = "NONE") => {
    if (finished) return;
    finished = true;
    clearTimeout(timeout);
    const duration = Math.round(performance.now() - started);
    console.log(
      `REQUEST=${id} END METHOD=${method} ENDPOINT=${endpoint} HTTP_STATUS=${status} ` +
        `DURATION_MS=${duration} TIMEOUT=${klass === "TIMEOUT"} CLASS=${klass}`,
    );
  };

  console.log(
    `REQUEST=${id} START METHOD=${method} ENDPOINT=${endpoint} TIMEOUT_MS=${REQUEST_TIMEOUT_MS}`,
  );

  try {
    const response = await nativeFetch(input, { ...init, signal: controller.signal });
    const consume = async (kind) => {
      try {
        const value = await response[kind]();
        finish(responseClass(response.status), response.status);
        return value;
      } catch (error) {
        const timedOut = controller.signal.aborted;
        finish(timedOut ? "TIMEOUT" : "NETWORK_ERROR", response.status);
        return kind === "json" ? {} : "";
      }
    };

    return new Proxy(response, {
      get(target, property, receiver) {
        if (property === "text" || property === "json") return () => consume(property);
        const value = Reflect.get(target, property, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  } catch (error) {
    const timedOut = controller.signal.aborted;
    const klass = timedOut ? "TIMEOUT" : "NETWORK_ERROR";
    finish(klass);
    return new Response("{}", {
      status: timedOut ? 599 : 598,
      headers: { "content-type": "application/json", "x-smoke-error-class": klass },
    });
  }
};

async function rpc(fn, body, token) {
  const res = await fetch(`${URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      apikey: ANON,
      Authorization: `Bearer ${token ?? ANON}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body ?? {}),
  });
  return { status: res.status, body: await res.text() };
}

async function rest(path, token, init = {}) {
  const res = await fetch(`${URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: ANON,
      Authorization: `Bearer ${token ?? ANON}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  return { status: res.status, body: await res.text() };
}

const denied = (r) =>
  r.status >= 400 && /permission denied|not find the function|42501|PGRST202/i.test(r.body);

// ── 1. Superfície anon permitida ───────────────────────────────────────────
{
  const r = await rpc("find_org_by_invite_code", { _code: "NAOEXISTE1" });
  check("anon EXECUTA find_org_by_invite_code (superficie publica)", r.status === 200);
}
{
  const r = await rpc("invitation_lookup", { _token: "token-inexistente" });
  check("anon EXECUTA invitation_lookup (superficie publica)", r.status === 200);
}

// ── 2. Superfície anon bloqueada ───────────────────────────────────────────
for (const [fn, args] of [
  ["admin_list_leads", { _limit: 5 }],
  ["compute_cycle_risk", { _cycle_id: CYCLE_AURORA }],
  ["provision_subscription", { _org: ORG_AURORA }],
  ["accept_membership_invite", { _token: "x" }],
  ["verify_audit_chain", {}],
  // Este bloco prova ACL, não nulabilidade. O contrato _cycle=null permanece
  // válido para documentos sem ciclo e é exercitado em teste de domínio/DB.
  ["next_document_version", { _org: ORG_AURORA, _kind: "drps", _cycle: CYCLE_AURORA }],
  ["current_entitlements", {}],
  ["cycle_response_counts", {}],
]) {
  const r = await rpc(fn, args);
  check(`anon NAO executa ${fn}`, denied(r));
}

// ── 3. Login do usuário sintético ──────────────────────────────────────────
let token = null;
{
  const res = await fetch(`${URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: ANON, "Content-Type": "application/json" },
    body: JSON.stringify({ email: DEMO_OWNER, password: DEMO_PASSWORD }),
  });
  const j = await res.json().catch(() => ({}));
  token = j.access_token ?? null;
  check(
    "login do owner sintetico funciona (senha determinística de demo)",
    !!token,
    `HTTP ${res.status}`,
  );
}

if (token) {
  // ── 4. Caminhos reais do aplicativo continuam funcionando ────────────────
  {
    const r = await rest("organizations?select=id,name,data_classification", token);
    let rows = [];
    try {
      rows = JSON.parse(r.body);
    } catch {
      /* body não-JSON entra na asserção abaixo */
    }
    check(
      "authenticated LE organizations (policy org_select_own + current_org)",
      r.status === 200 && Array.isArray(rows) && rows.length === 1 && rows[0].id === ORG_AURORA,
      `HTTP ${r.status} ${r.body.slice(0, 120)}`,
    );
    check(
      "tenant sintetico exposto como SYNTHETIC pela API",
      Array.isArray(rows) && rows[0]?.data_classification === "SYNTHETIC",
      JSON.stringify(rows?.[0] ?? null),
    );
  }
  {
    const r = await rest(`organizations?select=id&id=eq.${ORG_HORIZONTE}`, token);
    check(
      "isolamento de tenant pela API: Aurora nao le Horizonte",
      r.status === 200 && r.body.trim() === "[]",
      `HTTP ${r.status} ${r.body.slice(0, 80)}`,
    );
  }
  for (const [fn, args] of [
    ["current_entitlements", {}],
    ["cycle_response_counts", {}],
    ["dashboard_response_count", {}],
    ["verify_audit_chain", {}],
    ["current_org_is_synthetic", {}],
  ]) {
    const r = await rpc(fn, args, token);
    check(
      `authenticated EXECUTA ${fn}`,
      r.status === 200,
      `HTTP ${r.status} ${r.body.slice(0, 90)}`,
    );
  }
  {
    const r = await rpc("current_org_is_synthetic", {}, token);
    check(
      "current_org_is_synthetic() = true no tenant sintetico",
      r.body.trim() === "true",
      r.body.slice(0, 40),
    );
  }

  // ── 5. Funções de servidor continuam fechadas para authenticated ─────────
  for (const [fn, args] of [
    ["seed_synthetic_rc1", {}],
    ["kb_chunks_pending_embeddings", {}],
    ["is_platform_admin", { _uid: "00000000-0000-4000-8000-00005a100001" }],
  ]) {
    const r = await rpc(fn, args, token);
    check(`authenticated NAO executa ${fn}`, denied(r), `HTTP ${r.status} ${r.body.slice(0, 90)}`);
  }

  // ── 6. Fronteira sintética resiste ao PATCH direto ───────────────────────
  {
    const r = await rest(`organizations?id=eq.${ORG_AURORA}`, token, {
      method: "PATCH",
      body: JSON.stringify({ data_classification: "REAL" }),
    });
    check(
      "PATCH REST de data_classification e bloqueado",
      r.status >= 400,
      `HTTP ${r.status} ${r.body.slice(0, 120)}`,
    );
  }
  {
    const r = await rest(`organizations?id=eq.${ORG_AURORA}`, token, {
      method: "PATCH",
      body: JSON.stringify({ environment_class: "PRODUCTION" }),
    });
    check(
      "PATCH REST de environment_class e bloqueado",
      r.status >= 400,
      `HTTP ${r.status} ${r.body.slice(0, 120)}`,
    );
  }
  {
    // Caminho legítimo de escrita da UI (src/routes/_authenticated.company.tsx)
    const r = await rest(`organizations?id=eq.${ORG_AURORA}`, token, {
      method: "PATCH",
      body: JSON.stringify({ headcount: 421 }),
    });
    check(
      "PATCH REST de headcount (coluna da allowlist) continua permitido",
      r.status < 300,
      `HTTP ${r.status} ${r.body.slice(0, 120)}`,
    );
  }
  {
    const r = await rest("responses?select=id", token);
    check(
      "authenticated NAO acessa responses diretamente",
      r.status >= 400 || r.body.trim() === "[]",
      `HTTP ${r.status} ${r.body.slice(0, 80)}`,
    );
  }
  {
    const r = await rest("user_roles?select=id", token);
    check(
      "authenticated NAO acessa user_roles diretamente",
      r.status >= 400,
      `HTTP ${r.status} ${r.body.slice(0, 80)}`,
    );
  }
}

console.log(results.join("\n"));
console.log("---");
console.log(`pass=${pass} fail=${fail}`);
console.log(fail === 0 ? "RESULT=PASS" : "RESULT=FAIL");
process.exit(fail === 0 ? 0 : 1);
