import { describe, it, expect } from "vitest";
import {
    assertApprovalsMatchCurrentHash,
    assertApprovalsSufficient,
    assertLicenseEvidence,
    assertLicenseIdentifierForReview,
    assertNotDemoContent,
    assertStatusTransitionAllowed,
    buildApprovalChangelogEntry,
    retirePreviousApprovedVersions,
    GovernanceViolation,
    DEMO_LICENSE_PLACEHOLDERS,
    isCopsoqIIManifest,
} from "./copsoqGovernance";
import { DEMO_INSTRUMENT } from "./demo-instrument";
import { computeReleaseHash } from "./releaseHash";
import type { Approval, InstrumentManifest } from "./types";

/**
 * Manifesto sintético mínimo com `code` no padrão "copsoq_ii_*", usado
 * apenas para exercitar a governança estrutural. Nenhum conteúdo científico
 * real do COPSOQ II é usado aqui — dimensões, itens e escalas são
 * genéricos/sintéticos.
 */
function buildCopsoqIIManifest(overrides: Partial<InstrumentManifest> = {}): InstrumentManifest {
    return {
        ...DEMO_INSTRUMENT,
        id: "copsoq_ii_test",
        code: "copsoq_ii_v1",
        status: "draft",
        license: {
            name: "Licença de teste",
            holder: "Detentor de teste",
            source: "Documento de teste",
            adaptationNotes: "",
        },
        ...overrides,
    };
}

describe("isCopsoqIIManifest", () => {
    it("identifica manifestos com prefixo copsoq_ii_", () => {
        expect(isCopsoqIIManifest(buildCopsoqIIManifest())).toBe(true);
    });

    it("não identifica o DEMO_INSTRUMENT como COPSOQ II", () => {
        expect(isCopsoqIIManifest(DEMO_INSTRUMENT)).toBe(false);
    });
});

describe("assertLicenseEvidence", () => {
    it("não lança para manifestos que não são COPSOQ II (ex.: DEMO_INSTRUMENT)", () => {
        expect(() => assertLicenseEvidence(DEMO_INSTRUMENT)).not.toThrow();
    });

    it("não lança para um manifesto COPSOQ II com licença completa e não-placeholder", () => {
        const manifest = buildCopsoqIIManifest({ status: "in_review" });
        expect(() => assertLicenseEvidence(manifest)).not.toThrow();
    });

    it.each(["name", "holder", "source"] as const)(
        "rejeita quando license.%s está vazio",
        (field) => {
            const manifest = buildCopsoqIIManifest({
                license: {
                    name: "Licença de teste",
                    holder: "Detentor de teste",
                    source: "Documento de teste",
                    adaptationNotes: "",
                    [field]: "",
                },
            });
            expect(() => assertLicenseEvidence(manifest)).toThrow(GovernanceViolation);
            try {
                assertLicenseEvidence(manifest);
            } catch (err) {
                expect((err as GovernanceViolation).code).toBe("license_missing");
            }
        },
    );

    it("rejeita quando license.name é apenas espaços em branco", () => {
        const manifest = buildCopsoqIIManifest({
            license: {
                name: "   ",
                holder: "Detentor de teste",
                source: "Documento de teste",
                adaptationNotes: "",
            },
        });
        expect(() => assertLicenseEvidence(manifest)).toThrow(GovernanceViolation);
    });

    it("permite license.holder/source iguais ao placeholder de demo quando status é draft", () => {
        const manifest = buildCopsoqIIManifest({
            status: "draft",
            license: {
                name: "Licença de teste",
                holder: DEMO_LICENSE_PLACEHOLDERS.holder,
                source: DEMO_LICENSE_PLACEHOLDERS.source,
                adaptationNotes: "",
            },
        });
        expect(() => assertLicenseEvidence(manifest)).not.toThrow();
    });

    it("rejeita license.holder igual ao placeholder de demo quando status != draft", () => {
        const manifest = buildCopsoqIIManifest({
            status: "in_review",
            license: {
                name: "Licença de teste",
                holder: DEMO_LICENSE_PLACEHOLDERS.holder,
                source: "Documento de teste",
                adaptationNotes: "",
            },
        });
        expect(() => assertLicenseEvidence(manifest)).toThrow(GovernanceViolation);
        try {
            assertLicenseEvidence(manifest);
        } catch (err) {
            expect((err as GovernanceViolation).code).toBe("license_placeholder_reused");
        }
    });

    it("rejeita license.source igual ao placeholder de demo quando status != draft", () => {
        const manifest = buildCopsoqIIManifest({
            status: "production_approved",
            license: {
                name: "Licença de teste",
                holder: "Detentor de teste",
                source: DEMO_LICENSE_PLACEHOLDERS.source,
                adaptationNotes: "",
            },
        });
        expect(() => assertLicenseEvidence(manifest)).toThrow(GovernanceViolation);
    });
});

