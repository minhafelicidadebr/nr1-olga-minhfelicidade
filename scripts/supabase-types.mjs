#!/usr/bin/env node
/**
 * P2.0 — Guardrail de tipos do Supabase.
 *
 * Gera / verifica `src/integrations/supabase/types.ts` a partir do stack
 * Supabase LOCAL (migrations aplicadas via `supabase db reset --local`).
 *
 *   node scripts/supabase-types.mjs           # regenera (sobrescreve types.ts)
 *   node scripts/supabase-types.mjs --check   # CI: falha se o arquivo commitado divergir
 *   node scripts/supabase-types.mjs --from <arquivo>  # aplica artifact do CI (sem Docker)
 *
 * Segurança: `--local` é fixo no código. Este script NUNCA consulta um projeto
 * remoto/linkado (staging/produção) — só o banco efêmero local/CI.
 *
 * A saída do gerador passa pelo Prettier com a config do repositório, para que
 * a comparação seja determinística e o arquivo commitado continue lint-clean.
 * No modo --check, o arquivo gerado é gravado em TYPES_DRIFT_OUT (padrão: tmp
 * do SO) para inspeção / upload como artifact do CI.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import * as prettier from "prettier";

const TARGET = resolve("src/integrations/supabase/types.ts");
const GENERATED_OUT = resolve(
  process.env.TYPES_DRIFT_OUT ?? join(tmpdir(), "supabase-types.generated.ts"),
);
const MAX_DIFF_LINES = 300;
const check = process.argv.includes("--check");

// `--from <arquivo>`: usa uma saída já gerada (ex.: artifact
// `supabase-types-generated` do CI) em vez de chamar o CLI — para máquinas sem
// Docker. O arquivo precisa ter vindo de `supabase gen types --local`.
const fromIdx = process.argv.indexOf("--from");
const fromFile = fromIdx > -1 ? process.argv[fromIdx + 1] : undefined;

function generateFromLocalStack() {
  const gen = spawnSync(
    "supabase",
    ["gen", "types", "typescript", "--local", "--schema", "public"],
    { encoding: "utf8", shell: process.platform === "win32", maxBuffer: 64 * 1024 * 1024 },
  );
  if (gen.status !== 0 || !gen.stdout) {
    console.error("types: falha ao executar `supabase gen types typescript --local`.");
    console.error(gen.stderr || gen.error?.message || "(sem saída)");
    console.error(
      "Pré-requisito: stack local ativo (`supabase start` + `supabase db reset --local`).",
    );
    process.exit(2);
  }
  return gen.stdout;
}

if (fromIdx > -1 && !fromFile) {
  console.error("types: `--from` exige o caminho do arquivo gerado.");
  process.exit(2);
}
const genOutput = fromFile ? readFileSync(resolve(fromFile), "utf8") : generateFromLocalStack();

// O gerador LOCAL (CLI 2.115.0) não emite o bloco `__InternalSupabase`, que o
// gerador hospedado emite com a versão do PostgREST do projeto. Esse bloco não
// deriva do schema das migrations, mas muda a tipagem do supabase-js; por isso é
// fixado aqui, explícito e revisável, em vez de sumir silenciosamente.
const POSTGREST_VERSION = "14.5";
const INTERNAL_BLOCK =
  "  // Allows to automatically instantiate createClient with right options\n" +
  "  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)\n" +
  "  __InternalSupabase: {\n" +
  `    PostgrestVersion: "${POSTGREST_VERSION}";\n` +
  "  };\n";

let raw = genOutput;
// Detecta a DECLARAÇÃO do bloco (os helpers no fim do arquivo também citam
// `__InternalSupabase` em `Omit<Database, "__InternalSupabase">`).
if (!/^\s*__InternalSupabase:\s*\{/m.test(raw)) {
  const anchor = /export type Database = \{\r?\n/;
  if (!anchor.test(raw)) {
    console.error("types: saída do gerador sem `export type Database = {` — formato inesperado.");
    process.exit(2);
  }
  raw = raw.replace(anchor, (m) => m + INTERNAL_BLOCK);
}

const config = (await prettier.resolveConfig(TARGET)) ?? {};
const generated = await prettier.format(raw, { ...config, filepath: TARGET });

if (!check) {
  writeFileSync(TARGET, generated);
  console.log(`types: ${TARGET} regenerado a partir do banco local.`);
  process.exit(0);
}

const committed = readFileSync(TARGET, "utf8").replace(/\r\n/g, "\n");
if (committed === generated) {
  console.log("types-drift: OK — types.ts commitado corresponde ao schema das migrations.");
  process.exit(0);
}

mkdirSync(dirname(GENERATED_OUT), { recursive: true });
writeFileSync(GENERATED_OUT, generated);

const diff = spawnSync("git", ["diff", "--no-index", "--unified=1", "--", TARGET, GENERATED_OUT], {
  encoding: "utf8",
  maxBuffer: 64 * 1024 * 1024,
});
const lines = (diff.stdout || "").split("\n");
console.error(lines.slice(0, MAX_DIFF_LINES).join("\n"));
if (lines.length > MAX_DIFF_LINES) {
  console.error(`... (+${lines.length - MAX_DIFF_LINES} linhas de diff; ver ${GENERATED_OUT})`);
}
console.error(
  "types-drift: FAIL — types.ts diverge do schema das migrations. " +
    "Rode `npm run types:gen` com o stack local (supabase db reset --local), ou " +
    "`npm run types:gen -- --from <artifact supabase-types-generated>`, e commite.",
);
process.exit(1);
