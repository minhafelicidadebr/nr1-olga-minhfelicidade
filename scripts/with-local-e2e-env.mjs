#!/usr/bin/env node
import { spawnSync } from "node:child_process";

const [, , command, ...args] = process.argv;
if (!command) throw new Error("Usage: with-local-e2e-env.mjs <command> [args...]");

const env = {
  ...process.env,
  VITE_SUPABASE_URL: "http://127.0.0.1:54321",
  VITE_SUPABASE_PUBLISHABLE_KEY: "e2e-local-publishable-key",
  VITE_BUILD_COMMIT: "e2e-local",
  COMMERCIAL_E2E: "1",
};
delete env.SUPABASE_URL;
delete env.SUPABASE_SERVICE_ROLE_KEY;
delete env.SUPABASE_PUBLISHABLE_KEY;
delete env.LOVABLE_API_KEY;

const backend = new URL(env.VITE_SUPABASE_URL);
const loopbackBackend =
  backend.protocol === "http:" && ["127.0.0.1", "localhost", "::1"].includes(backend.hostname);
if (!loopbackBackend) {
  throw new Error("E2E comercial abortado: o backend configurado não é loopback.");
}

const isWindows = process.platform === "win32";
const executable = isWindows ? (process.env.ComSpec ?? "cmd.exe") : command;
const commandName = command === "npm" || command === "npx" ? `${command}.cmd` : command;
const commandLine = [commandName, ...args]
  .map((arg, index) =>
    index === 0 || !/[\s"]/.test(arg) ? arg : `"${arg.replaceAll('"', '\\"')}"`,
  )
  .join(" ");
const spawnArgs = isWindows ? ["/d", "/s", "/c", commandLine] : args;

const result = spawnSync(executable, spawnArgs, {
  cwd: process.cwd(),
  env,
  stdio: "inherit",
  shell: false,
});
if (result.error) throw result.error;
if (result.status === null) throw new Error("Comando E2E terminou sem status.");
process.exit(result.status);
