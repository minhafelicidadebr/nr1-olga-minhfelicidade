import type { Approval, InstrumentManifest, InstrumentStatus } from "./types";
import { DEMO_INSTRUMENT } from "./demo-instrument";
import { computeReleaseHash } from "./releaseHash";

// ─────────────────────────────────────────────────────────────────────────────
// Governança específica de manifestos não-demo (COPSOQ II e futuros
// manifestos reais) — Onda de fechamento do bloqueador P0 "Instrumento
// canônico governado".
// ─────────────────────────────────────────────────────────────────────────────
// Este módulo mantém `types.ts` (schema estrutural) e `registry.ts`
// (resolução/gate de campanha real) enxutos. As regras aqui são específicas
// de manifestos não-demo — comparam contra o `DEMO_INSTRUMENT` e envolvem
// lógica de transição de estado, algo que o schema Zod compartilhado não
// expressa bem de forma reutilizável (ver design.md, Decisão D1).
//
// Nenhuma função deste módulo é chamada implicitamente por `validateManifest`.
// Elas são invocadas explicitamente pelo processo de promoção de status e
// pelos testes de governança. Ref.: Requirements 1.1, ADR-0001.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Valores placeholder do manifesto de demonstração — nunca válidos como
 * evidência de licença para um manifesto real (COPSOQ II) em status
 * diferente de "draft". Ref.: Requirement 1.1, 1.2.
 */
export const DEMO_LICENSE_PLACEHOLDERS = {
    holder: DEMO_INSTRUMENT.license.holder,
    source: DEMO_INSTRUMENT.license.source,
    name: DEMO_INSTRUMENT.license.name,
} as const;

/**
 * Papéis operacionais do sistema que NÃO contam como revisão científica
 * independente, ainda que apareçam no campo `role` de um Approval_Record.
 * Ref.: Requirement 3.5.
 */
export const NON_SCIENTIFIC_ROLES = ["admin", "manager", "owner", "viewer", "dpo"] as const;

/**
 * Erro de governança lançado por qualquer verificação `assert*` deste
 * módulo. O campo `code` é estável e legível por máquina (ex.:
 * "license_placeholder_reused", "insufficient_approvals"), permitindo que o
 * processo de curadoria e os testes distingam o motivo exato da rejeição
 * sem depender de parsing de mensagem. Fail-closed, consistente com
 * `assertUsableForRealCampaign` existente em `registry.ts`.
 */
export class GovernanceViolation extends Error {
    constructor(
        message: string,
        public readonly code: string,
    ) {
        super(message);
        this.name = "GovernanceViolation";
    }
}

/**
 * Detecta se um manifesto é um COPSOQ_II_Manifest pela convenção de `code`
 * (prefixo "copsoq_ii_"). Convenção simples e explícita, testável, sem
 * heurística ambígua. Ref.: Requirement 1.1.
 */
export function isCopsoqIIManifest(manifest: InstrumentManifest): boolean {
    return manifest.code.startsWith("copsoq_ii_");
}

/** `true` quando o valor é vazio ou contém apenas espaços em branco. */
function isBlank(value: string): boolean {
    return value.trim().length === 0;
}

/**
 * Requirement 1.1/1.2: exige evidência de licença estruturada para
 * manifestos COPSOQ_II_Manifest.
 *
 * - Manifestos que não são COPSOQ II (ex.: `DEMO_INSTRUMENT`) nunca lançam
 *   aqui — esta verificação é específica de conteúdo real (Requirement 1.1,
 *   cláusula `WHERE`).
 * - `license.name`, `license.holder` e `license.source` não podem estar
 *   vazios (ou apenas espaços em branco), independentemente do `status`
 *   (Requirement 1.1).
 * - Para manifestos com `status !== "draft"`, `license.holder` e
 *   `license.source` também não podem reutilizar exatamente os valores
 *   placeholder do `DEMO_INSTRUMENT` (Requirement 1.2) — em `"draft"` o
 *   manifesto ainda está em construção e pode conter esses valores
 *   temporariamente.
 */
