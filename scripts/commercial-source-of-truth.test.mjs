import { strict as assert } from "node:assert";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import {
  KNOWN_UNREFERENCED_PLAN_IMPORTERS,
  OFFICIAL_NR1_URL,
  findSourceOfTruthViolations,
} from "./check-commercial-source-of-truth.mjs";

const repoRoot = resolve(import.meta.dirname, "..");

// 1. The real tree is clean.
assert.deepEqual(findSourceOfTruthViolations(repoRoot), []);

// 2. A minimal copy of the files the check reads, then one mutation at a time.
const COPIED = [
  "src/lib/services-catalog.ts",
  "src/routes/index.tsx",
  "src/routes/services.tsx",
  "src/routes/pricing.tsx",
  "src/routes/como-funciona.tsx",
  "src/components/WaitlistForm.tsx",
  "src/components/landing/ConversionKit.tsx",
  ...KNOWN_UNREFERENCED_PLAN_IMPORTERS,
  "src/lib/saas/plans.ts",
  "src/lib/saas/services-pricing.ts",
  "src/lib/saas/entitlements.ts",
  "docs/governance/COMMERCIAL_CLAIMS_MATRIX.md",
];

function withTree(mutate) {
  const tree = mkdtempSync(join(tmpdir(), "source-of-truth-"));
  try {
    for (const relative of COPIED) {
      mkdirSync(dirname(join(tree, relative)), { recursive: true });
      cpSync(resolve(repoRoot, relative), join(tree, relative));
    }
    mutate(tree);
    return findSourceOfTruthViolations(tree);
  } finally {
    rmSync(tree, { recursive: true, force: true });
  }
}
const append = (tree, relative, text) =>
  writeFileSync(join(tree, relative), `${readFileSync(join(tree, relative), "utf8")}\n${text}\n`);
const create = (tree, relative, text) => {
  mkdirSync(dirname(join(tree, relative)), { recursive: true });
  writeFileSync(join(tree, relative), text);
};
const has = (violations, needle) => violations.some((entry) => entry.includes(needle));

assert.deepEqual(
  withTree(() => {}),
  [],
  "a cópia mínima deveria estar limpa",
);

// Re-wiring one of the leftovers into a page brings plan prices back: must fail.
for (const specifier of [
  "@/components/landing/HomeDecisionJourney",
  "@/components/landing/ServicePlans",
  "./ServicePlans",
  "../components/landing/HomeDecisionJourney",
]) {
  const violations = withTree((tree) =>
    append(tree, "src/routes/index.tsx", `import { X } from "${specifier}";`),
  );
  assert(has(violations, "religa um componente órfão"), `religação liberada: ${specifier}`);
}

// A new component that reads plans or prices outside the SaaS domain must fail.
for (const specifier of [
  "@/lib/saas/plans",
  "@/lib/saas/services-pricing",
  "../lib/saas/plans",
  "../../lib/saas/services-pricing",
]) {
  const violations = withTree((tree) =>
    create(
      tree,
      "src/components/landing/NewPricing.tsx",
      `import { PLANS } from "${specifier}";\nexport const x = PLANS;\n`,
    ),
  );
  assert(has(violations, "fora do domínio"), `import de planos liberado: ${specifier}`);
}

// The SaaS domain itself may read its own plans.
assert.deepEqual(
  withTree((tree) =>
    create(
      tree,
      "src/lib/saas/billing.ts",
      'import { getPlan } from "./plans";\nexport const b = getPlan;\n',
    ),
  ),
  [],
);

// Tests may import plans (they sit next to the SaaS domain).
assert.deepEqual(
  withTree((tree) =>
    create(
      tree,
      "src/components/landing/Other.test.tsx",
      'import { PLANS } from "@/lib/saas/plans";\n',
    ),
  ),
  [],
);

// A public page importing PLANS keeps failing both the page rule and the domain rule.
const pageImport = withTree((tree) =>
  append(tree, "src/routes/index.tsx", 'import { PLANS } from "@/lib/saas/plans";'),
);
assert(has(pageImport, "importa planos SaaS"));
assert(has(pageImport, "fora do domínio"));

// One official NR-1 URL in the page and in the matrix, and it is the resolvable spelling.
assert(
  OFFICIAL_NR1_URL.includes("comissao-tripartite-partitaria-permanente/normas-regulamentadora/"),
);
for (const file of ["src/routes/services.tsx", "docs/governance/COMMERCIAL_CLAIMS_MATRIX.md"]) {
  assert(readFileSync(resolve(repoRoot, file), "utf8").includes(OFFICIAL_NR1_URL), file);
  const diverged = withTree((tree) => {
    const target = join(tree, file);
    writeFileSync(target, readFileSync(target, "utf8").replaceAll("partitaria", "paritaria"));
  });
  assert(has(diverged, "URL da NR-1 diverge"), `URL divergente liberada em ${file}`);
  const missing = withTree((tree) => {
    const target = join(tree, file);
    writeFileSync(
      target,
      readFileSync(target, "utf8").replaceAll(
        OFFICIAL_NR1_URL,
        "https://example.test/nr-1-removida",
      ),
    );
  });
  assert(has(missing, "sem a URL oficial da NR-1"), `URL ausente liberada em ${file}`);
}

// The exception must stay honest: a removed or cleaned leftover leaves the list.
for (const orphan of KNOWN_UNREFERENCED_PLAN_IMPORTERS) {
  const removed = withTree((tree) => rmSync(join(tree, orphan)));
  assert(has(removed, "arquivo removido"), `exceção obsoleta aceita: ${orphan}`);
  const cleaned = withTree((tree) => create(tree, orphan, "export const noop = 1;\n"));
  assert(has(cleaned, "já não importa planos SaaS"), `exceção desnecessária aceita: ${orphan}`);
}

console.log("commercial source-of-truth fixtures: PASS");