describe("assertLicenseIdentifierForReview", () => {
    it("não lança para manifestos que não são COPSOQ II, independentemente do conteúdo de license", () => {
        expect(() => assertLicenseIdentifierForReview(DEMO_INSTRUMENT)).not.toThrow();
    });

    it("aceita quando license.url é uma URL válida", () => {
        const manifest = buildCopsoqIIManifest({
            license: {
                name: "Licença de teste",
                holder: "Detentor de teste",
                source: "Documento de teste",
                url: "https://example.org/termo-de-uso",
                adaptationNotes: "",
            },
        });
        expect(() => assertLicenseIdentifierForReview(manifest)).not.toThrow();
    });

    it("rejeita texto puramente descritivo genérico sem identificador", () => {
        const manifest = buildCopsoqIIManifest({
            license: {
                name: "Licença de teste",
                holder: "Detentor de teste",
                source: "Uso autorizado verbalmente pelo autor original",
                adaptationNotes: "",
            },
        });
        expect(() => assertLicenseIdentifierForReview(manifest)).toThrow(GovernanceViolation);
        try {
            assertLicenseIdentifierForReview(manifest);
        } catch (err) {
            expect((err as GovernanceViolation).code).toBe("license_identifier_missing");
        }
    });

    it("aceita identificador via padrão 'licença/acordo/nº'", () => {
        const manifest = buildCopsoqIIManifest({
            license: {
                name: "Licença de teste",
                holder: "Detentor de teste",
                source: "Acordo de licença nº 2024-01 firmado com o consórcio COPSOQ",
                adaptationNotes: "",
            },
        });
        expect(() => assertLicenseIdentifierForReview(manifest)).not.toThrow();
    });

    it("rejeita quando license.url e license.source estão ausentes", () => {
        const manifest = buildCopsoqIIManifest({
            license: {
                name: "Licença de teste",
                holder: "Detentor de teste",
                source: "",
                adaptationNotes: "",
            },
        });
        expect(() => assertLicenseIdentifierForReview(manifest)).toThrow(GovernanceViolation);
    });
});

