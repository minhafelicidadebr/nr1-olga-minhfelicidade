#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const authorization = readFileSync(resolve(root, "src/lib/commercial-authorization.ts"), "utf8");
const availability = readFileSync(resolve(root, "src/lib/commercial-availability.ts"), "utf8");

if (!/CURRENT_AUTHORIZATION:\s*AuthorizationRecord\s*\|\s*null\s*=\s*null/.test(authorization)) {
  throw new Error("CURRENT_AUTHORIZATION deve permanecer explicitamente nulo nesta entrega.");
}
if (!availability.includes('return "interest_only";')) {
  throw new Error("Resolver público sem retorno explicitamente fail-closed.");
}
if (availability.includes('return "assisted_available";')) {
  throw new Error("Resolver não pode publicar disponibilidade positiva sem verificador de build.");
}
if (!availability.includes("verificador futuro") || !availability.includes("objeto Git")) {
  throw new Error("A limitação do verificador de evidências não está documentada.");
}

console.log("commercial availability: PASS (CURRENT_AUTHORIZATION=null; resolver fail-closed)");
