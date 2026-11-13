// Draft legal texts published at /terms and /privacy.
//
// The contact form stamps these versions into every lead's consent note, so one
// version must identify exactly one text. Whenever the wording of either page
// changes, bump `version` and `updatedAt` here (the pages and the form read them)
// and the E2E fixture regex in scripts/e2e-local-backend.mjs;
// src/lib/legal-documents.test.ts fails when they drift apart.
//
// A version number is not an approval: both texts are drafts that still need legal
// and DPO review. v0.3 is the rewritten wording of this branch (last text change
// 2026-10-16); v0.2 (21/07/2026) is the longer text published on origin/main.
export const LEGAL_DOCUMENTS = {
  terms: { version: "v0.3", updatedAt: "16/10/2026" },
  privacy: { version: "v0.3", updatedAt: "16/10/2026" },
} as const;

/** "v0.3" -> "0.3", as printed on the pages. */
export function legalVersionNumber(version: string): string {
  return version.replace(/^v/, "");
}