describe("assertNotDemoContent", () => {
    /**
     * Manifesto COPSOQ II sintético cujos ids de item, chaves de dimensão e
     * textos de item são totalmente disjuntos dos do `DEMO_INSTRUMENT`.
     * Nenhum conteúdo científico real do COPSOQ II é usado — apenas
     * identificadores/textos genéricos sintéticos.
     */
    function buildDisjointManifest(overrides: Partial<InstrumentManifest> = {}): InstrumentManifest {
        return buildCopsoqIIManifest({
            dimensions: [
                { key: "dimensao_sintetica_x", label: "Dimensão sintética X", help: "", polarity: "positive" },
            ],
            items: [
                {
                    id: "item_sintetico_x1",
                    dimensionKey: "dimensao_sintetica_x",
                    text: "Enunciado sintético totalmente distinto do demo.",
                    scaleId: DEMO_INSTRUMENT.scales[0].id,
                    reverseScored: false,
                },
            ],
            ...overrides,
        });
    }

    it("não lança para manifestos que não são COPSOQ II, mesmo reusando conteúdo do DEMO_INSTRUMENT", () => {
        expect(() => assertNotDemoContent(DEMO_INSTRUMENT)).not.toThrow();
    });

    it("não lança quando ids de item, chaves de dimensão e textos são completamente disjuntos", () => {
        const manifest = buildDisjointManifest();
        expect(() => assertNotDemoContent(manifest)).not.toThrow();
    });

    it("rejeita quando um id de item colide com um id do DEMO_INSTRUMENT", () => {
        const demoItem = DEMO_INSTRUMENT.items[0];
        const manifest = buildDisjointManifest({
            items: [
                {
                    id: demoItem.id,
                    dimensionKey: "dimensao_sintetica_x",
                    text: "Enunciado sintético totalmente distinto do demo.",
                    scaleId: DEMO_INSTRUMENT.scales[0].id,
                    reverseScored: false,
                },
            ],
        });
        expect(() => assertNotDemoContent(manifest)).toThrow(GovernanceViolation);
        try {
            assertNotDemoContent(manifest);
        } catch (err) {
            expect((err as GovernanceViolation).code).toBe("demo_content_reused");
        }
    });

    it("rejeita quando uma chave de dimensão colide com uma chave do DEMO_INSTRUMENT", () => {
        const demoDimension = DEMO_INSTRUMENT.dimensions[0];
        const manifest = buildDisjointManifest({
            dimensions: [
                { key: demoDimension.key, label: "Dimensão sintética X", help: "", polarity: "positive" },
            ],
            items: [
                {
                    id: "item_sintetico_x1",
                    dimensionKey: demoDimension.key,
                    text: "Enunciado sintético totalmente distinto do demo.",
                    scaleId: DEMO_INSTRUMENT.scales[0].id,
                    reverseScored: false,
                },
            ],
        });
        expect(() => assertNotDemoContent(manifest)).toThrow(GovernanceViolation);
        try {
            assertNotDemoContent(manifest);
        } catch (err) {
            expect((err as GovernanceViolation).code).toBe("demo_content_reused");
        }
    });

    it("rejeita quando um texto de item colide com um texto do DEMO_INSTRUMENT", () => {
        const demoItem = DEMO_INSTRUMENT.items[0];
        const manifest = buildDisjointManifest({
            items: [
                {
                    id: "item_sintetico_x1",
                    dimensionKey: "dimensao_sintetica_x",
                    text: demoItem.text,
                    scaleId: DEMO_INSTRUMENT.scales[0].id,
                    reverseScored: false,
                },
            ],
        });
        expect(() => assertNotDemoContent(manifest)).toThrow(GovernanceViolation);
        try {
            assertNotDemoContent(manifest);
        } catch (err) {
            expect((err as GovernanceViolation).code).toBe("demo_content_reused");
        }
    });

    it("não lança para um manifesto não-COPSOQ II mesmo reusando ids/textos colidentes", () => {
        const manifest: InstrumentManifest = {
            ...buildDisjointManifest(),
            code: "outro_instrumento_v1",
            items: DEMO_INSTRUMENT.items,
            dimensions: DEMO_INSTRUMENT.dimensions,
        };
        expect(() => assertNotDemoContent(manifest)).not.toThrow();
    });
});

