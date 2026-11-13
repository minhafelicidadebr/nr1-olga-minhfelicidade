#!/usr/bin/env node
import { URL } from "node:url";

export const LOCAL_BACKEND_ORIGIN = "http://127.0.0.1:54321";
export const SYNTHETIC_E2E_KEY = "e2e-local-publishable-key";
export const SYNTHETIC_LEAD_FIXTURE = "synthetic-lead-v1";
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);
export const COMMERCIAL_SECRET_KEYS = [
  "SUPABASE_SERVICE_ROLE_KEY",
  "VITE_SUPABASE_SERVICE_ROLE_KEY",
  "SUPABASE_ACCESS_TOKEN",
  "SUPABASE_DB_PASSWORD",
  "LOVABLE_API_KEY",
  "OPENAI_API_KEY",
  "ANTHROPIC_API_KEY",
  "AI_GATEWAY_API_KEY",
];

export function isLoopbackHttp(value) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" && LOOPBACK_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

export function assertLoopbackBackend(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`E2E backend must be loopback HTTP, received ${String(value)}`);
  }
  if (url.protocol !== "http:" || !LOOPBACK_HOSTS.has(url.hostname)) {
    throw new Error(`E2E backend must be loopback HTTP, received ${url.origin}`);
  }
  return url;
}

function assertLoopbackIfConfigured(env, key) {
  const value = env[key];
  if (value && !isLoopbackHttp(value)) {
    throw new Error(`E2E abortado antes de requisições: ${key} precisa ser loopback.`);
  }
}

export function assertNoCommercialCredentials(env = process.env) {
  for (const key of COMMERCIAL_SECRET_KEYS) {
    if (env[key]) throw new Error(`E2E comercial abortado: credencial ${key} não é permitida.`);
  }
  for (const key of ["VITE_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_PUBLISHABLE_KEY"]) {
    if (env[key] && env[key] !== SYNTHETIC_E2E_KEY) {
      throw new Error(`E2E comercial abortado: ${key} não é uma chave sintética.`);
    }
  }
  assertLoopbackIfConfigured(env, "VITE_SUPABASE_URL");
  assertLoopbackIfConfigured(env, "SUPABASE_URL");
  assertLoopbackIfConfigured(env, "E2E_BASE_URL");
  if (env.E2E_ALLOW_EXTERNAL_CI === "1") {
    throw new Error(
      "E2E comercial abortado: autorização externa de CI não se aplica ao fluxo comercial.",
    );
  }
}

export function assertCommercialE2EEnvironment(env = process.env) {
  if (env.COMMERCIAL_E2E !== "1") return;
  assertNoCommercialCredentials(env);
  if (!env.VITE_SUPABASE_URL) {
    throw new Error("E2E comercial abortado antes de requisições: VITE_SUPABASE_URL ausente.");
  }
  const backend = assertLoopbackBackend(env.VITE_SUPABASE_URL);
  if (backend.origin !== LOCAL_BACKEND_ORIGIN) {
    throw new Error(`E2E comercial exige backend efêmero ${LOCAL_BACKEND_ORIGIN}.`);
  }
  if (env.VITE_SUPABASE_PUBLISHABLE_KEY !== SYNTHETIC_E2E_KEY) {
    throw new Error("E2E comercial abortado antes de requisições: chave sintética ausente.");
  }
  if (env.VITE_E2E_SYNTHETIC_FIXTURE !== SYNTHETIC_LEAD_FIXTURE) {
    throw new Error("E2E comercial abortado antes de requisições: fixture sintética ausente.");
  }
  if (env.E2E_BASE_URL && !isLoopbackHttp(env.E2E_BASE_URL)) {
    throw new Error("E2E comercial abortado antes de requisições: E2E_BASE_URL externo.");
  }
}

export function assertSafeRuntimeRequest(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`Request E2E inválida: ${String(value)}`);
  }
  if (url.protocol === "data:" || url.protocol === "blob:") return url;
  if (isLoopbackHttp(url.href)) return url;
  const externalCiAuthorized =
    process.env.CI === "true" && process.env.E2E_ALLOW_EXTERNAL_CI === "1";
  if (externalCiAuthorized) return url;
  throw new Error(`Request E2E externo bloqueado antes de envio: ${url.origin}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  assertCommercialE2EEnvironment(process.env);
  const backend = process.env.VITE_SUPABASE_URL || LOCAL_BACKEND_ORIGIN;
  if (backend.includes("taoxjkinvloceuoqewci") || backend.includes("supabase.co")) {
    throw new Error("E2E must not point to a persistent Supabase project.");
  }
  console.log(`commercial network safety: PASS (${new URL(backend).origin})`);
}
