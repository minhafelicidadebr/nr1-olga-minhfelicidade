#!/usr/bin/env node
import { URL } from "node:url";

export function assertLoopbackBackend(value) {
  const url = new URL(value);
  if (url.protocol !== "http:" || !["127.0.0.1", "localhost", "::1"].includes(url.hostname)) {
    throw new Error(`E2E backend must be loopback HTTP, received ${url.origin}`);
  }
  return url;
}

const backend = process.env.VITE_SUPABASE_URL || "http://127.0.0.1:54321";
assertLoopbackBackend(backend);
if (backend.includes("taoxjkinvloceuoqewci") || backend.includes("supabase.co")) {
  throw new Error("E2E backend points to a persistent Supabase project.");
}
if (process.env.LOVABLE_API_KEY) {
  throw new Error("E2E must not receive a production AI gateway key.");
}
console.log(`commercial network safety: PASS (${new URL(backend).origin})`);