describe("assertApprovalsSufficient", () => {
    /**
     * Manifesto sintético com um conjunto arbitrário de `approvals`, usado
     * apenas para exercitar a governança de suficiência de revisão
     * científica. Nenhum conteúdo científico real do COPSOQ II é usado.
     */
    function buildManifestWithApprovals(approvals: Approval[]): InstrumentManifest {
        return buildCopsoqIIManifest({ approvals });
    }

    function approval(reviewer: string, role: string): Approval {
        return { reviewer, role, date: "2024-01-01", notes: "" };
    }

    it("rejeita quando não há nenhum approval", () => {
        const manifest = buildManifestWithApprovals([]);
        expect(() => assertApprovalsSufficient(manifest)).toThrow(GovernanceViolation);
        try {
            assertApprovalsSufficient(manifest);
        } catch (err) {
            expect((err as GovernanceViolation).code).toBe("insufficient_approvals");
        }
    });

    it("rejeita quando há apenas 1 approval com role científico", () => {
        const manifest = buildManifestWithApprovals([approval("Dra. Ana Silva", "researcher")]);
        expect(() => assertApprovalsSufficient(manifest)).toThrow(GovernanceViolation);
    });

    it("rejeita quando os 2 approvals são do mesmo reviewer, mesmo com role científico", () => {
        const manifest = buildManifestWithApprovals([
            approval("Dra. Ana Silva", "researcher"),
            approval("Dra. Ana Silva", "psychologist"),
        ]);
        expect(() => assertApprovalsSufficient(manifest)).toThrow(GovernanceViolation);
        try {
            assertApprovalsSufficient(manifest);
        } catch (err) {
            expect((err as GovernanceViolation).code).toBe("insufficient_approvals");
        }
    });

    it("rejeita quando os 2 approvals têm reviewers distintos mas role operacional em ambos", () => {
        const manifest = buildManifestWithApprovals([
            approval("Dra. Ana Silva", "admin"),
            approval("Dr. Bruno Costa", "manager"),
        ]);
        expect(() => assertApprovalsSufficient(manifest)).toThrow(GovernanceViolation);
    });

    it("rejeita quando role operacional está em caixa distinta (comparação case-insensitive)", () => {
        const manifest = buildManifestWithApprovals([
            approval("Dra. Ana Silva", "Admin"),
            approval("Dr. Bruno Costa", "MANAGER"),
        ]);
        expect(() => assertApprovalsSufficient(manifest)).toThrow(GovernanceViolation);
    });

    it("rejeita quando 3 approvals existem mas só 1 é científico com reviewer distinto dos demais", () => {
        const manifest = buildManifestWithApprovals([
            approval("Dr. Bruno Costa", "admin"),
            approval("Dr. Bruno Costa", "manager"),
            approval("Dra. Ana Silva", "researcher"),
        ]);
        expect(() => assertApprovalsSufficient(manifest)).toThrow(GovernanceViolation);
    });

    it("aceita quando há exatamente 2 approvals qualificados (reviewers distintos, roles científicos)", () => {
        const manifest = buildManifestWithApprovals([
            approval("Dra. Ana Silva", "researcher"),
            approval("Dr. Bruno Costa", "psychologist"),
        ]);
        expect(() => assertApprovalsSufficient(manifest)).not.toThrow();
    });

    it("aceita quando há mais de 2 approvals qualificados distintos", () => {
        const manifest = buildManifestWithApprovals([
            approval("Dra. Ana Silva", "researcher"),
            approval("Dr. Bruno Costa", "psychologist"),
            approval("Dr. Carlos Mendes", "epidemiologist"),
        ]);
        expect(() => assertApprovalsSufficient(manifest)).not.toThrow();
    });

    it("não é restrita a manifestos COPSOQ II — aplica-se a qualquer InstrumentManifest (Requirement 3 não usa cláusula WHERE)", () => {
        const manifest: InstrumentManifest = {
            ...DEMO_INSTRUMENT,
            approvals: [approval("Dra. Ana Silva", "researcher")],
        };
        expect(() => assertApprovalsSufficient(manifest)).toThrow(GovernanceViolation);
    });
});

