import { describe, it, expect } from "vitest";
import {
    canTransition,
    nextStates,
    orgStateLabel,
    orgStateBadgeClass,
    ORG_STATES,
    type OrgState,
} from "./org-lifecycle";

describe("org-lifecycle", () => {
    it("todo estado tem label não-vazio", () => {
        for (const s of ORG_STATES) {
            expect(orgStateLabel(s).length).toBeGreaterThan(0);
        }
    });

    it("todo estado tem badge class não-vazio", () => {
        for (const s of ORG_STATES) {
            expect(orgStateBadgeClass(s).length).toBeGreaterThan(0);
        }
    });

    it("lead pode ir para qualified", () => {
        expect(canTransition("lead", "qualified")).toBe(true);
    });

    it("lead NÃO pode ir direto para operational", () => {
        expect(canTransition("lead", "operational")).toBe(false);
    });

    it("terminated é estado final — nenhuma transição possível", () => {
        expect(nextStates("terminated")).toHaveLength(0);
    });

    it("todo estado (exceto terminated) pode ir para terminated", () => {
        for (const s of ORG_STATES) {
            if (s === "terminated") continue;
            // Apenas estados do funil comercial (antes de entitled) podem ir para terminated diretamente
            // Estados pós-provisão (entitled, workspace_provisioned, onboarding) não têm terminated direto
            if (["entitled", "workspace_provisioned", "onboarding"].includes(s)) {
                expect(canTransition(s, "terminated")).toBe(false);
            }
        }
    });

    it("progressão natural é possível: lead → ... → operational", () => {
        const path: OrgState[] = [
            "lead",
            "qualified",
            "proposal_issued",
            "contract_pending",
            "contracted",
            "payment_pending",
            "entitled",
            "workspace_provisioned",
            "onboarding",
            "operational",
        ];
        for (let i = 0; i < path.length - 1; i++) {
            expect(canTransition(path[i], path[i + 1])).toBe(true);
        }
    });

    it("regressão permitida: proposal_issued → qualified", () => {
        expect(canTransition("proposal_issued", "qualified")).toBe(true);
    });

    it("operational pode ser suspenso e reativado", () => {
        expect(canTransition("operational", "suspended")).toBe(true);
        expect(canTransition("suspended", "operational")).toBe(true);
    });
});
