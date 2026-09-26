// ============================================================================
// PREFLIGHT DE AMBIENTE — TRACK S (mascarado)
// ============================================================================
// Verifica que `.env.track-s.local` está presente, ignorado pelo git, coerente
// consigo mesmo, e que NENHUM segredo pode chegar ao bundle do frontend.
//
// NÃO IMPRIME VALOR ALGUM. A única informação derivada exibida são os últimos 6
// caracteres do project ref, suficientes para você confirmar que é o projeto
// certo e insuficientes para reconstruir qualquer credencial.
//
// Uso:  npm run preflight:track-s
// ============================================================================

import { existsSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

const ENV_FILE = ".env.track-s.local";
const envPath = resolve(process.cwd(), ENV_FILE);

const out = [];
let fail = 0;

function emit(name, value) {
  if (value !== true && !String(name).endsWith("SUFFIX")) fail++;
  out.push(`${name}=${value}`);
}

// ── 1. Arquivo presente ─────────────────────────────────────────────────────
const present = existsSync(envPath);
emit("TRACK_S_ENV_FILE_PRESENT", present);

if (!present) {
  console.log(out.join("\n"));
  console.log("---");
  console.log(`RESULT=FAIL (crie ${ENV_FILE} a partir de .env.track-s.example)`);
  process.exit(1);
}

// ── 2. Ignorado pelo git ────────────────────────────────────────────────────
// `git check-ignore` retorna 0 quando o caminho é ignorado.
let ignored = false;
try {
  execFileSync("git", ["check-ignore", "-q", ENV_FILE], { stdio: "ignore" });
  ignored = true;
} catch {
  ignored = false;
}
// Um arquivo já rastreado no index venceria o .gitignore.
let tracked = false;
try {
  execFileSync("git", ["ls-files", "--error-unmatch", ENV_FILE], { stdio: "ignore" });
  tracked = true;
} catch {
  tracked = false;
}
emit("TRACK_S_ENV_FILE_IGNORED", ignored && !tracked);

// ── Parse local, sem log ────────────────────────────────────────────────────
/** Parser mínimo de dotenv. Os valores ficam apenas em memória. */
function parseEnvFile(path) {
  const result = {};
  for (const rawLine of readFileSync(path, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const k = line.slice(0, eq).trim();
    let v = line.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    result[k] = v;
  }
  return result;
}

const env = parseEnvFile(envPath);

const projectRef = env.VITE_SUPABASE_PROJECT_ID || env.SUPABASE_PROJECT_ID || "";
const supabaseUrl = env.VITE_SUPABASE_URL || env.SUPABASE_URL || "";
const dbUrl = env.TRACK_S_DB_URL || "";

// ── 3. Sufixo do project ref (única informação derivada exibida) ────────────
out.push(`TRACK_S_PROJECT_REF_SUFFIX=${projectRef ? projectRef.slice(-6) : "<AUSENTE>"}`);
if (!projectRef) fail++;

// ── 4. A URL pública pertence ao mesmo projeto ──────────────────────────────
let urlHostMatch = false;
try {
  const host = new URL(supabaseUrl).host;
  urlHostMatch = Boolean(projectRef) && host === `${projectRef}.supabase.co`;
} catch {
  urlHostMatch = false;
}
emit("TRACK_S_URL_HOST_MATCH", urlHostMatch);

// ── 5. A connection string do banco pertence ao mesmo projeto ──────────────
// Supabase usa `db.<ref>.supabase.co` (direto) ou usuário `postgres.<ref>` no
// pooler. Basta provar que o ref aparece — sem revelar host, usuário ou senha.
let dbHostMatch = false;
if (projectRef && dbUrl) {
  try {
    const u = new URL(dbUrl);
    dbHostMatch =
      u.host.includes(projectRef) || decodeURIComponent(u.username).includes(projectRef);
  } catch {
    dbHostMatch = false;
  }
}
emit("TRACK_S_DB_HOST_MATCH", dbHostMatch);

// ── 6. Nenhum segredo com prefixo VITE_ ────────────────────────────────────
// O @lovable.dev/vite-tanstack-config injeta no bundle exatamente
// `loadEnv(mode, cwd, "VITE_")`. Logo, a condição necessária e suficiente para
// um segredo vazar é ele estar declarado com prefixo `VITE_`.
const SECRET_VALUE_PATTERNS = [
  /^sb_secret_/i,
  /service_role/i,
  /^postgres(ql)?:\/\//i,
  /^eyJ[\w-]+\.[\w-]+\.[\w-]+$/, // JWT (legacy service_role/anon key)
];
const SECRET_NAME_PATTERNS = [/SERVICE_ROLE/i, /SECRET/i, /PASSWORD/i, /DB_URL/i, /_DSN$/i];

const viteKeys = Object.keys(env).filter((k) => k.startsWith("VITE_"));
const serviceRoleInVite = viteKeys.filter(
  (k) =>
    /SERVICE_ROLE/i.test(k) ||
    /^sb_secret_/i.test(env[k] ?? "") ||
    /service_role/i.test(env[k] ?? ""),
);
emit("NO_SERVICE_ROLE_IN_VITE", serviceRoleInVite.length === 0);

const dbSecretInVite = viteKeys.filter(
  (k) =>
    SECRET_NAME_PATTERNS.some((re) => re.test(k)) ||
    SECRET_VALUE_PATTERNS.some((re) => re.test(env[k] ?? "")),
);
emit("NO_DB_SECRET_IN_VITE", dbSecretInVite.length === 0);

// ── 7. Nada de segredo no staging do git ───────────────────────────────────
let staged = [];
try {
  staged = execFileSync("git", ["diff", "--cached", "--name-only"], { encoding: "utf8" })
    .split(/\r?\n/)
    .filter(Boolean);
} catch {
  staged = [];
}
const secretStaged = staged.filter((f) => /^\.env/.test(f) && !/\.example$/.test(f));
emit("NO_SECRET_STAGED", secretStaged.length === 0);

console.log(out.join("\n"));
console.log("---");
// Nomes de chave são estruturais (não são valores), então podem ser exibidos
// para você corrigir o arquivo — nunca o conteúdo delas.
if (serviceRoleInVite.length)
  console.log(`CHAVES_VITE_COM_SERVICE_ROLE=${serviceRoleInVite.join(",")}`);
if (dbSecretInVite.length) console.log(`CHAVES_VITE_COM_SEGREDO=${dbSecretInVite.join(",")}`);
if (secretStaged.length) console.log(`ARQUIVOS_ENV_NO_STAGING=${secretStaged.join(",")}`);
console.log(fail === 0 ? "RESULT=PASS" : `RESULT=FAIL (${fail} verificacao(oes))`);
process.exit(fail === 0 ? 0 : 1);