describe("assertApprovalsMatchCurrentHash", () => {
    /**
     * Constrói uma entrada de changelog seguindo o formato assumido por
     * `assertApprovalsMatchCurrentHash`:
     * "<version> — release_hash:<hash> — approved_at:<ISO-date>".
     * Este é o mesmo formato que a futura `buildApprovalChangelogEntry`
     * (task 7.1) deverá produzir.
     */
    function buildChangelogEntry(version: string, hash: string, approvedAtIso: string): string {
        return `${version} — release_hash:${hash} — approved_at:${approvedAtIso}`;
    }

    function approval(reviewer: string, role: string, date: string): Approval {
        return { reviewer, role, date, notes: "" };
    }

    it("rejeita (fail-closed) quando não há nenhuma entrada de changelog com o hash atual, mesmo havendo approvals qualificados", async () => {
        const manifest = buildCopsoqIIManifest({
            changelog: [],
            approvals: [
                approval("Dra. Ana Silva", "researcher", "2024-01-01"),
                approval("Dr. Bruno Costa", "psychologist", "2024-01-02"),
            ],
        });

        await expect(assertApprovalsMatchCurrentHash(manifest)).rejects.toThrow(GovernanceViolation);
        try {
            await assertApprovalsMatchCurrentHash(manifest);
        } catch (err) {
            expect((err as GovernanceViolation).code).toBe("approvals_stale_release_hash");
        }
    });

    it("não lança quando a entrada de changelog do hash atual existe e há approvals qualificados com data posterior", async () => {
        const base = buildCopsoqIIManifest({ approvals: [] });
        const currentHash = await computeReleaseHash(base);

        const manifest: InstrumentManifest = {
            ...base,
            changelog: [buildChangelogEntry("1.0.0", currentHash, "2024-01-01T00:00:00.000Z")],
            approvals: [
                approval("Dra. Ana Silva", "researcher", "2024-02-01"),
                approval("Dr. Bruno Costa", "psychologist", "2024-02-02"),
            ],
        };

        await expect(assertApprovalsMatchCurrentHash(manifest)).resolves.toBeUndefined();
    });

    it("trata como stale approvals com data anterior à entrada do hash atual (versão científica anterior)", async () => {
        const base = buildCopsoqIIManifest({ approvals: [] });
        const currentHash = await computeReleaseHash(base);

        const manifest: InstrumentManifest = {
            ...base,
            changelog: [buildChangelogEntry("2.0.0", currentHash, "2024-06-01T00:00:00.000Z")],
            approvals: [
                // Approvals anteriores ao corte do hash atual — stale.
                approval("Dra. Ana Silva", "researcher", "2024-01-01"),
                approval("Dr. Bruno Costa", "psychologist", "2024-01-02"),
            ],
        };

        await expect(assertApprovalsMatchCurrentHash(manifest)).rejects.toThrow(GovernanceViolation);
        try {
            await assertApprovalsMatchCurrentHash(manifest);
        } catch (err) {
            expect((err as GovernanceViolation).code).toBe("approvals_stale_release_hash");
        }
    });

    it("aceita quando approvals anteriores ao corte existem mas também há approvals suficientes posteriores ao corte", async () => {
        const base = buildCopsoqIIManifest({ approvals: [] });
        const currentHash = await computeReleaseHash(base);

        const manifest: InstrumentManifest = {
            ...base,
            changelog: [buildChangelogEntry("2.0.0", currentHash, "2024-06-01T00:00:00.000Z")],
            approvals: [
                // Stale — anterior ao corte.
                approval("Dra. Ana Silva", "researcher", "2024-01-01"),
                // Válidos — posteriores ao corte, reviewers distintos, roles científicos.
                approval("Dr. Bruno Costa", "psychologist", "2024-07-01"),
                approval("Dr. Carlos Mendes", "epidemiologist", "2024-07-02"),
            ],
        };

        await expect(assertApprovalsMatchCurrentHash(manifest)).resolves.toBeUndefined();
    });

    it("rejeita quando a entrada do hash atual existe mas não há approvals suficientes após o corte", async () => {
        const base = buildCopsoqIIManifest({ approvals: [] });
        const currentHash = await computeReleaseHash(base);

        const manifest: InstrumentManifest = {
            ...base,
            changelog: [buildChangelogEntry("2.0.0", currentHash, "2024-06-01T00:00:00.000Z")],
            approvals: [
                // Apenas 1 approval qualificado após o corte — insuficiente.
                approval("Dr. Bruno Costa", "psychologist", "2024-07-01"),
            ],
        };

        await expect(assertApprovalsMatchCurrentHash(manifest)).rejects.toThrow(GovernanceViolation);
    });
});

