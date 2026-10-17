#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const PUBLIC_FILES = [
  "src/routes/index.tsx",
  "src/routes/services.tsx",
  "src/routes/pricing.tsx",
  "src/routes/como-funciona.tsx",
  "src/routes/privacy.tsx",
  "src/routes/terms.tsx",
  "src/routes/signup.index.tsx",
  "src/routes/signup.collaborator.tsx",
  "src/routes/signup.sst.tsx",
  "src/routes/login.tsx",
  "src/components/WaitlistForm.tsx",
  "src/components/landing/ConversionKit.tsx",
  "src/components/StageBanner.tsx",
  "src/lib/stage-banner.ts",
  "public/sitemap.xml",
];

function normalize(value) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function isQualified(text, index) {
  const context = text.slice(Math.max(0, index - 90), index + 130);
  return /\bnao\b|\bsem\b|\bdepende\b|\bpendente\b|\bnao ha promessa\b|\bnao substitui\b/.test(
    context,
  );
}

export function findClaimViolations(value) {
  const text = normalize(value);
  const violations = [];
  const checks = [
    [/garant\w* (?:a )?conformidade|em conformidade com/, "promessa de conformidade"],
    [
      /pronto para (?:auditoria|fiscalizacao)|aprovacao em fiscalizacao/,
      "promessa de auditoria/fiscalização",
    ],
    [/100 ?% anonimo|anonimato garantido/, "anonimato absoluto"],
    [/\broi\b|retorno financeiro garantido|economia garantida/, "retorno/economia sem evidência"],
    [/ia sem erro|resultado garantido/, "resultado garantido"],
    [/piloto oficial nr-1/, "promoção de piloto sem gates"],
    [
      /iso 45003|guia mte 2026|\brag\b|40\+ pais|\bdeadline\b|\bmultas?\b|fiscalizacao/,
      "claim regulatória/científica não validada",
    ],
    [/licenc\w* (?:do|da|para)|aprovacao cientifica/, "licença/aprovação não documentada"],
    [
      /nao compartilhar(?:emos|emos)? dados com terceiros/,
      "promessa contraditória de compartilhamento",
    ],
    [
      /pgr automatico|laudo automatico|diagnostico individual garantido/,
      "entrega ou diagnóstico garantido",
    ],
  ];
  for (const [pattern, label] of checks) {
    const match = text.match(pattern);
    if (match && !isQualified(text, match.index ?? 0)) violations.push(`${label}: ${match[0]}`);
  }
  return violations;
}

function checkPublicFiles() {
  const violations = [];
  for (const relative of PUBLIC_FILES) {
    const content = readFileSync(resolve(root, relative), "utf8");
    if (/PILOTO OFICIAL NR-1/i.test(content)) {
      violations.push(`${relative}: estágio técnico não pode promover piloto oficial`);
    }
    for (const violation of findClaimViolations(content))
      violations.push(`${relative}: ${violation}`);
  }
  return violations;
}

function selfTest() {
  const positive = [
    "Esta solução garante conformidade.",
    "Pronto para auditoria.",
    "Anonimato garantido.",
    "ROI garantido.",
    "ISO 45003 validada.",
    "PILOTO OFICIAL NR-1.",
  ];
  const negative = [
    "Não garante conformidade.",
    "Não substitui auditoria independente.",
    "Não há promessa de anonimato absoluto.",
    "Depende de gates operacionais.",
    "Demonstração somente com dados sintéticos.",
  ];
  for (const sample of positive)
    if (findClaimViolations(sample).length === 0)
      throw new Error(`Fixture positiva liberada: ${sample}`);
  for (const sample of negative)
    if (findClaimViolations(sample).length > 0)
      throw new Error(`Qualificação bloqueada: ${sample}`);
}

if (process.argv.includes("--self-test")) selfTest();
const violations = checkPublicFiles();
if (violations.length) {
  console.error(violations.join("\n"));
  process.exit(1);
}
console.log("public commercial claims: PASS");
