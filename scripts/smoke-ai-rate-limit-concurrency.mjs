// ============================================================================
// SMOKE — concorrência real do check_and_increment_ai_rate_limit
// ----------------------------------------------------------------------------
// pgTAP (supabase/tests/database/31_ai_chat_rate_limit.test.sql) prova a
// lógica da função dentro de UMA sessão/transação sequencial — não prova
// comportamento sob concorrência real, porque todas as chamadas ali
// compartilham a mesma transação/conexão. Este script chama a RPC via
// PostgREST (service_role) com `Promise.all`, cada chamada HTTP abrindo sua
// própria conexão/transação de banco no pool do PostgREST — a mesma técnica
// já usada por scripts/smoke-wave-a.mjs para provar comportamento real da
// API, aqui aplicada para provar que:
//   - duas PRIMEIRAS requisições simultâneas para a MESMA chave nova nunca
//     retornam erro 23505 (unique violation) — a correção da criação
//     concorrente do bucket (INSERT ... ON CONFLICT DO NOTHING + SELECT FOR
//     UPDATE) está correta sob concorrência real, não apenas sequencial;
//   - concorrência exatamente no limite nunca permite mais do que `_limit`
//     requisições a passarem para a mesma chave na mesma janela;
//   - a contagem final bate exatamente com o número de requisições permitidas.
//
// Uso:
//   node scripts/smoke-ai-rate-limit-concurrency.mjs
// Requer o stack local do Supabase rodando (`supabase start`) com as
// migrations aplicadas (`supabase db reset --local`). Usa a service_role key
// padrão e determinística do ambiente local do Supabase CLI (não é um
// segredo — é a mesma chave documentada publicamente para `supabase start`;
// nunca usada contra um projeto remoto/real).
// ============================================================================

const URL = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? "http://127.0.0.1:54321";
const SERVICE_ROLE =
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

let pass = 0;
let fail = 0;
const results = [];
function check(name, ok, detail) {
  if (ok) pass++;
  else fail++;
  results.push(`${ok ? "ok  " : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

async function rpc(key, limit, windowSeconds) {
  const res = await fetch(`${URL}/rest/v1/rpc/check_and_increment_ai_rate_limit`, {
    method: "POST",
    headers: {
      apikey: SERVICE_ROLE,
      Authorization: `Bearer ${SERVICE_ROLE}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      _scope: "visitor",
      _key: key,
      _limit: limit,
      _window_seconds: windowSeconds,
    }),
  });
  const text = await res.text();
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    /* leave null; status/text still inspected below */
  }
  return { status: res.status, text, row: Array.isArray(parsed) ? parsed[0] : parsed };
}

// ── 1: two concurrent FIRST requests for a brand-new key never 23505 ──────
{
  const key = `concurrency-fresh-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const [a, b] = await Promise.all([rpc(key, 5, 60), rpc(key, 5, 60)]);
  check(
    "1a: first concurrent request for a fresh key did not error",
    a.status === 200,
    `HTTP ${a.status} ${a.text.slice(0, 150)}`,
  );
  check(
    "1b: second concurrent request for a fresh key did not error (no raw 23505)",
    b.status === 200,
    `HTTP ${b.status} ${b.text.slice(0, 150)}`,
  );
  check(
    "1c: both concurrent first requests were allowed (limit=5, only 2 used)",
    a.row?.allowed === true && b.row?.allowed === true,
    JSON.stringify({ a: a.row, b: b.row }),
  );
}

// ── 2: concurrency AT the limit boundary never over-admits ────────────────
{
  const key = `concurrency-boundary-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const LIMIT = 10;
  const CONCURRENT_REQUESTS = 25; // well over the limit, fired at once
  const responses = await Promise.all(
    Array.from({ length: CONCURRENT_REQUESTS }, () => rpc(key, LIMIT, 60)),
  );

  const errored = responses.filter((r) => r.status !== 200);
  check(
    "2a: no concurrent request against the same key at the limit boundary errored",
    errored.length === 0,
    errored.length > 0 ? `${errored.length} errored, e.g. ${errored[0].text.slice(0, 150)}` : "",
  );

  const allowedCount = responses.filter((r) => r.row?.allowed === true).length;
  const blockedCount = responses.filter((r) => r.row?.allowed === false).length;
  check(
    `2b: exactly ${LIMIT} of ${CONCURRENT_REQUESTS} concurrent requests were allowed (never more than the limit, even under real concurrency)`,
    allowedCount === LIMIT,
    `allowed=${allowedCount} blocked=${blockedCount}`,
  );
  check(
    `2c: the remaining ${CONCURRENT_REQUESTS - LIMIT} concurrent requests were correctly blocked`,
    blockedCount === CONCURRENT_REQUESTS - LIMIT,
    `allowed=${allowedCount} blocked=${blockedCount}`,
  );
  check(
    "2d: every blocked response reports a positive retry_after_seconds",
    responses
      .filter((r) => r.row?.allowed === false)
      .every((r) => (r.row?.retry_after_seconds ?? 0) > 0),
    JSON.stringify(responses.filter((r) => r.row?.allowed === false).map((r) => r.row)),
  );
}

console.log(results.join("\n"));
console.log("---");
console.log(`pass=${pass} fail=${fail}`);
console.log(fail === 0 ? "RESULT=PASS" : "RESULT=FAIL");
process.exit(fail === 0 ? 0 : 1);
