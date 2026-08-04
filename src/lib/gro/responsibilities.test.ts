import { describe, it, expect } from "vitest";
import {
    isReadinessComplete,
    REQUIRED_ROLES,
    GRO_ROLE_META,
    type GROResponsibility,
} from "./responsibilities";

describe("GRO responsibilities", () => {
    it("todos os papéis têm label e descrição", () => {
        for (const [, meta] of Object.entries(GRO_ROLE_META)) {
            expect(meta.label.length).toBeGreaterThan(0);
            expect(meta.description.length).toBeGreaterThan(0);
        }
    });

    it("roles obrigatórias incluem sponsor, gro_owner, sst, dpo", () => {
        expect(REQUIRED_ROLES).toContain("sponsor");
        expect(REQUIRED_ROLES).toContain("gro_owner");
        expect(REQUIRED_ROLES).toContain("sst");
        expect(REQUIRED_ROLES).toContain("dpo");
    });

    it("readiness incompleto quando lista vazia", () => {
        const { complete, missing } = isReadinessComplete([]);
        expect(complete).toBe(false);
        expect(missing).toEqual(REQUIRED_ROLES);
    });

    it("readiness incompleto quando falta uma obrigatória", () => {
        const partial: GROResponsibility[] = REQUIRED_ROLES.filter((r) => r !== "dpo").map(
            (role) => ({ role, personName: "Pessoa Teste" }),
        );
        const { complete, missing } = isReadinessComplete(partial);
        expect(complete).toBe(false);
        expect(missing).toContain("dpo");
    });

    it("readiness completo quando todas as obrigatórias têm nome", () => {
        const full: GROResponsibility[] = REQUIRED_ROLES.map((role) => ({
            role,
            personName: "Pessoa Teste",
        }));
        const { complete, missing } = isReadinessComplete(full);
        expect(complete).toBe(true);
        expect(missing).toHaveLength(0);
    });

    it("nome em branco não conta como confirmado", () => {
        const withBlank: GROResponsibility[] = REQUIRED_ROLES.map((role) => ({
            role,
            personName: role === "sponsor" ? "  " : "Pessoa Teste",
        }));
        const { complete, missing } = isReadinessComplete(withBlank);
        expect(complete).toBe(false);
        expect(missing).toContain("sponsor");
    });
});
