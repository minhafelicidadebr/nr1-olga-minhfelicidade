#!/usr/bin/env node
import { assertLoopbackBackend } from "./check-e2e-network-safety.mjs";

const safe = process.env.VITE_SUPABASE_URL || "http://127.0.0.1:54321";
assertLoopbackBackend(safe);
console.log("commercial network safety: PASS");