describe("assertStatusTransitionAllowed", () => {
    function buildChangelogEntry(version: string, hash: string, approvedAtIso: string): string {
        return `${version} — release_hash:${hash} — approved_at:${approvedAtIso}`;
    }

    function approval(reviewer: string, role: string, date: string): Approval {
        return { reviewer, role, date, notes: "" };
    }

    it("não lança para from === to (não-transição), independentemente do conteúdo do manifesto", async () => {
        const manifest = buildCopsoqIIManifest({
            status: "draft",
            license: { name: "", holder: "", source: "", adaptationNotes: "" },
        });
        await expect(assertStatusTransitionAllowed(manifest, "draft", "draft")).resolves.toBeUndefined();
    });

    describe("draft → in_review", () => {
        it("não lança quando a licença está completa e há identificador de licença válido", async () => {
            const manifest = buildCopsoqIIManifest({
                status: "draft",
                license: {
                    name: "Licença de teste",
                    holder: "Detentor de teste",
                    source: "Acordo de licença nº 2024-01 firmado com o consórcio COPSOQ",
                    adaptationNotes: "",
                },
            });
            await expect(assertStatusTransitionAllowed(manifest, "draft", "in_review")).resolves.toBeUndefined();
        });

        it("lança (erro de assertLicenseIdentifierForReview) quando não há identificador de licença", async () => {
            const manifest = buildCopsoqIIManifest({
                status: "draft",
                license: {
                    name: "Licença de teste",
                    holder: "Detentor de teste",
                    source: "Uso autorizado verbalmente pelo autor original",
                    adaptationNotes: "",
                },
            });

            await expect(assertStatusTransitionAllowed(manifest, "draft", "in_review")).rejects.toThrow(
                GovernanceViolation,
            );
            try {
                await assertStatusTransitionAllowed(manifest, "draft", "in_review");
            } catch (err) {
                expect((err as GovernanceViolation).code).toBe("license_identifier_missing");
            }
        });
    });

    describe("in_review → production_approved", () => {
        it("não lança com approvals suficientes e válidos para o hash atual, licença completa e conteúdo não-demo", async () => {
            const base = buildCopsoqIIManifest({
                status: "in_review",
                license: {
                    name: "Licença de teste",
                    holder: "Detentor de teste",
                    source: "Acordo de licença nº 2024-01 firmado com o consórcio COPSOQ",
                    adaptationNotes: "",
                },
                dimensions: [
                    { key: "dimensao_sintetica_x", label: "Dimensão sintética X", help: "", polarity: "positive" },
                ],
                items: [
                    {
                        id: "item_sintetico_x1",
                        dimensionKey: "dimensao_sintetica_x",
                        text: "Enunciado sintético totalmente distinto do demo.",
                        scaleId: DEMO_INSTRUMENT.scales[0].id,
                        reverseScored: false,
                    },
                ],
                approvals: [],
            });
            const currentHash = await computeReleaseHash(base);

            const manifest: InstrumentManifest = {
                ...base,
                changelog: [buildChangelogEntry("1.0.0", currentHash, "2024-01-01T00:00:00.000Z")],
                approvals: [
                    approval("Dra. Ana Silva", "researcher", "2024-02-01"),
                    approval("Dr. Bruno Costa", "psychologist", "2024-02-02"),
                ],
            };

            await expect(
                assertStatusTransitionAllowed(manifest, "in_review", "production_approved"),
            ).resolves.toBeUndefined();
        });

        it("lança quando os approvals são insuficientes", async () => {
            const base = buildCopsoqIIManifest({
                status: "in_review",
                license: {
                    name: "Licença de teste",
                    holder: "Detentor de teste",
                    source: "Acordo de licença nº 2024-01 firmado com o consórcio COPSOQ",
                    adaptationNotes: "",
                },
                dimensions: [
                    { key: "dimensao_sintetica_x", label: "Dimensão sintética X", help: "", polarity: "positive" },
                ],
                items: [
                    {
                        id: "item_sintetico_x1",
                        dimensionKey: "dimensao_sintetica_x",
                        text: "Enunciado sintético totalmente distinto do demo.",
                        scaleId: DEMO_INSTRUMENT.scales[0].id,
                        reverseScored: false,
                    },
                ],
                approvals: [],
            });
            const currentHash = await computeReleaseHash(base);

            const manifest: InstrumentManifest = {
                ...base,
                changelog: [buildChangelogEntry("1.0.0", currentHash, "2024-01-01T00:00:00.000Z")],
                approvals: [approval("Dra. Ana Silva", "researcher", "2024-02-01")],
            };

            await expect(
                assertStatusTransitionAllowed(manifest, "in_review", "production_approved"),
            ).rejects.toThrow(GovernanceViolation);
            try {
                await assertStatusTransitionAllowed(manifest, "in_review", "production_approved");
            } catch (err) {
                expect((err as GovernanceViolation).code).toBe("insufficient_approvals");
            }
        });
    });

    describe("transições não cobertas", () => {
        it("não lança por padrão para production_approved → retired (decisão documentada)", async () => {
            const manifest = buildCopsoqIIManifest({
                status: "production_approved",
                license: { name: "", holder: "", source: "", adaptationNotes: "" },
                approvals: [],
            });

            await expect(
                assertStatusTransitionAllowed(manifest, "production_approved", "retired"),
            ).resolves.toBeUndefined();
        });
    });
});

