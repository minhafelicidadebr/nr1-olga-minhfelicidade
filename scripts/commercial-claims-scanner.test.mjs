import { strict as assert } from "node:assert";
import { findClaimViolations } from "./check-public-commercial-claims.mjs";

assert(findClaimViolations("garante conformidade").length > 0);
assert(findClaimViolations("Não garante conformidade").length === 0);
assert(findClaimViolations("Não há promessa de anonimato absoluto").length === 0);
assert(findClaimViolations("dados sintéticos; não inserir dados reais").length === 0);

// Word-bounded patterns: ordinary words and code identifiers are not claims.
for (const innocent of [
  "Eixo mais frágil da gestão",
  "armazenamento e drag and drop",
  "avaliação simultânea",
]) {
  assert.equal(findClaimViolations(innocent).length, 0, `falso positivo: ${innocent}`);
}
// ...while the claims they were written to catch are still caught.
for (const claim of [
  "Nosso RAG responde com fontes oficiais",
  "Cumpra o deadline da NR-1",
  "Evite multa na fiscalização",
  "Evite multas",
]) {
  assert(findClaimViolations(claim).length > 0, `claim liberada: ${claim}`);
}
console.log("commercial claims scanner fixtures: PASS");
