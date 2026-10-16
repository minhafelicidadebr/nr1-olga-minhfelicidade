import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

export default class CommercialE2EReporter {
  onEnd(result) {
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
          projects: ["desktop", "tablet", "mobile"],
          networkGuard: "loopback-only",
        },
        null,
        2,
      ),
    );
  }
}