describe("buildApprovalChangelogEntry", () => {
    it("produz uma string contendo a versão, o release_hash e o approved_at ISO", () => {
        const date = new Date("2024-03-15T10:30:00.000Z");
        const entry = buildApprovalChangelogEntry("1.2.0", date, "abc123hash");

        expect(entry).toContain("1.2.0");
        expect(entry).toContain("release_hash:abc123hash");
        expect(entry).toContain(`approved_at:${date.toISOString()}`);
    });

    it("produz exatamente o formato '<version> — release_hash:<hash> — approved_at:<ISO-date>'", () => {
        const date = new Date("2024-06-01T00:00:00.000Z");
        const entry = buildApprovalChangelogEntry("2.0.0", date, "deadbeef");

        expect(entry).toBe("2.0.0 — release_hash:deadbeef — approved_at:2024-06-01T00:00:00.000Z");
    });

    it("round-trip: assertApprovalsMatchCurrentHash consegue extrair corretamente a entrada produzida por buildApprovalChangelogEntry", async () => {
        function approval(reviewer: string, role: string, date: string): Approval {
            return { reviewer, role, date, notes: "" };
        }

        const base = buildCopsoqIIManifest({ status: "in_review", approvals: [] });
        const currentHash = await computeReleaseHash(base);
        const approvedAt = new Date("2024-05-01T00:00:00.000Z");

        const manifest: InstrumentManifest = {
            ...base,
            changelog: [buildApprovalChangelogEntry(base.version, approvedAt, currentHash)],
            approvals: [
                approval("Dra. Ana Silva", "researcher", "2024-05-02"),
                approval("Dr. Bruno Costa", "psychologist", "2024-05-03"),
            ],
        };

        await expect(assertApprovalsMatchCurrentHash(manifest)).resolves.toBeUndefined();
    });

    it("round-trip: approvals com data anterior à entrada gerada por buildApprovalChangelogEntry são tratados como stale", async () => {
        function approval(reviewer: string, role: string, date: string): Approval {
            return { reviewer, role, date, notes: "" };
        }

        const base = buildCopsoqIIManifest({ status: "in_review", approvals: [] });
        const currentHash = await computeReleaseHash(base);
        const approvedAt = new Date("2024-05-01T00:00:00.000Z");

        const manifest: InstrumentManifest = {
            ...base,
            changelog: [buildApprovalChangelogEntry(base.version, approvedAt, currentHash)],
            approvals: [
                approval("Dra. Ana Silva", "researcher", "2024-01-01"),
                approval("Dr. Bruno Costa", "psychologist", "2024-01-02"),
            ],
        };

        await expect(assertApprovalsMatchCurrentHash(manifest)).rejects.toThrow(GovernanceViolation);
    });
});

