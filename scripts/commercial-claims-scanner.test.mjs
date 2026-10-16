import { strict as assert } from "node:assert";
import { findClaimViolations } from "./check-public-commercial-claims.mjs";

assert(findClaimViolations("garante conformidade").length > 0);
assert(findClaimViolations("Não garante conformidade").length === 0);
assert(findClaimViolations("Não há promessa de anonimato absoluto").length === 0);
assert(findClaimViolations("dados sintéticos; não inserir dados reais").length === 0);
console.log("commercial claims scanner fixtures: PASS");
