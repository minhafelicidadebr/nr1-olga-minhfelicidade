import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { LEGAL_DOCUMENTS, legalVersionNumber } from "./legal-documents";

const read = (relative: string) => readFileSync(resolve(process.cwd(), relative), "utf8");

describe("legal document stamps", () => {
  it("identifies each draft with a version and a dd/mm/yyyy date", () => {
    for (const document of Object.values(LEGAL_DOCUMENTS)) {
      expect(document.version).toMatch(/^v\d+\.\d+$/);
      expect(document.updatedAt).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
    }
    expect(legalVersionNumber("v0.3")).toBe("0.3");
  });

  it("does not reuse the v0.2 / 21/07/2026 stamp of the text published on origin/main", () => {
    // The wording was rewritten after v0.2; a v0.2 consent stamp would point at a different text.
    for (const document of Object.values(LEGAL_DOCUMENTS)) {
      expect(document.version).not.toBe("v0.2");
      expect(document.updatedAt).not.toBe("21/07/2026");
    }
  });

  it("prints the stamp on both pages and writes it into the lead note from the same constants", () => {
    for (const page of ["src/routes/privacy.tsx", "src/routes/terms.tsx"]) {
      const source = read(page);
      expect(source, page).toContain('from "@/lib/legal-documents"');
      expect(source, `${page}: versão escrita à mão`).not.toMatch(/Vers(?:ã|a)o\s+\d/);
      expect(source, `${page}: data escrita à mão`).not.toMatch(/\d{2}\/\d{2}\/\d{4}/);
    }
    const form = read("src/components/WaitlistForm.tsx");
    expect(form).toContain("LEGAL_DOCUMENTS.terms.version");
    expect(form).toContain("LEGAL_DOCUMENTS.privacy.version");
    expect(form).not.toMatch(/(?:TERMS|PRIVACY)_VERSION\s*=\s*"/);
  });

  it("keeps the loopback fixture regex on the same versions", () => {
    const escaped = (version: string) => version.replace(/\./g, "\\\\.");
    expect(read("scripts/e2e-local-backend.mjs")).toContain(
      `terms=${escaped(LEGAL_DOCUMENTS.terms.version)} \\\\| privacy=${escaped(LEGAL_DOCUMENTS.privacy.version)}$`,
    );
  });
});
