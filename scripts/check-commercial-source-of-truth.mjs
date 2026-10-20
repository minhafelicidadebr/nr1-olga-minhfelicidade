#!/usr/bin/env node
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const repoRoot = resolve(import.meta.dirname, "..");
const publicFiles = [
  "src/routes/index.tsx",
  "src/routes/services.tsx",
  "src/routes/pricing.tsx",
  "src/routes/como-funciona.tsx",
  "src/components/WaitlistForm.tsx",
  "src/components/landing/ConversionKit.tsx",
];

// Plan and price modules (SaaS tiers, monthly prices) belong to the SaaS domain:
// entitlements and billing read them, public surfaces never do.
const SAAS_DOMAIN_DIR = "src/lib/saas/";
const SAAS_PRICING_IMPORT =
  /["'](?:@\/lib\/saas\/|(?:\.{1,2}\/)+(?:lib\/)?saas\/|\.\/)(?:plans|services-pricing)["']/;
// Upstream (Lovable) keeps editing these two components, so they stay on disk. Both
// import the SaaS plan modules and nothing renders them. The exception holds only
// while no file imports them; wiring either one back into a page fails this check.
export const KNOWN_UNREFERENCED_PLAN_IMPORTERS = [
  "src/components/landing/HomeDecisionJourney.tsx",
  "src/components/landing/ServicePlans.tsx",
];
const ORPHAN_SPECIFIER = /["'][^"'\n]*[/.](?:HomeDecisionJourney|ServicePlans)["']/;

// Official NR-1 page (Ministério do Trabalho e Emprego). The gov.br path really is
// spelled "partitaria" and "normas-regulamentadora"; the variants "paritaria" and
// "normas-regulamentadoras" answered HTTP 404 when checked on 2026-10-19 and 2026-10-20. One URL in
// the page and in the claims matrix; the gate cannot fetch it, so it only pins them.
export const OFFICIAL_NR1_URL =
  "https://www.gov.br/trabalho-e-emprego/pt-br/acesso-a-informacao/participacao-social/conselhos-e-orgaos-colegiados/comissao-tripartite-partitaria-permanente/normas-regulamentadora/normas-regulamentadoras-vigentes/nr-1";
const NR1_URL_PATTERN = /https:\/\/www\.gov\.br\/trabalho-e-emprego\/[^\s"'<>)]*\/nr-1\b/g;
const NR1_URL_FILES = ["src/routes/services.tsx", "docs/governance/COMMERCIAL_CLAIMS_MATRIX.md"];

function sourceFiles(root) {
  const base = resolve(root, "src");
  if (!existsSync(base)) return [];
  return readdirSync(base, { recursive: true })
    .filter((entry) => typeof entry === "string")
    .map((entry) => `src/${entry.replaceAll("\\", "/")}`)
    .filter(
      (relative) =>
        /\.tsx?$/.test(relative) &&
        !/\.test\.tsx?$/.test(relative) &&
        !relative.startsWith("src/integrations/") &&
        !relative.endsWith("routeTree.gen.ts"),
    );
}

export function findSourceOfTruthViolations(root = repoRoot) {
  const read = (relative) => readFileSync(resolve(root, relative), "utf8");
  const catalog = read("src/lib/services-catalog.ts");
  const violations = [];

  for (const relative of publicFiles) {
    const content = read(relative);
    if (/from ["']@\/lib\/saas\/plans["']|from ["']\.\.?\/.*saas\/plans["']/.test(content)) {
      violations.push(`${relative}: rota/componente público importa planos SaaS`);
    }
    if (relative !== "src/routes/pricing.tsx" && /["']\/pricing(?:["'#?]|$)/.test(content)) {
      violations.push(`${relative}: destino comercial legado /pricing encontrado`);
    }
    if (
      /R\$\s*(?:9[.,]900|19[.,]900|7[.,]900|29[.,]800|37[.,]700)|(?:990000|1990000|790000)/.test(
        content,
      )
    ) {
      violations.push(`${relative}: literal de investimento A1–A3 fora do catálogo`);
    }
    if (/investmentNote|SERVICE_VISUALS|DECISION_PATH/.test(content)) {
      violations.push(`${relative}: segundo catálogo ou campo comercial legado encontrado`);
    }
  }

  if (!/CATALOG\s*=/.test(catalog) || !/satisfies Record<ServiceCode, Service>/.test(catalog)) {
    violations.push("services-catalog.ts não declara o contrato tipado único");
  }
  if (!/dataBoundary/.test(catalog) || !/commercialStatus/.test(catalog)) {
    violations.push("contrato condicional não declara fronteira de dados/status comercial");
  }

  const routeFiles = readdirSync(resolve(root, "src/routes"), { recursive: true });
  for (const entry of routeFiles) {
    if (typeof entry !== "string" || !entry.endsWith(".tsx") || entry.includes("pricing.tsx"))
      continue;
    const relative = `src/routes/${entry.replaceAll("\\", "/")}`;
    const content = read(relative);
    if (/from ["']@\/lib\/saas\/plans["']/.test(content))
      violations.push(`${relative}: importa PLANS em rota pública`);
  }

  for (const relative of NR1_URL_FILES) {
    const urls = read(relative).match(NR1_URL_PATTERN) ?? [];
    if (urls.length === 0) violations.push(`${relative}: sem a URL oficial da NR-1`);
    if (urls.some((url) => url !== OFFICIAL_NR1_URL)) {
      violations.push(`${relative}: URL da NR-1 diverge de OFFICIAL_NR1_URL (${urls.join(", ")})`);
    }
  }

  // Plan/price imports outside the SaaS domain, and re-wiring of the known leftovers.
  const known = new Set(KNOWN_UNREFERENCED_PLAN_IMPORTERS);
  for (const relative of sourceFiles(root)) {
    const content = read(relative);
    if (
      !relative.startsWith(SAAS_DOMAIN_DIR) &&
      !known.has(relative) &&
      SAAS_PRICING_IMPORT.test(content)
    ) {
      violations.push(
        `${relative}: importa saas/plans ou saas/services-pricing fora do domínio ${SAAS_DOMAIN_DIR}`,
      );
    }
    if (!known.has(relative) && ORPHAN_SPECIFIER.test(content)) {
      violations.push(
        `${relative}: religa um componente órfão que importa os planos SaaS (HomeDecisionJourney/ServicePlans)`,
      );
    }
  }
  for (const relative of known) {
    if (!existsSync(resolve(root, relative))) {
      violations.push(`${relative}: arquivo removido; retire-o da exceção em KNOWN_UNREFERENCED`);
    } else if (!SAAS_PRICING_IMPORT.test(read(relative))) {
      violations.push(`${relative}: já não importa planos SaaS; retire-o da exceção`);
    }
  }
  return violations;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const violations = findSourceOfTruthViolations();
  if (violations.length) {
    console.error(violations.join("\n"));
    process.exit(1);
  }
  const orphans = KNOWN_UNREFERENCED_PLAN_IMPORTERS.map((file) => file.split("/").at(-1));
  console.log(
    `commercial source of truth: PASS (planos SaaS só no domínio src/lib/saas; órfãos sem importador: ${orphans.join(", ")})`,
  );
}