describe("retirePreviousApprovedVersions", () => {
    /**
     * Versão sintética mínima da "mesma definição", variando apenas `id` e
     * `status`. Nenhum conteúdo científico real do COPSOQ II é usado.
     */
    function buildVersion(id: string, status: InstrumentManifest["status"]): InstrumentManifest {
        return buildCopsoqIIManifest({ id, status });
    }

    it("marca a versão antiga production_approved como retired, promove a nova, e preserva as demais inalteradas", () => {
        const oldApproved = buildVersion("copsoq_ii_v1", "production_approved");
        const draft = buildVersion("copsoq_ii_v2_draft", "draft");
        const newVersion = buildVersion("copsoq_ii_v3", "in_review");

        const allVersions = [oldApproved, draft, newVersion];
        const result = retirePreviousApprovedVersions(allVersions, "copsoq_ii_v3");

        expect(result).toHaveLength(3);

        const resultOld = result.find((v) => v.id === "copsoq_ii_v1");
        const resultDraft = result.find((v) => v.id === "copsoq_ii_v2_draft");
        const resultNew = result.find((v) => v.id === "copsoq_ii_v3");

        expect(resultOld?.status).toBe("retired");
        expect(resultDraft?.status).toBe("draft");
        expect(resultNew?.status).toBe("production_approved");
    });

    it("não altera nenhuma outra versão quando nenhuma delas estava production_approved", () => {
        const draft = buildVersion("copsoq_ii_v1_draft", "draft");
        const inReview = buildVersion("copsoq_ii_v2_review", "in_review");
        const newVersion = buildVersion("copsoq_ii_v3", "in_review");

        const allVersions = [draft, inReview, newVersion];
        const result = retirePreviousApprovedVersions(allVersions, "copsoq_ii_v3");

        expect(result).toHaveLength(3);
        expect(result.find((v) => v.id === "copsoq_ii_v1_draft")?.status).toBe("draft");
        expect(result.find((v) => v.id === "copsoq_ii_v2_review")?.status).toBe("in_review");
        expect(result.find((v) => v.id === "copsoq_ii_v3")?.status).toBe("production_approved");
    });

    it("lança GovernanceViolation quando newlyApprovedVersionId não corresponde a nenhuma versão", () => {
        const draft = buildVersion("copsoq_ii_v1_draft", "draft");
        const allVersions = [draft];

        expect(() => retirePreviousApprovedVersions(allVersions, "id_inexistente")).toThrow(
            GovernanceViolation,
        );
        try {
            retirePreviousApprovedVersions(allVersions, "id_inexistente");
        } catch (err) {
            expect((err as GovernanceViolation).code).toBe("version_not_found");
        }
    });

    it("não muta os objetos originais passados em allVersions (imutabilidade)", () => {
        const oldApproved = buildVersion("copsoq_ii_v1", "production_approved");
        const draft = buildVersion("copsoq_ii_v2_draft", "draft");
        const newVersion = buildVersion("copsoq_ii_v3", "in_review");

        const allVersions = [oldApproved, draft, newVersion];
        const snapshotStatuses = allVersions.map((v) => v.status);

        const result = retirePreviousApprovedVersions(allVersions, "copsoq_ii_v3");

        // Os objetos originais não devem ter mudado de status.
        expect(allVersions.map((v) => v.status)).toEqual(snapshotStatuses);
        expect(oldApproved.status).toBe("production_approved");
        expect(draft.status).toBe("draft");
        expect(newVersion.status).toBe("in_review");

        // O array retornado é uma nova referência de array, distinta da original.
        expect(result).not.toBe(allVersions);
        // Os elementos alterados também são novas referências de objeto.
        const resultOld = result.find((v) => v.id === "copsoq_ii_v1");
        expect(resultOld).not.toBe(oldApproved);
    });
});
