// ============================================================================
// POSTFLIGHT TRACK S — verificação READ-ONLY de um backend de demonstração
// ============================================================================
// Executa SOMENTE leituras. Nenhum INSERT, UPDATE, DELETE, DDL, GRANT/REVOKE,
// alteração de runtime gate ou seed. Serve para provar, contra um ambiente
// remoto já provisionado e autorizado, os mesmos invariantes que o replay local
// prova — porque "passou local" não é evidência sobre o remoto.
//
// USO (só depois de o ambiente do Track S existir e ser autorizado):
//   $env:TRACK_S_DB_URL="postgresql://postgres:<senha>@<host>:5432/postgres"
//   node scripts/postflight-track-s.mjs
//
// O script NÃO tem credencial embutida e não tem fallback para nenhum backend.
// Sem TRACK_S_DB_URL explícito ele se recusa a rodar.
// ============================================================================

import { execFileSync } from "node:child_process";

const DB_URL = process.env.TRACK_S_DB_URL;
const PSQL = process.env.PSQL_BIN ?? "psql";
const DOCKER_CONTAINER = process.env.TRACK_S_DOCKER_CONTAINER ?? null;
// Container usado apenas como transporte do binário psql para uma URL remota.
// Diferente de TRACK_S_DOCKER_CONTAINER, não consulta o banco local do container.
const PSQL_CONTAINER_ARG = process.argv
  .find((arg) => arg.startsWith("--psql-container="))
  ?.slice("--psql-container=".length);
const PSQL_CONTAINER = process.env.TRACK_S_PSQL_CONTAINER ?? PSQL_CONTAINER_ARG ?? null;
if (PSQL_CONTAINER && !/^[a-zA-Z0-9_.-]+$/.test(PSQL_CONTAINER)) {
  console.error("TRACK_S_PSQL_CONTAINER invalido.");
  process.exit(2);
}
const EXPECTED_MIGRATIONS = process.env.TRACK_S_EXPECTED_MIGRATIONS ?? "42";
const EXPECTED_SEED_COUNTS = {
  organizations: process.env.TRACK_S_EXPECTED_SYNTHETIC_ORGANIZATIONS ?? "3",
  units: process.env.TRACK_S_EXPECTED_UNITS ?? "7",
  cycles: process.env.TRACK_S_EXPECTED_SYNTHETIC_CYCLES ?? "4",
};

if (!DB_URL) {
  console.error("TRACK_S_DB_URL ausente. Abortado sem backend padrao.");
  process.exit(2);
}

const FORBIDDEN_HOST_FRAGMENT = "taoxjkinvloceuoqewci";
if (DB_URL.includes(FORBIDDEN_HOST_FRAGMENT) && !DB_URL.includes("127.0.0.1")) {
  console.error("TRACK_S_DB_URL aponta para o projeto historico. Abortado.");
  process.exit(2);
}

const QUERY_TIMEOUT_MS = Number(process.env.TRACK_S_QUERY_TIMEOUT_MS ?? 10_000);
if (!Number.isFinite(QUERY_TIMEOUT_MS) || QUERY_TIMEOUT_MS < 1_000) {
  console.error("TRACK_S_QUERY_TIMEOUT_MS deve ser um numero >= 1000.");
  process.exit(2);
}

const STATEMENT_TIMEOUT_MS = Math.max(500, QUERY_TIMEOUT_MS - 1_000);
const CONNECT_TIMEOUT_SECONDS = Math.max(1, Math.floor(QUERY_TIMEOUT_MS / 2_000));
const READ_ONLY_PGOPTIONS = `-c default_transaction_read_only=on -c statement_timeout=${STATEMENT_TIMEOUT_MS}`;
const EXEC_OPTIONS = {
  encoding: "utf8",
  timeout: QUERY_TIMEOUT_MS,
  windowsHide: true,
  maxBuffer: 1024 * 1024,
};

function q(sql) {
  const args = ["-X", "-t", "-A", "-q", "-v", "ON_ERROR_STOP=1", "-c", sql];
  try {
    const out = PSQL_CONTAINER
      ? execFileSync(
          "docker",
          [
            "exec",
            "-i",
            "-e",
            `PGOPTIONS=${READ_ONLY_PGOPTIONS}`,
            "-e",
            `PGCONNECT_TIMEOUT=${CONNECT_TIMEOUT_SECONDS}`,
            PSQL_CONTAINER,
            "psql",
            DB_URL,
            ...args,
          ],
          EXEC_OPTIONS,
        )
      : DOCKER_CONTAINER
        ? execFileSync(
            "docker",
            [
              "exec",
              "-i",
              "-e",
              `PGOPTIONS=${READ_ONLY_PGOPTIONS}`,
              "-e",
              `PGCONNECT_TIMEOUT=${CONNECT_TIMEOUT_SECONDS}`,
              DOCKER_CONTAINER,
              "psql",
              "-U",
              "postgres",
              "-d",
              "postgres",
              ...args,
            ],
            EXEC_OPTIONS,
          )
        : execFileSync(PSQL, [DB_URL, ...args], {
            ...EXEC_OPTIONS,
            env: {
              ...process.env,
              PGOPTIONS: READ_ONLY_PGOPTIONS,
              PGCONNECT_TIMEOUT: String(CONNECT_TIMEOUT_SECONDS),
            },
          });
    const lines = out
      .trim()
      .split("\n")
      .filter((l) => l.trim().length > 0);
    return (lines[0] ?? "").trim();
  } catch (error) {
    const timedOut = error?.code === "ETIMEDOUT" || error?.signal === "SIGTERM";
    const status = Number.isInteger(error?.status) ? error.status : "UNKNOWN";
    const safeCode = /^[A-Z0-9_]+$/.test(String(error?.code ?? "")) ? error.code : "UNKNOWN";
    // Não incluir command/message/stderr: podem conter a connection string.
    return timedOut ? "__ERROR__ TIMEOUT" : `__ERROR__ CODE_${safeCode}_EXIT_${status}`;
  }
}

