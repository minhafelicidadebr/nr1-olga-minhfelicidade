import { describe, it, expect } from "vitest";
import { PRIVACY_CONTROLS, privacyVaultScore, pendingPrivacyControls } from "./privacy-vault";

describe("privacy-vault", () => {
    it("tem 14 controles de privacidade", () => {
        expect(PRIVACY_CONTROLS).toHaveLength(14);
    });

    it("cada controle tem id único", () => {
        const ids = PRIVACY_CONTROLS.map((c) => c.id);
        expect(new Set(ids).size).toBe(14);
    });

    it("score reflete implementados vs total", () => {
        const score = privacyVaultScore();
        expect(score.total).toBe(14);
        expect(score.implemented + score.pending).toBe(14);
        expect(score.percent).toBe(Math.round((score.implemented / 14) * 100));
    });

    it("controles pendentes são os manuais não implementados", () => {
        const pending = pendingPrivacyControls();
        for (const c of pending) {
            expect(c.implemented).toBe(false);
        }
        expect(pending.length).toBe(PRIVACY_CONTROLS.filter((c) => !c.implemented).length);
    });

    it("11 controles automáticos já implementados", () => {
        const autoImplemented = PRIVACY_CONTROLS.filter((c) => c.verifiable === "auto" && c.implemented);
        expect(autoImplemented.length).toBe(11);
    });

    it("3 controles manuais pendentes", () => {
        const manualPending = PRIVACY_CONTROLS.filter((c) => c.verifiable === "manual" && !c.implemented);
        expect(manualPending.length).toBe(3);
    });
});
