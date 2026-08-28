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
// Alternativamente, contra o stack local (útil para validar o próprio script):
//   $env:TRACK_S_DB_URL="postgresql://postgres:postgres@127.0.0.1:54322/postgres"
//
// O script NÃO tem credencial embutida e NÃO tem fallback para nenhum backend.
// Sem TRACK_S_DB_URL explícito, ele se recusa a rodar — não existe caminho pelo
// qual ele aponte acidentalmente para o backend persistente de produção.
// ============================================================================

import { execFileSync } from "node:child_process";

const DB_URL = process.env.TRACK_S_DB_URL;
const PSQL = process.env.PSQL_BIN ?? "psql";
const DOCKER_CONTAINER = process.env.TRACK_S_DOCKER_CONTAINER ?? null;

if (!DB_URL) {
  console.error(
    "TRACK_S_DB_URL ausente. Este script nao tem backend padrao por design:\n" +
      "apontar para producao por omissao seria exatamente o acidente que ele evita.",
  );
  process.exit(2);
}

// Guarda explícita: recusa qualquer coisa que pareça ser o backend histórico.
const FORBIDDEN_HOST_FRAGMENT = "taoxjkinvloceuoqewci";
if (DB_URL.includes(FORBIDDEN_HOST_FRAGMENT) && !DB_URL.includes("127.0.0.1")) {
  console.error(
    `TRACK_S_DB_URL aponta para o projeto historico (${FORBIDDEN_HOST_FRAGMENT}). ` +
      "O Track S exige backend NOVO e isolado. Abortado.",
  );
  process.exit(2);
}

// Somente-leitura imposta pelo SERVIDOR, não por convenção do script:
// `default_transaction_read_only=on` faz o próprio PostgreSQL rejeitar
// qualquer escrita, inclusive uma que entrasse aqui por engano numa edição
// futura. É garantia mais forte do que confiar no texto do SQL.
const READ_ONLY_PGOPTIONS = "-c default_transaction_read_only=on";

/** Executa uma consulta somente-leitura e devolve o valor escalar. */
function q(sql) {
  const args = ["-t", "-A", "-q", "-v", "ON_ERROR_STOP=1", "-c", sql];
  try {
    const out = DOCKER_CONTAINER
      ? execFileSync(
          "docker",
          [
            "exec",
            "-i",
            "-e",
            `PGOPTIONS=${READ_ONLY_PGOPTIONS}`,
            DOCKER_CONTAINER,
            "psql",
            "-U",
            "postgres",
            "-d",
            "postgres",
            ...args,
          ],
          { encoding: "utf8" },
        )
      : execFileSync(PSQL, [DB_URL, ...args], {
          encoding: "utf8",
          env: { ...process.env, PGOPTIONS: READ_ONLY_PGOPTIONS },
        });
    const lines = out
      .trim()
      .split("\n")
      .filter((l) => l.trim().length > 0);
    return (lines[0] ?? "").trim();
  } catch (e) {
    return `__ERROR__ ${(e.stderr ?? e.message ?? "").toString().trim().slice(0, 200)}`;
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
// O ledger remoto precisa refletir a cadeia canônica aplicada.
check(
  "MIGRATION_COUNT",
  q("SELECT count(*) FROM supabase_migrations.schema_migrations"),
  process.env.TRACK_S_EXPECTED_MIGRATIONS ?? "40",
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
  "find_org_by_invite_code,invitation_lookup,submit_lead,submit_response",
);

// ── 5. Helpers de policy executáveis por authenticated (correção A.2) ───────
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

// ── 9. NO_REAL_DATA ────────────────────────────────────────────────────────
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
check("RESPONSES_COUNT", q("SELECT count(*) FROM public.responses"), "0");

// ── 10. RESPONSES / USER_ROLES sem acesso direto ────────────────────────────
check(
  "RESPONSES_DIRECT_GRANTS",
  q(`SELECT count(*) FROM information_schema.role_table_grants
      WHERE table_schema='public' AND table_name='responses'
        AND grantee IN ('anon','authenticated')`),
  "0",
);
check(
  "USER_ROLES_DIRECT_GRANTS",
  q(`SELECT count(*) FROM information_schema.role_table_grants
      WHERE table_schema='public' AND table_name='user_roles'
        AND grantee IN ('anon','authenticated')`),
  "0",
);

// ── 11. SEED_STATE ─────────────────────────────────────────────────────────
check(
  "SYNTHETIC_ORGANIZATIONS",
  q("SELECT count(*) FROM public.organizations WHERE data_classification='SYNTHETIC'"),
  "3",
);
check("SYNTHETIC_UNITS", q("SELECT count(*) FROM public.units"), "7");
check("SYNTHETIC_CYCLES", q("SELECT count(*) FROM public.cycles"), "3");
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
