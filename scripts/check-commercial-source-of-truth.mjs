#!/usr/bin/env node
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const publicFiles = [
  "src/routes/index.tsx",
  "src/routes/services.tsx",
  "src/routes/pricing.tsx",
  "src/routes/como-funciona.tsx",
  "src/components/WaitlistForm.tsx",
  "src/components/landing/ConversionKit.tsx",
];
const catalog = readFileSync(resolve(root, "src/lib/services-catalog.ts"), "utf8");
const violations = [];

for (const relative of publicFiles) {
  const content = readFileSync(resolve(root, relative), "utf8");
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
  const relative = `src/routes/${entry}`;
  const content = readFileSync(resolve(root, relative), "utf8");
  if (/from ["']@\/lib\/saas\/plans["']/.test(content))
    violations.push(`${relative}: importa PLANS em rota pública`);
}

if (violations.length) {
  console.error(violations.join("\n"));
  process.exit(1);
}
console.log("commercial source of truth: PASS");
