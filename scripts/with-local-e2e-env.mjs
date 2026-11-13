#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import {
  assertCommercialE2EEnvironment,
  assertNoCommercialCredentials,
  LOCAL_BACKEND_ORIGIN,
  SYNTHETIC_E2E_KEY,
} from "./check-e2e-network-safety.mjs";

const [, , command, ...args] = process.argv;
if (!command) throw new Error("Usage: with-local-e2e-env.mjs <command> [args...]");

// Reject inherited production credentials/configuration before overwriting any
// variable. This keeps a direct commercial command from silently masking unsafe
// caller state.
assertNoCommercialCredentials(process.env);
const env = {
  ...process.env,
  VITE_SUPABASE_URL: LOCAL_BACKEND_ORIGIN,
  VITE_SUPABASE_PUBLISHABLE_KEY: SYNTHETIC_E2E_KEY,
  VITE_BUILD_COMMIT: "e2e-local",
  VITE_E2E_SYNTHETIC_FIXTURE: "synthetic-lead-v1",
  COMMERCIAL_E2E: "1",
};
assertCommercialE2EEnvironment(env);

delete env.SUPABASE_URL;
delete env.SUPABASE_SERVICE_ROLE_KEY;
delete env.SUPABASE_PUBLISHABLE_KEY;
delete env.LOVABLE_API_KEY;

const isWindows = process.platform === "win32";
const executable = isWindows ? (process.env.ComSpec ?? "cmd.exe") : command;
const commandName =
  isWindows && (command === "npm" || command === "npx") ? `${command}.cmd` : command;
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
