import { strict as assert } from "node:assert";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import {
  CLAIM_FAMILIES,
  CLAIM_FIXTURES,
  NEGATOR_DOES_NOT_COVER,
  findClaimViolations,
  stripAccents,
  verifyFixtures,
} from "./commercial-claims-rules.mjs";
import { PUBLIC_FILES, stripComments } from "./check-public-commercial-claims.mjs";

const root = resolve(import.meta.dirname, "..");
const labelOf = (id) => CLAIM_FAMILIES.find((family) => family.id === id).label;
const reports = (sample, id) =>
  findClaimViolations(sample).some((entry) => entry.startsWith(`${labelOf(id)}:`));

// 1. Per family: positive and negative fixtures, accented, unaccented and upper-case.
assert.deepEqual(verifyFixtures(), [], "fixtures do scanner falharam");
for (const family of CLAIM_FAMILIES) {
  assert(CLAIM_FIXTURES[family.id], `família sem fixtures: ${family.id}`);
}
for (const id of Object.keys(CLAIM_FIXTURES)) {
  assert(
    CLAIM_FAMILIES.some((family) => family.id === id),
    `fixtures de uma família que não existe: ${id}`,
  );
}
// The families the review named must exist, not only "something that matches".
for (const id of [
  "sla",
  "checkout",
  "depoimentos",
  "certificacao",
  "credenciais",
  "preco_saas",
  "compartilhamento",
]) {
  assert(
    CLAIM_FAMILIES.some((family) => family.id === id),
    `família ausente: ${id}`,
  );
}

// 2. Every match is examined: a benign limit must not hide a later promise.
assert(
  findClaimViolations("Não garante conformidade. Nossa plataforma garante conformidade total.")
    .length > 0,
);
assert(
  findClaimViolations(
    "Não garante conformidade. Não garante resultado. Garantimos conformidade sem complicação.",
  ).length > 0,
);

// 3. Only a negator that governs the claim exempts it. A negator after the claim,
//    in another clause or in an imperative does not.
for (const sample of NEGATOR_DOES_NOT_COVER) {
  assert(findClaimViolations(sample).length > 0, `negador alheio liberou: ${sample}`);
  assert(findClaimViolations(stripAccents(sample)).length > 0, `sem acento liberou: ${sample}`);
}
assert(reports("Garantimos conformidade sem complicação", "conformidade"));
assert(reports("Calcule o ROI da sua empresa, não perca tempo", "retorno"));
assert(reports("Fique pronto para auditoria sem esforço", "auditoria"));

// 4. A qualifier is not a negator: it never turns a prohibited promise into a limit.
for (const sample of [
  "Garantimos conformidade, sujeito à confirmação de escopo",
  "Pronto para auditoria (depende de gates operacionais)",
  "Anonimato garantido, pendente de revisão jurídica",
  "ROI garantido conforme o escopo",
]) {
  assert(findClaimViolations(sample).length > 0, `ressalva liberou a claim: ${sample}`);
}
// ...while limits that name no promise stay publishable.
for (const sample of [
  "Depende de gates operacionais.",
  "Demonstração somente com dados sintéticos.",
  "Dados sintéticos; não inserir dados reais de trabalhadores.",
  "Não substitui auditoria independente.",
]) {
  assert.deepEqual(findClaimViolations(sample), [], `limite bloqueado: ${sample}`);
}

// 5. A promise of "no sharing" is a positive claim; its own "não/nunca/sem" never exempts it.
for (const sample of [
  "Seus dados não serão compartilhados com terceiros",
  "Seus dados nao serao compartilhados com terceiros.",
  "Não compartilhamos dados com terceiros",
  "Nenhum dado é compartilhado com terceiros",
  "Nunca vendemos seus dados",
]) {
  assert(
    reports(sample, "compartilhamento"),
    `promessa de não compartilhamento liberada: ${sample}`,
  );
}