export function assertLicenseEvidence(manifest: InstrumentManifest): void {
    if (!isCopsoqIIManifest(manifest)) return;

    const { name, holder, source } = manifest.license;

    if (isBlank(name) || isBlank(holder) || isBlank(source)) {
        throw new GovernanceViolation(
            `COPSOQ II manifest "${manifest.code}" must have non-empty license.name, license.holder and license.source`,
            "license_missing",
        );
    }

    if (manifest.status !== "draft") {
        if (holder === DEMO_LICENSE_PLACEHOLDERS.holder || source === DEMO_LICENSE_PLACEHOLDERS.source) {
            throw new GovernanceViolation(
                `COPSOQ II manifest "${manifest.code}" must not reuse DEMO_INSTRUMENT license placeholder values once status is "${manifest.status}"`,
                "license_placeholder_reused",
            );
        }
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Requirement 1.4 / Property 2 — identificador de documento de licença.
// ─────────────────────────────────────────────────────────────────────────────
// O requirement deixa a forma exata do identificador em aberto ("ex.:
// identificador de acordo, número de licença ou URL do termo de uso"). Como
// nenhuma regex única e "óbvia" é definida pelo design, a heurística abaixo é
// documentada explicitamente para ser objetiva e testável, e pode ser
// refinada futuramente sem afetar o contrato público da função (apenas
// `code` e comportamento observável nos exemplos abaixo importam):
//
// Um valor conta como "identificador de documento" quando:
//   (a) parece uma URL — contém "http://", "https://" ou "www." (cobre
//       "license.url" preenchido com o link do termo de uso); OU
//   (b) contém um número de referência (ex.: "#123", "nº 45", "no. 7"); OU
//   (c) contém uma das palavras-chave de identificador de documento
//       ("licença"/"license", "acordo", "contrato") acompanhada de ao menos
//       um dígito em algum lugar do texto (ex.: "Acordo de licença nº
//       2024-01", "License agreement #55").
//
// Texto puramente descritivo genérico (ex.: "Licença cedida verbalmente pelo
// autor", "Uso autorizado pela organização") não passa por nenhum desses
// critérios porque não contém nem URL, nem número de referência, nem a
// combinação palavra-chave + dígito.
// ─────────────────────────────────────────────────────────────────────────────

const URL_LIKE_PATTERN = /https?:\/\/|www\./i;
const REFERENCE_NUMBER_PATTERN = /#\s*\d+|\bn[ºo°]\.?\s*\d+|\bno\.\s*\d+/i;
const DOCUMENT_KEYWORD_PATTERN = /licen[çc]a|license|acordo|contrato/i;
const ANY_DIGIT_PATTERN = /\d/;

/**
 * `true` quando `value` contém um identificador de documento de licença
 * reconhecível (URL, número de referência, ou palavra-chave de documento
 * combinada com um dígito) — ver heurística documentada acima. `false`
 * para valores vazios/ausentes ou texto puramente descritivo genérico.
 */
function containsLicenseDocumentIdentifier(value: string | undefined): boolean {
    if (!value) return false;
    const trimmed = value.trim();
    if (trimmed.length === 0) return false;

    if (URL_LIKE_PATTERN.test(trimmed)) return true;
    if (REFERENCE_NUMBER_PATTERN.test(trimmed)) return true;
    if (DOCUMENT_KEYWORD_PATTERN.test(trimmed) && ANY_DIGIT_PATTERN.test(trimmed)) return true;

    return false;
}

/**
 * Requirement 1.4 / Property 2: exige, na transição `"draft" → "in_review"`,
 * que `license.url` ou `license.source` referencie um identificador de
 * documento de licença (ver heurística de `containsLicenseDocumentIdentifier`
 * acima), distinto de texto descritivo genérico.
 *
 * Aplica-se apenas a COPSOQ_II_Manifest (Requirement 1, cláusula `WHERE`) —
 * para qualquer outro manifesto (ex.: `DEMO_INSTRUMENT`), esta verificação
 * não lança.
 */
export function assertLicenseIdentifierForReview(manifest: InstrumentManifest): void {
    if (!isCopsoqIIManifest(manifest)) return;

    const { url, source } = manifest.license;
    if (containsLicenseDocumentIdentifier(url) || containsLicenseDocumentIdentifier(source)) {
        return;
    }

    throw new GovernanceViolation(
        `COPSOQ II manifest "${manifest.code}" must reference a license document identifier (license.url or license.source) to transition from "draft" to "in_review"`,
        "license_identifier_missing",
    );
}

/**
 * Retorna os elementos de `values` que também aparecem em `demoValues`
 * (interseção), preservando a ordem de `values`.
 */
function intersect(values: string[], demoValues: string[]): string[] {
    const demoSet = new Set(demoValues);
    return values.filter((v) => demoSet.has(v));
}

/**
 * Requirement 2.2 / Property 3: rejeita quando ids de item, chaves de
 * dimensão ou textos de item do manifesto colidem com os do
 * `DEMO_INSTRUMENT` — ou seja, quando o manifesto reusa conteúdo sintético
 * de demonstração como se fosse conteúdo oficial do COPSOQ II.
 *
 * Aplica-se apenas a COPSOQ_II_Manifest (mesmo padrão das demais funções
 * deste módulo) — para qualquer outro manifesto, esta verificação não
 * lança.
 *
 * Se qualquer um dos três conjuntos (ids de item, chaves de dimensão,
 * textos de item) tiver interseção não vazia com o equivalente do
 * `DEMO_INSTRUMENT`, lança `GovernanceViolation` com code
 * `"demo_content_reused"`, indicando na mensagem qual(is) conjunto(s)
 * colidiu(ram). Se os três conjuntos forem completamente disjuntos, não
 * lança.
 */
export function assertNotDemoContent(manifest: InstrumentManifest): void {
    if (!isCopsoqIIManifest(manifest)) return;

    const collidingItemIds = intersect(
        manifest.items.map((i) => i.id),
        DEMO_INSTRUMENT.items.map((i) => i.id),
    );
    const collidingDimensionKeys = intersect(
        manifest.dimensions.map((d) => d.key),
        DEMO_INSTRUMENT.dimensions.map((d) => d.key),
    );
    const collidingItemTexts = intersect(
        manifest.items.map((i) => i.text),
        DEMO_INSTRUMENT.items.map((i) => i.text),
    );

    if (
        collidingItemIds.length === 0 &&
        collidingDimensionKeys.length === 0 &&
        collidingItemTexts.length === 0
    ) {
        return;
    }

    const parts: string[] = [];
    if (collidingItemIds.length > 0) {
        parts.push(`item id(s) [${collidingItemIds.join(", ")}]`);
    }
    if (collidingDimensionKeys.length > 0) {
        parts.push(`dimension key(s) [${collidingDimensionKeys.join(", ")}]`);
    }
    if (collidingItemTexts.length > 0) {
        parts.push(`item text(s) [${collidingItemTexts.join(", ")}]`);
    }

    throw new GovernanceViolation(
        `COPSOQ II manifest "${manifest.code}" reuses DEMO_INSTRUMENT content: ${parts.join("; ")}`,
        "demo_content_reused",
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// Requirement 3.1/3.3/3.5 / Property 6 — approvals científicos suficientes.
// ─────────────────────────────────────────────────────────────────────────────
// `role` é comparado de forma case-insensitive contra `NON_SCIENTIFIC_ROLES`.
// Justificativa: `NON_SCIENTIFIC_ROLES` deriva dos mesmos valores de papel
// usados pelo sistema de organizações (ex.: "admin", "manager"), que em
// alguns pontos de entrada de dados podem chegar com capitalização
// inconsistente (ex.: "Admin", "ADMIN") sem que isso mude o significado do
// papel. Tratar a comparação como case-sensitive permitiria contornar o
// gate trivialmente (ex.: registrar role "Admin" em vez de "admin") sem
// nenhum ganho de expressividade — não há papel científico legítimo cujo
// nome dependa de capitalização para se distinguir de um papel operacional.
// `reviewer`, por outro lado, identifica uma pessoa (não um enum fechado de
// valores conhecidos) — é comparado de forma exata (após `trim`), sem
// normalização de caixa, para não colapsar acidentalmente nomes distintos
// que apenas coincidam ignorando capitalização.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Requirement 3.1/3.3/3.5 / Property 6: exige ao menos 2 `Approval_Records`
 * com `reviewer` distintos entre si e cujo `role` não pertença a
 * `NON_SCIENTIFIC_ROLES`, para permitir a transição de status de um
 * Instrument_Manifest para `"production_approved"`.
 *
 * Nota sobre aplicabilidade (decisão documentada, ver design.md D1 e
 * requirements.md Requirement 3): diferente de `assertLicenseEvidence`,
 * `assertLicenseIdentifierForReview` e `assertNotDemoContent` acima — que se
 * restringem explicitamente a COPSOQ_II_Manifest porque os Acceptance
 * Criteria dos Requirements 1 e 2 usam a cláusula `WHERE`
 * (`isCopsoqIIManifest`) explicitamente — o Requirement 3 (Acceptance
 * Criteria 3.1, 3.3, 3.5) refere-se genericamente a "Instrument_Manifest",
 * sem essa restrição de prefixo de `code`. O design.md (Decisão D1) também
 * enquadra as regras de governança de forma mais ampla: "específicas de
 * manifestos COPSOQ II (ou de qualquer manifesto não-demo)". Por isso,
 * `assertApprovalsSufficient` NÃO é restrita por `isCopsoqIIManifest`: ela se
 * aplica a qualquer `InstrumentManifest` recebido como argumento, e não
 * apenas a manifestos com `code` no padrão `copsoq_ii_*`. Isso é seguro e
 * consistente com o restante do módulo porque: (a) nenhuma função aqui é
 * chamada implicitamente por `validateManifest` — todas exigem invocação
 * explícita pelo processo de promoção de status (fluxo que só existe para
 * manifestos reais/não-demo, nunca para o `DEMO_INSTRUMENT`); e (b) o
 * `DEMO_INSTRUMENT` nunca transiciona para `"production_approved"` — seu
 * status permanece permanentemente `"demo"` (Requirement 7.5) — portanto
 * esta verificação nunca é de fato exercitada contra ele em fluxo real,
 * ainda que a função aceite chamá-la para qualquer manifesto sem lançar por
 * não ser COPSOQ II.
 *
 * Não lança se houver ao menos 2 approvals qualificados; lança
 * `GovernanceViolation` com code `"insufficient_approvals"` caso contrário
 * (0 approvals, 1 approval qualificado, approvals qualificados do mesmo
 * `reviewer`, ou approvals com `role` apenas operacional).
 */
export function assertApprovalsSufficient(manifest: InstrumentManifest): void {
    const isNonScientificRole = (role: string): boolean => {
        const normalized = role.trim().toLowerCase();
        return (NON_SCIENTIFIC_ROLES as readonly string[]).some(
            (nonScientific) => nonScientific.toLowerCase() === normalized,
        );
    };

    const distinctScientificReviewers = new Set(
        manifest.approvals
            .filter((approval) => !isNonScientificRole(approval.role))
            .map((approval) => approval.reviewer.trim()),
    );

    if (distinctScientificReviewers.size >= 2) return;

    throw new GovernanceViolation(
        `Instrument manifest "${manifest.code}" requires at least 2 Approval_Records from distinct scientific reviewers (role outside NON_SCIENTIFIC_ROLES) to transition to "production_approved"`,
        "insufficient_approvals",
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// Requirement 3.4 / Property 7 — invalidação de approvals por mudança de
// release hash.
// ─────────────────────────────────────────────────────────────────────────────
// Convenção de changelog ASSUMIDA (documentada aqui porque nenhum campo novo
// é adicionado ao `ApprovalSchema` — ver design.md, seção "Data Models",
// "Extensão do InstrumentManifest"):
//
//   Toda vez que o núcleo científico do manifesto muda (novo `Release_Hash`),
//   uma entrada é adicionada a `manifest.changelog` no formato EXATO:
//
//     "<version> — release_hash:<hash> — approved_at:<ISO-date>"
//
//   Esse formato é o mesmo que `buildApprovalChangelogEntry` (task 7.1,
//   ainda não implementada nesta task) deverá produzir — ESTA função assume
//   esse formato e depende dele para funcionar corretamente. Se a task 7.1
//   gerar um formato diferente, esta função precisará ser atualizada em
//   conjunto (ou `buildApprovalChangelogEntry` deve ser ajustada para
//   respeitar exatamente este formato). Isso é uma dependência futura
//   explícita entre as duas tasks.
//
// Algoritmo:
//   1. Computa `currentHash = await computeReleaseHash(manifest)`.
//   2. Procura, em `manifest.changelog`, a entrada MAIS RECENTE (percorrida
//      de trás para frente) que contenha a substring
//      `release_hash:<currentHash>`.
//      - Se NENHUMA entrada contiver o hash atual, TODOS os approvals
//        existentes são tratados como "stale" (fail-closed: o núcleo
//        científico mudou e não há nenhum registro de changelog confirmando
//        que o hash atual foi formalmente registrado).
//      - Se uma entrada for encontrada, extrai a data ISO após o marcador
//        `approved_at:` daquela entrada (`cutoffDate`). Approvals cujo campo
//        `date` (parseado como `Date`) seja anterior a `cutoffDate` são
//        "stale"; approvals cujo `date` seja igual ou posterior a
//        `cutoffDate` são válidos. Se a entrada do hash atual não contiver
//        um `approved_at:<ISO-date>` parseável, todos os approvals também
//        são tratados como stale (mesma postura fail-closed — não há como
//        estabelecer o corte temporal de forma confiável).
//   3. Approvals com `date` não parseável como `Date` válida são tratados
//      como stale (fail-closed).
// ─────────────────────────────────────────────────────────────────────────────

const RELEASE_HASH_ENTRY_PATTERN = (hash: string): RegExp =>
    new RegExp(`release_hash:${hash}\\b`);
const APPROVED_AT_PATTERN = /approved_at:(\S+)/;

/** `true` quando `value` é parseável como uma data válida. */
function isParsableDate(value: string): boolean {
    return !Number.isNaN(new Date(value).getTime());
}

/**
 * Encontra, em `changelog`, a entrada mais recente (percorrida de trás para
 * frente) que contém `release_hash:<currentHash>`, e extrai a data associada
 * ao marcador `approved_at:<ISO-date>` daquela entrada.
 *
 * Retorna `undefined` quando nenhuma entrada contém o hash atual, OU quando
 * a entrada encontrada não contém um `approved_at:` com data parseável —
 * ambos os casos levam ao comportamento fail-closed descrito acima.
 */
function findCurrentHashCutoffDate(changelog: string[], currentHash: string): Date | undefined {
    const hashPattern = RELEASE_HASH_ENTRY_PATTERN(currentHash);

    for (let i = changelog.length - 1; i >= 0; i--) {
        const entry = changelog[i];
        if (!hashPattern.test(entry)) continue;

        const match = entry.match(APPROVED_AT_PATTERN);
        if (!match) return undefined;

        const cutoff = new Date(match[1]);
        if (Number.isNaN(cutoff.getTime())) return undefined;

        return cutoff;
    }

    return undefined;
}

/**
 * Filtra `manifest.approvals`, retornando apenas os approvals considerados
 * válidos (não-stale) em relação a `currentHash`, conforme a convenção de
 * changelog documentada acima. Função auxiliar não-exportada, reaproveitável
 * por outras verificações de governança que precisem do mesmo filtro (ex.:
 * uma futura versão de `assertApprovalsSufficient` que já descarte approvals
 * stale antes de contar revisores distintos).
 */
function filterValidApprovals(manifest: InstrumentManifest, currentHash: string): Approval[] {
    const cutoffDate = findCurrentHashCutoffDate(manifest.changelog, currentHash);

    // Nenhuma entrada de changelog confirma o hash atual (ou a entrada
    // encontrada não tem data parseável) — fail-closed: todos stale.
    if (cutoffDate === undefined) return [];

    return manifest.approvals.filter((approval) => {
        if (!isParsableDate(approval.date)) return false;
        return new Date(approval.date).getTime() >= cutoffDate.getTime();
    });
}

/**
 * Requirement 3.4 / Property 7: verifica que, após remover os
 * `Approval_Records` invalidados por uma mudança no `Release_Hash` (ver
 * convenção de changelog documentada acima), ainda restam approvals
 * suficientes (mesmo critério de `assertApprovalsSufficient`: ao menos 2
 * revisores distintos com role científico) para permitir a transição para
 * `"production_approved"`.
 *
 * Diferente das demais funções `assert*` deste módulo, esta é assíncrona
 * porque depende de `computeReleaseHash`, que usa `crypto.subtle.digest`.
 *
 * Lança `GovernanceViolation` com code `"approvals_stale_release_hash"`
 * quando, após o filtro de approvals válidos, não restarem ao menos 2
 * approvals de revisores científicos distintos. Não lança quando restarem
 * approvals suficientes.
 */
export async function assertApprovalsMatchCurrentHash(manifest: InstrumentManifest): Promise<void> {
    const currentHash = await computeReleaseHash(manifest);
    const validApprovals = filterValidApprovals(manifest, currentHash);

    // Reaproveita o mesmo critério de suficiência de `assertApprovalsSufficient`
    // (≥2 reviewers distintos com role científico), aplicado apenas ao
    // subconjunto de approvals não-stale.
    const manifestWithValidApprovalsOnly: InstrumentManifest = {
        ...manifest,
        approvals: validApprovals,
    };

    try {
        assertApprovalsSufficient(manifestWithValidApprovalsOnly);
    } catch (err) {
        if (err instanceof GovernanceViolation) {
            throw new GovernanceViolation(
                `Instrument manifest "${manifest.code}" has no approvals valid for the current release hash (${currentHash}); previous approvals were invalidated by a change in scientific core content and require re-review`,
                "approvals_stale_release_hash",
            );
        }
        throw err;
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Requirement 6.1 / Property 11 — builder de entrada de changelog de
// aprovação.
// ─────────────────────────────────────────────────────────────────────────────
// Produz a entrada de changelog no MESMO formato exato assumido por
// `assertApprovalsMatchCurrentHash` acima (`RELEASE_HASH_ENTRY_PATTERN` /
// `APPROVED_AT_PATTERN`):
//
//   "<version> — release_hash:<hash> — approved_at:<ISO-date>"
//
// Esta é a dependência explícita documentada na task 4.3: qualquer mudança
// neste formato exige atualização em conjunto de `assertApprovalsMatchCurrentHash`.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Requirement 6.1 / Property 11: constrói a entrada de changelog registrada
 * quando um Instrument_Manifest transiciona para `"production_approved"`,
 * contendo o número de versão, a data de aprovação (serializada como ISO
 * via `date.toISOString()`) e o `Release_Hash` correspondente.
 *
 * O formato produzido é exatamente o exigido por
 * `assertApprovalsMatchCurrentHash` (`RELEASE_HASH_ENTRY_PATTERN` /
 * `APPROVED_AT_PATTERN` acima): `"<version> — release_hash:<releaseHash> —
 * approved_at:<ISO-date>"`.
 */
export function buildApprovalChangelogEntry(version: string, date: Date, releaseHash: string): string {
    return `${version} — release_hash:${releaseHash} — approved_at:${date.toISOString()}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Requirement 6.3 / Property 12 — transição de versões: retirada da versão
// anterior sem remoção de histórico.
// ─────────────────────────────────────────────────────────────────────────────
// Convenção adotada para "mesma Instrument_Definition" (DECISÃO DOCUMENTADA):
//
// `InstrumentManifestSchema` (types.ts) não tem um campo explícito de
// "definition id" separado do `code`/`id` de versão — cada `InstrumentManifest`
// já é, em si, uma *versão*. Duas abordagens foram avaliadas para identificar
// "quais versões pertencem à mesma definição":
//
//   (a) Inferir pelo PREFIXO de `code` antes do sufixo de versão (ex.:
//       "copsoq_ii_v1" e "copsoq_ii_v2" pertenceriam à definição "copsoq_ii").
//   (b) Não inferir nada aqui: a função simplesmente opera sobre a lista de
//       versões que o CHAMADOR já sabe pertencer à mesma definição, recebida
//       como parâmetro, e usa apenas `newlyApprovedVersionId` para decidir
//       qual delas é a nova aprovada.
//
// Optamos por (b). Justificativa: (a) exigiria uma heurística de parsing de
// string (onde termina o "prefixo da definição" e começa o "sufixo de
// versão"? "copsoq_ii_v1" vs. "copsoq_ii_v1_pt_br" vs. "demo_percepcao_v1"
// não têm um separador consistente hoje no schema) — isso introduziria
// ambiguidade e um ponto de falha silenciosa (duas versões de definições
// DIFERENTES que compartilhem prefixo por coincidência seriam misturadas).
// A abordagem (b) é mais simples, mais correta dado o schema atual (que não
// tem esse conceito) e mais testável: quem já resolveu "quais versões
// pertencem a esta definição" (o Instrument_Registry, ou futuramente uma
// consulta ao espelho no banco via `instrument_definitions`/
// `instrument_versions`) simplesmente passa essa lista. Esta função não
// precisa saber COMO essa lista foi montada — apenas transiciona status
// dentro dela. Se um "definition id" explícito for adicionado ao schema no
// futuro, o CHAMADOR passa a filtrar por ele antes de invocar esta função,
// sem exigir nenhuma mudança de assinatura aqui.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Requirement 6.3 / Property 12: dada a lista completa de versões de uma
 * mesma Instrument_Definition (incluindo a versão sendo promovida) e o `id`
 * da versão recém-promovida a `"production_approved"`, retorna uma NOVA
 * lista (imutável — não muta nenhum objeto de `allVersions`) em que:
 *
 * - a versão cujo `id === newlyApprovedVersionId` permanece com
 *   `status: "production_approved"`;
 * - toda OUTRA versão cujo `status` atual seja `"production_approved"`
 *   passa a ter `status: "retired"`;
 * - todas as demais versões (que já não estavam `"production_approved"`)
 *   permanecem com seu `status` original, inalterado.
 *
 * Nenhuma versão é removida: o array retornado tem sempre o MESMO número de
 * elementos que `allVersions`, preservando o vínculo histórico com
 * respostas já coletadas sob versões anteriores (Requirement 6.3).
 *
 * Fail-closed: se `newlyApprovedVersionId` não corresponder a nenhum
 * elemento de `allVersions`, lança `GovernanceViolation` (code
 * `"version_not_found"`) em vez de retornar `allVersions` inalterado — uma
 * chamada com um id incorreto não deve silenciosamente deixar de promover
 * nenhuma versão.
 */
export function retirePreviousApprovedVersions(
    allVersions: InstrumentManifest[],
    newlyApprovedVersionId: string,
): InstrumentManifest[] {
    const newlyApprovedExists = allVersions.some((v) => v.id === newlyApprovedVersionId);
    if (!newlyApprovedExists) {
        throw new GovernanceViolation(
            `newlyApprovedVersionId "${newlyApprovedVersionId}" does not match any version in allVersions`,
            "version_not_found",
        );
    }

    return allVersions.map((version) => {
        if (version.id === newlyApprovedVersionId) {
            return { ...version, status: "production_approved" };
        }
        if (version.status === "production_approved") {
            return { ...version, status: "retired" };
        }
        return version;
    });
}

// ─────────────────────────────────────────────────────────────────────────────
// Task 4.5 — assertStatusTransitionAllowed: função de alto nível chamada
// antes de qualquer transição de status (design.md, seção "Components and
// Interfaces", item 1). Compõe as verificações já implementadas (tasks
// 1.1–4.3) de acordo com a transição solicitada.
// ─────────────────────────────────────────────────────────────────────────────
// PENDÊNCIA DOCUMENTADA (não implementada nesta task):
//
// As tasks 2.3 (verificação de texto de item vazio ou no padrão autogerado
// "{label}: {help}", Requirement 2.3) e 2.5 (`assertChangelogReferencesLicense`,
// Requirement 2.4) ainda não foram implementadas em `copsoqGovernance.ts` no
// momento em que esta função foi escrita — ver tasks.md, itens 2.3 e 2.5
// (marcados com status "in progress"/pendente, não "done"). Por isso, esta
// composição NÃO as invoca ainda, mesmo que a task 4.5 liste Requirements
// 2.3 e 2.4 em sua referência.
//
// Ponto de composição preparado para quando 2.3/2.5 existirem: dentro do
// branch `in_review → production_approved` abaixo, adicionar (sem alterar a
// assinatura pública desta função):
//
//   // Pendente de integração (task 2.3 — Requirement 2.3):
//   // for (const item of manifest.items) assertItemTextSufficient(manifest, item);
//   //
//   // Pendente de integração (task 2.5 — Requirement 2.4): esta função exige
//   // um segundo argumento `newEntry` (a nova entrada de changelog), que
//   // `assertStatusTransitionAllowed` não recebe hoje. Quando 2.5 estiver
//   // implementada, avaliar se a entrada de changelog da transição deve ser
//   // passada como parâmetro adicional desta função ou validada em outro
//   // ponto do fluxo de promoção (a decidir junto com quem implementar 2.5).
//   // assertChangelogReferencesLicense(manifest, newChangelogEntry);
//
// Nenhuma dessas duas chamadas foi adicionada como stub/no-op silencioso
// para não criar uma falsa impressão de cobertura — o comentário acima é a
// única marca de pendência, deliberadamente visível no código-fonte.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Requirement 1.1, 1.2, 1.4, 2.2, 3.1, 3.3, 3.4, 3.5 (ver nota de pendência
 * de Requirements 2.3/2.4 acima): função de alto nível chamada antes de
 * qualquer transição de status de um `InstrumentManifest`. Compõe as
 * verificações de governança já implementadas, de acordo com a transição
 * `from → to` solicitada, e propaga (sem capturar) qualquer
 * `GovernanceViolation` lançada pelas verificações compostas.
 *
 * Regras de composição por transição (ciclo de vida definido em
 * `types.ts`: `demo → draft → in_review → production_approved → retired`):
 *
 * - `from === to` (não-transição): permitido sem verificação (no-op).
 * - `"draft" → "in_review"`: exige `assertLicenseEvidence` e
 *   `assertLicenseIdentifierForReview` (Requirements 1.1, 1.2, 1.4).
 * - `"in_review" → "production_approved"`: exige `assertLicenseEvidence`,
 *   `assertNotDemoContent`, `assertApprovalsSufficient` e
 *   `assertApprovalsMatchCurrentHash` (Requirements 1.1, 1.2, 2.2, 3.1, 3.3,
 *   3.4, 3.5).
 * - Qualquer outra transição não listada explicitamente acima (ex.:
 *   `"production_approved" → "retired"`, ou qualquer combinação não
 *   coberta pelos Requirements 1–3, que só especificam regras de governança
 *   científica para as duas transições acima): DECISÃO CONSCIENTE,
 *   documentada aqui — tratada como permitida sem verificação adicional de
 *   governança científica. O design.md e o requirements.md não definem
 *   regras de governança científica para essas transições (Requirement 6.3
 *   trata a retirada de versões anteriores na promoção de uma nova versão,
 *   não a transição em si de `production_approved → retired`, e é
 *   implementada por uma função de transição de versões separada — task
 *   7.3 —, não por este módulo). Esta função, portanto, não lança por
 *   padrão para transições não cobertas; isso NÃO é uma omissão acidental.
 */
export async function assertStatusTransitionAllowed(
    manifest: InstrumentManifest,
    from: InstrumentStatus,
    to: InstrumentStatus,
): Promise<void> {
    if (from === to) return;

    if (from === "draft" && to === "in_review") {
        assertLicenseEvidence(manifest);
        assertLicenseIdentifierForReview(manifest);
        return;
    }

    if (from === "in_review" && to === "production_approved") {
        assertLicenseEvidence(manifest);
        assertNotDemoContent(manifest);
        assertApprovalsSufficient(manifest);
        await assertApprovalsMatchCurrentHash(manifest);
        return;
    }

    // Transição não coberta pelos Requirements 1–3 (ver decisão documentada
    // acima) — permitida sem verificação adicional de governança científica.
}