let pass = 0;
let fail = 0;
const rows = [];

function check(name, actual, expected) {
  const ok = String(actual) === String(expected);
  if (ok) pass++;
  else fail++;
  rows.push(`${ok ? "ok  " : "FAIL"}  ${name} = ${actual}${ok ? "" : ` (esperado ${expected})`}`);
}

// ── 1. MIGRATION_COUNT ──────────────────────────────────────────────────────
check(
  "MIGRATION_COUNT",
  q("SELECT count(*) FROM supabase_migrations.schema_migrations"),
  EXPECTED_MIGRATIONS,
);

// ── 2. RLS habilitado em toda tabela de tenant ──────────────────────────────
check(
  "TABLES_WITHOUT_RLS",
  q(`SELECT count(*) FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity`),
  "0",
);

// ── 3. ACL: PUBLIC não executa função de aplicação ──────────────────────────
check(
  "APP_FUNCTIONS_EXECUTABLE_BY_PUBLIC",
  q(`SELECT count(*) FROM pg_proc p
      WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f'
        AND p.prorettype <> 'trigger'::regtype
        AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
        AND has_function_privilege('public', p.oid, 'EXECUTE')`),
  "0",
);

// ── 4. SECDEF allowlist: superfície anon exata ──────────────────────────────
check(
  "ANON_RPC_SURFACE",
  q(`SELECT coalesce(string_agg(DISTINCT p.proname::text, ','
        ORDER BY p.proname::text), '')
       FROM pg_proc p
      WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f'
        AND p.prorettype <> 'trigger'::regtype
        AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
        AND has_function_privilege('anon', p.oid, 'EXECUTE')`),
  "find_org_by_invite_code,invitation_lookup,submit_canonical_response,submit_lead,submit_response",
);

// ── 5. Helpers de policy executáveis por authenticated ──────────────────────
check(
  "POLICY_HELPERS_MISSING_EXECUTE_FOR_AUTHENTICATED",
  q(`SELECT count(*) FROM pg_policies pol
      JOIN pg_proc p ON p.pronamespace = 'public'::regnamespace
     WHERE pol.schemaname = 'public'
       AND (coalesce(pol.qual,'') || ' ' || coalesce(pol.with_check,'')) LIKE '%' || p.proname || '(%'
       AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')`),
  "0",
);

// ── 6. search_path fixo em toda função de aplicação ─────────────────────────
check(
  "APP_FUNCTIONS_WITHOUT_SEARCH_PATH",
  q(`SELECT count(*) FROM pg_proc p
      WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f'
        AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
        AND (p.proconfig IS NULL
             OR NOT EXISTS (SELECT 1 FROM unnest(p.proconfig) c WHERE c LIKE 'search_path=%'))`),
  "0",
);

// ── 7. RISK_ENGINE fail-closed ──────────────────────────────────────────────
check(
  "RISK_ENGINE_ENABLED",
  q("SELECT enabled FROM public.runtime_gates WHERE key='risk_engine'"),
  "f",
);
check("RISK_SCORES_COUNT", q("SELECT count(*) FROM public.risk_scores"), "0");

// ── 7b. B-XL CANONICAL CONTRACT ─────────────────────────────────────────────
check(
  "CANONICAL_SHORT_ITEMS",
  q(
    "SELECT count(*) FROM public.instrument_items WHERE version_id='b2000000-0000-4000-8000-000000000002'",
  ),
  "40",
);
check(
  "CANONICAL_SHORT_DIMENSIONS",
  q(
    "SELECT count(*) FROM public.instrument_dimensions WHERE version_id='b2000000-0000-4000-8000-000000000002'",
  ),
  "23",
);
check(
  "CANONICAL_SHORT_SOURCE_LOCK",
  q(
    "SELECT release_hash FROM public.instrument_versions WHERE id='b2000000-0000-4000-8000-000000000002'",
  ),
  "6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97",
);
check(
  "CANONICAL_SHORT_GOVERNANCE",
  q(`SELECT status::text || '|' || usage_scope || '|' ||
      (manifest #>> '{governance,automaticGroConversion}')
      FROM public.instrument_versions
      WHERE id='b2000000-0000-4000-8000-000000000002'`),
  "in_review|synthetic_only|false",
);
check(
  "CANONICAL_SUBMISSION_RPC",
  q(
    "SELECT count(*) FROM pg_proc WHERE oid=to_regprocedure('public.submit_canonical_response(text,jsonb,boolean,text,timestamptz,text,uuid)')",
  ),
  "1",
);
check(
  "CANONICAL_AGGREGATE_RPC",
  q(
    "SELECT count(*) FROM pg_proc WHERE oid=to_regprocedure('public.copsoq_br_short_cycle_aggregate(uuid)')",
  ),
  "1",
);

