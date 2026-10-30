import { strict as assert } from "node:assert";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { MAX_BUFFER, createRunner, envFileNotTracked } from "./release-check-lib.mjs";

const root = resolve(import.meta.dirname, "..");
const MIB = 1024 * 1024;
// The child exits from the write callback, that is, only after the whole chunk has been
// handed to the pipe. A stdout pipe is synchronous on Windows but asynchronous on POSIX
// (https://nodejs.org/api/process.html#a-note-on-process-io), so a bare
// `write(...); process.exit(n)` kept only 64-571 KiB of the 5 MiB on Linux (143 KiB on the CI
// runner) and made the test depend on the operating system instead of on the runner.
const emit = (megabytes, exitCode = 0) =>
  `node -e "process.stdout.write('x'.repeat(${megabytes} * 1048576), () => process.exit(${exitCode}))"`;

// 1. Large child output no longer fails with ENOBUFS (the repository-wide lint prints
//    thousands of lines). Control: the default 1 MiB buffer does fail on the same output.
assert(MAX_BUFFER >= 64 * MIB, "o buffer do release gate voltou a ser pequeno demais");
const run = createRunner(root);
assert.equal(run(emit(5), 60_000).length, 5 * MIB);
assert.throws(
  () => execSync(emit(5), { cwd: root, encoding: "utf8", stdio: "pipe", maxBuffer: MIB }),
  (error) => error.code === "ENOBUFS",
);

// 2. Output size never decides pass/fail: the exit status does, even with huge output.
assert.throws(
  () => run(emit(3, 3), 60_000),
  (error) => error.status === 3,
);
assert.equal(run('node -e "process.exit(0)"', 60_000), "");

// 3. "no .env in git index" keeps the origin/main semantics: tracked fails, untracked
//    passes, and an unavailable git is skipped (passes).
assert.equal(
  envFileNotTracked(() => ""),
  true,
);
assert.equal(
  envFileNotTracked(() => ".env\n"),
  false,
);
assert.equal(
  envFileNotTracked(() => {
    throw new Error("git: command not found");
  }),
  true,
);
assert.equal(envFileNotTracked(run), true, ".env não deve estar no índice do git");

// 4. The release gate keeps its blocking checks and reads their exit status.
const source = readFileSync(resolve(root, "scripts/release-check.mjs"), "utf8");
for (const needle of [
  'check("lint (0 errors)"',
  'run("npx eslint . --max-warnings 9999");',
  'check("npm audit (0 vulnerabilities)"',
  'run("npm audit --omit=dev", 180_000);',
  'check("typecheck (tsc --noEmit)"',
  'check("unit tests"',
  'check("build (production)"',
  "createRunner(root)",
  "process.exit(1)",
]) {
  assert(source.includes(needle), `release-check.mjs perdeu: ${needle}`);
}
assert(!/execSync/.test(source), "release-check.mjs voltou a chamar execSync sem o buffer");

console.log("release-check fixtures: PASS (buffer, exit status, .env, checks bloqueantes)");