// 6. Real sentences from the public copy: the limit passes, the same sentence
//    without its negator is a violation (the gate is not passing by accident).
const REAL_COPY_PAIRS = [
  [
    "A jornada organiza decisões e evidências; não garante conformidade, aprovação, resultado financeiro ou aceitação por uma autoridade.",
    "A jornada organiza decisões e evidências; garante conformidade, aprovação, resultado financeiro ou aceitação por uma autoridade.",
  ],
  [
    "Sem checkout, cobrança ou promessa de contratação automática: o primeiro passo é o contato.",
    "Com checkout, cobrança ou contratação automática: o primeiro passo é a compra.",
  ],
  [
    "Nenhum conteúdo garante conformidade, resultado financeiro ou aceitação por autoridade.",
    "Este conteúdo garante conformidade, resultado financeiro ou aceitação por autoridade.",
  ],
  [
    "A proposta não promete anonimato absoluto. Controles e limitações precisam ser avaliados.",
    "A proposta promete anonimato absoluto. Controles e limitações precisam ser avaliados.",
  ],
  [
    "Não há checkout ou assinatura self-service nesta superfície.",
    "Há checkout e assinatura self-service nesta superfície.",
  ],
  [
    "Os materiais não constituem parecer técnico e não produzem diagnóstico individual, laudo ou PGR.",
    "Os materiais produzem diagnóstico individual, laudo ou PGR.",
  ],
];
for (const [limit, promise] of REAL_COPY_PAIRS) {
  assert.deepEqual(findClaimViolations(limit), [], `limite real bloqueado: ${limit}`);
  assert(findClaimViolations(promise).length > 0, `mutação sem negador liberada: ${promise}`);
}

// 7. Word-bounded patterns: ordinary words and code identifiers are not claims.
for (const innocent of [
  "Eixo mais frágil da gestão",
  "armazenamento e drag and drop",
  "avaliação simultânea",
  "A partir de R$ 9.900, sujeito à confirmação de escopo",
  "Até 200 colaboradores na referência de A1 e A2",
]) {
  assert.deepEqual(findClaimViolations(innocent), [], `falso positivo: ${innocent}`);
}

// 8. Comments are not public copy, URLs are not comments.
assert.equal(
  stripComments("const a = 1; // garante conformidade\nconst b = 2;", "x.ts").includes("garante"),
  false,
);
assert.equal(
  stripComments('const u = "https://example.test/a";', "x.ts").includes("https://example.test"),
  true,
);

// 9. The static pass reads real files.
for (const relative of PUBLIC_FILES) {
  assert(existsSync(resolve(root, relative)), `arquivo público ausente: ${relative}`);
}
for (const required of [
  "src/routes/__root.tsx",
  "src/lib/services-catalog.ts",
  "src/routes/privacy.tsx",
  "src/routes/terms.tsx",
  "src/components/signup/SignupShell.tsx",
  "src/routes/signup.manager.tsx",
]) {
  assert(PUBLIC_FILES.includes(required), `escopo do scanner sem ${required}`);
}

// 10. Modifier variants of a family are the same claim: a modifier between the
//     guarantee word and "de conformidade" or between "em" and "conformidade", a few
//     words between "conformidade" and "garantida", the guarantee verb in front of
//     "segurança" and the noun form "redução de N%".
const MODIFIER_VARIANTS = [
  ["Garantia total de conformidade com a NR-1", "conformidade"],
  ["Sua empresa em total conformidade com a NR-1", "conformidade"],
  ["Conformidade NR-1 garantida em 30 dias", "conformidade"],
  ["Garantimos a segurança dos seus dados", "seguranca"],
  ["Redução de 30% no absenteísmo", "retorno"],
];
for (const [sample, id] of MODIFIER_VARIANTS) {
  for (const spelling of [sample, stripAccents(sample)]) {
    assert(reports(spelling, id), `variante com modificador liberada (${id}): ${spelling}`);
  }
}
// ...while the matching limits stay publishable: a negator governs the claim, or sits
// between "conformidade" and "garantida".
for (const limit of [
  "Não garantimos conformidade.",
  "Não há garantia total de conformidade com a NR-1.",
  "Nenhuma empresa fica em total conformidade apenas por usar a jornada.",
  "A conformidade NR-1 não é garantida em nenhum prazo.",
  "Não garantimos a segurança dos seus dados.",
  "Sem promessa de redução de absenteísmo.",
  "Sem promessa de redução de 30% no absenteísmo.",
]) {
  for (const spelling of [limit, stripAccents(limit)]) {
    assert.deepEqual(findClaimViolations(spelling), [], `limite bloqueado: ${spelling}`);
  }
}

console.log(
  `commercial claims scanner fixtures: PASS (${CLAIM_FAMILIES.length} famílias, ${REAL_COPY_PAIRS.length} pares de texto real)`,
);
