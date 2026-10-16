#!/usr/bin/env node
import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const reportPath = resolve(root, "artifacts/commercial-e2e-report.json");
const report = JSON.parse(readFileSync(reportPath, "utf8"));
const ageMs = Date.now() - statSync(reportPath).mtimeMs;
if (
  report.status !== "passed" ||
  report.buildCommit !== "e2e-local" ||
  report.backend !== "http://127.0.0.1:54321" ||
  report.retries !== 0 ||
  report.networkGuard !== "loopback-only" ||
  ageMs > 30 * 60 * 1000
) {
  throw new Error("Relatório E2E comercial ausente, stale ou sem guarda loopback verde.");
}
for (const project of ["desktop", "tablet", "mobile"])
  if (!report.projects.includes(project)) throw new Error(`Projeto E2E ausente: ${project}`);
console.log("commercial E2E report: PASS");
