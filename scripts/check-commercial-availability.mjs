#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const authorization = readFileSync(resolve(root, "src/lib/commercial-authorization.ts"), "utf8");
const availability = readFileSync(resolve(root, "src/lib/commercial-availability.ts"), "utf8");

if (!/CURRENT_AUTHORIZATION:\s*AuthorizationRecord\s*\|\s*null\s*=\s*null/.test(authorization)) {
  throw new Error("CURRENT_AUTHORIZATION deve permanecer explicitamente nulo nesta entrega.");
}
if (!availability.includes('"interest_only"') || !availability.includes('"assisted_available"')) {
  throw new Error("Resolver público sem os dois estados fail-closed.");
}
if (!availability.includes("authorizedCommit !== buildCommit")) {
  throw new Error("Resolver não valida o SHA da build.");
}
if (!availability.includes("record.capacity")) {
  throw new Error("Resolver não valida o snapshot de capacidade.");
}

console.log("commercial availability: PASS (CURRENT_AUTHORIZATION=null; default fail-closed)");
