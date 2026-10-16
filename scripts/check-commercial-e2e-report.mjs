#!/usr/bin/env node
import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const reportPath = resolve(root, "artifacts/commercial-e2e-report.json");
const report = JSON.parse(readFileSync(reportPath, "utf8"));
const ageMs = Date.now() - statSync(reportPath).mtimeMs;
const expectedProjects = ["desktop", "tablet", "mobile"];
const projects = Array.isArray(report.projects) ? report.projects : [];
const projectNames = projects.map((project) => project?.name);
const duplicateNames = projectNames.filter((name, index) => projectNames.indexOf(name) !== index);
const completeProjects = expectedProjects.every((name) => projectNames.includes(name));
const projectsPass = projects.every(
  (project) =>
    typeof project?.name === "string" &&
    project.tests > 0 &&
    project.failed === 0 &&
    project.skipped === 0 &&
    project.passed === project.tests,
);
const countsMatch =
  report.totalTests === projects.reduce((sum, project) => sum + (project.tests || 0), 0) &&
  report.failedTests === projects.reduce((sum, project) => sum + (project.failed || 0), 0) &&
  report.skippedTests === projects.reduce((sum, project) => sum + (project.skipped || 0), 0);

if (
  report.status !== "passed" ||
  report.buildCommit !== "e2e-local" ||
  report.backend !== "http://127.0.0.1:54321" ||
  report.retries !== 0 ||
  report.networkGuard !== "loopback-only" ||
  ageMs > 30 * 60 * 1000 ||
  projectNames.length !== expectedProjects.length ||
  duplicateNames.length > 0 ||
  !completeProjects ||
  !projectsPass ||
  !countsMatch ||
  report.totalTests <= 0
) {
  throw new Error("Relatório E2E comercial ausente, parcial, stale ou sem guarda loopback verde.");
}
console.log("commercial E2E report: PASS");
