import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

export default class CommercialE2EReporter {
  constructor() {
    this.projects = new Map();
  }

  onTestEnd(test, result) {
    const projectName = test.parent.project()?.name ?? "unknown";
    const project = this.projects.get(projectName) ?? {
      name: projectName,
      tests: 0,
      passed: 0,
      failed: 0,
      skipped: 0,
    };
    project.tests += 1;
    if (result.status === "passed") project.passed += 1;
    else if (result.status === "skipped") project.skipped += 1;
    else project.failed += 1;
    this.projects.set(projectName, project);
  }

  onEnd(result) {
    const projects = [...this.projects.values()].sort((a, b) => a.name.localeCompare(b.name));
    const totalTests = projects.reduce((sum, project) => sum + project.tests, 0);
    const failedTests = projects.reduce((sum, project) => sum + project.failed, 0);
    const skippedTests = projects.reduce((sum, project) => sum + project.skipped, 0);
    const outputDir = resolve(process.cwd(), "artifacts");
    mkdirSync(outputDir, { recursive: true });
    writeFileSync(
      resolve(outputDir, "commercial-e2e-report.json"),
      JSON.stringify(
        {
          status: result.status,
          generatedAt: new Date().toISOString(),
          buildCommit: process.env.VITE_BUILD_COMMIT || null,
          backend: process.env.VITE_SUPABASE_URL || null,
          retries: 0,
          totalTests,
          failedTests,
          skippedTests,
          projects,
          networkGuard: "loopback-only",
        },
        null,
        2,
      ),
    );
  }
}
