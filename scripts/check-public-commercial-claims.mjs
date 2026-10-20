#!/usr/bin/env node
// Static pass of the public-claims gate: applies the shared rules
// (commercial-claims-rules.mjs) to the source of every public surface. The same
// rules run against the rendered DOM and metadata in e2e/services-commercial.spec.ts.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { findClaimViolations, verifyFixtures } from "./commercial-claims-rules.mjs";

const root = resolve(import.meta.dirname, "..");
// Commercial and signup surfaces. Deliberately NOT listed (not commercial copy, and
// editing them is a legal/DPO or scientific decision, recorded in the report):
//  - token-gated flows (respond.$token, accept-invite, scientific-review.$token);
//    respond.$token carries a confidentiality sentence shown to a respondent who
//    marked a sensitive item ("nenhum dado pessoal é compartilhado com a empresa");
//  - instrument data (src/lib/instruments/copsoq2-*.ts), which cite their academic
//    source and must not be altered here.
// The rendered pages are also swept in e2e/services-commercial.spec.ts.
export const PUBLIC_FILES = [
  "src/routes/__root.tsx",
  "src/routes/index.tsx",
  "src/routes/services.tsx",
  "src/routes/pricing.tsx",
  "src/routes/como-funciona.tsx",
  "src/routes/privacy.tsx",
  "src/routes/terms.tsx",
  "src/routes/signup.index.tsx",
  "src/routes/signup.collaborator.tsx",
  "src/routes/signup.manager.tsx",
  "src/routes/signup.sst.tsx",
  "src/routes/login.tsx",
  "src/components/signup/SignupShell.tsx",
  "src/components/WaitlistForm.tsx",
  "src/components/landing/ConversionKit.tsx",
  "src/components/StageBanner.tsx",
  "src/lib/stage-banner.ts",
  "src/lib/services-catalog.ts",
  "src/lib/lead-form.ts",
  "public/sitemap.xml",
];

// Comments are not public copy; "https://" is not a comment.
export function stripComments(source, relative) {
  if (!/\.(?:ts|tsx)$/.test(relative)) return source;
  return source.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:\\])\/\/[^\n]*/g, "$1 ");
}

export function checkPublicFiles(files = PUBLIC_FILES) {
  const violations = [];
  for (const relative of files) {
    const content = stripComments(readFileSync(resolve(root, relative), "utf8"), relative);
    for (const violation of findClaimViolations(content)) {
      violations.push(`${relative}: ${violation}`);
    }
  }
  return violations;
}

if (process.argv.includes("--self-test")) {
  const failures = verifyFixtures();
  if (failures.length > 0) {
    throw new Error(`Fixtures do scanner de claims falharam:\n- ${failures.join("\n- ")}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const violations = checkPublicFiles();
  if (violations.length) {
    console.error(violations.join("\n"));
    process.exit(1);
  }
  console.log("public commercial claims: PASS");
}