// ── 8. SYNTHETIC BOUNDARY ───────────────────────────────────────────────────
check(
  "SYNTHETIC_ENVIRONMENT_GATE",
  q("SELECT enabled FROM public.runtime_gates WHERE key='synthetic_environment'"),
  "t",
);
check(
  "ORGANIZATIONS_UPDATE_TABLE_LEVEL_FOR_AUTHENTICATED",
  q(`SELECT count(*) FROM information_schema.role_table_grants
      WHERE table_schema='public' AND table_name='organizations'
        AND grantee='authenticated' AND privilege_type='UPDATE'`),
  "0",
);
check(
  "CLASSIFICATION_COLUMNS_IN_UPDATE_ALLOWLIST",
  q(`SELECT count(*) FROM information_schema.column_privileges
      WHERE table_schema='public' AND table_name='organizations'
        AND grantee='authenticated' AND privilege_type='UPDATE'
        AND column_name IN ('data_classification','environment_class')`),
  "0",
);

// ── 9. NO_REAL_DATA ─────────────────────────────────────────────────────────
check(
  "REAL_ORGANIZATIONS",
  q("SELECT count(*) FROM public.organizations WHERE data_classification='REAL'"),
  "0",
);
check(
  "NON_DEMO_ENVIRONMENT_ORGS",
  q("SELECT count(*) FROM public.organizations WHERE environment_class <> 'DEMO'"),
  "0",
);
check(
  "ORGANIZATIONS_WITH_CNPJ",
  q("SELECT count(*) FROM public.organizations WHERE cnpj IS NOT NULL"),
  "0",
);
check(
  "USERS_OUTSIDE_INVALID_TLD",
  q("SELECT count(*) FROM auth.users WHERE email NOT LIKE '%.invalid'"),
  "0",
);
check(
  "REAL_WORKER_RESPONSES",
  q(`SELECT count(*) FROM public.responses r
      JOIN public.cycles c ON c.id = r.cycle_id
     WHERE c.data_classification = 'real_worker'
        OR r.collection_context = 'real_worker'`),
  "0",
);

// ── 10. ACL exato das tabelas sensíveis (R4.1) ──────────────────────────────
// Contrato: os sete privilégios são proibidos efetivamente para anon e
// authenticated em responses, user_roles e leads. has_table_privilege também
// detecta privilégios herdados de PUBLIC, não só grants diretos.
for (const table of ["responses", "user_roles", "leads"]) {
  check(
    `${table.toUpperCase()}_ACL_EXACT`,
    q(`SELECT count(*) FROM (
        SELECT r.grantee, v.privilege_type
          FROM (VALUES ('anon'), ('authenticated')) AS r(grantee)
          CROSS JOIN (VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'),
                             ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) AS v(privilege_type)
         WHERE has_table_privilege(
           r.grantee,
           'public.${table}',
           v.privilege_type
         )
      ) unexpected`),
    "0",
  );
}

// ── 11. SEED_STATE ───────────────────────────────────────────────────────────
check(
  "SYNTHETIC_ORGANIZATIONS",
  q("SELECT count(*) FROM public.organizations WHERE data_classification='SYNTHETIC'"),
  EXPECTED_SEED_COUNTS.organizations,
);
check("SYNTHETIC_UNITS", q("SELECT count(*) FROM public.units"), EXPECTED_SEED_COUNTS.units);
check("SYNTHETIC_CYCLES", q("SELECT count(*) FROM public.cycles"), EXPECTED_SEED_COUNTS.cycles);
check(
  "PAID_SUBSCRIPTIONS",
  q(`SELECT count(*) FROM public.subscriptions s
      JOIN public.plans p ON p.code = s.plan_code
     WHERE p.monthly_price_cents > 0`),
  "0",
);

// ── 12. STORAGE deny-by-default ─────────────────────────────────────────────
check(
  "STORAGE_DOCUMENTS_UPDATE_DELETE_POLICIES",
  q(`SELECT count(*) FROM pg_policies
      WHERE schemaname='storage' AND tablename='objects'
        AND policyname IN ('docs_update_managers','docs_delete_managers')`),
  "0",
);

console.log(rows.join("\n"));
console.log("---");
console.log(`pass=${pass} fail=${fail}`);
console.log(fail === 0 ? "POSTFLIGHT_TRACK_S=PASS" : "POSTFLIGHT_TRACK_S=FAIL");
process.exit(fail === 0 ? 0 : 1);
