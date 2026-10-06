import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { extractPdfText } from "../helpers/pdf-text";

type Fixtures = {
  cycleAurora: string;
  cycleAuroraName: string;
  cycleAuroraSecond: string;
  cycleAuroraSecondName: string;
  cycleHorizonte: string;
  cycleHorizonteName: string;
  auroraActionTitle: string;
  auroraSecondActionTitle: string;
  auroraNoticeActionTitle: string;
  auroraEffectivenessActionTitle: string;
  horizonteActionTitle: string;
  horizonteOrganizationName: string;
};

let fixtures: Fixtures;
test.beforeAll(() => {
  fixtures = JSON.parse(readFileSync(resolve("e2e/.auth/fixtures.json"), "utf8")) as Fixtures;
});

function actionCard(page: Page, title: string) {
  return page.locator(`[data-testid="action-card"][data-action-title="${title}"]`);
}

test.describe("owner — generated PDF and cross-surface propagation", () => {
  test("downloads a cycle-scoped PDF and observes the governed update everywhere", async ({
    page,
  }, testInfo) => {
    await page.goto("/documents");
    await expect(page.getByRole("heading", { name: /documentos auditáveis/i })).toBeVisible();

    const cycleSelect = page.getByTestId("document-cycle-select");
    await expect(cycleSelect.locator(`option[value="${fixtures.cycleAurora}"]`)).toHaveCount(1);
    await expect(cycleSelect.locator(`option[value="${fixtures.cycleAuroraSecond}"]`)).toHaveCount(
      1,
    );
    await expect(cycleSelect.locator(`option[value="${fixtures.cycleHorizonte}"]`)).toHaveCount(0);
    await cycleSelect.selectOption(fixtures.cycleAurora);

    await page.getByTestId("generate-document-plano_acao").click();
    await expect(page.getByTestId("document-toast")).toContainText(/gerado/i);
    const row = page
      .locator('[data-testid="document-row"][data-document-cycle="' + fixtures.cycleAurora + '"]')
      .filter({ hasText: /Plano de Ação NR-1/i })
      .last();
    await expect(row).toBeVisible();

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      row.getByTestId("download-document").click(),
    ]);
    const pdfPath = testInfo.outputPath("aurora-plano-acao.pdf");
    await download.saveAs(pdfPath);
    await testInfo.attach("aurora-plano-acao.pdf", {
      path: pdfPath,
      contentType: "application/pdf",
    });
    const pdfText = await extractPdfText(new Uint8Array(await readFile(pdfPath)));

    // The bytes downloaded from local storage must contain every first-cycle
    // fixture action, not merely the list sent to the server function.
    expect(pdfText).toContain(fixtures.cycleAuroraName);
    expect(pdfText).toContain(fixtures.auroraActionTitle);
    expect(pdfText).toContain(fixtures.auroraNoticeActionTitle);
    expect(pdfText).toContain(fixtures.auroraEffectivenessActionTitle);
    expect(pdfText).not.toContain(fixtures.cycleAuroraSecondName);
    expect(pdfText).not.toContain(fixtures.cycleHorizonteName);
    expect(pdfText).not.toContain(fixtures.auroraSecondActionTitle);
    expect(pdfText).not.toContain(fixtures.horizonteActionTitle);
    expect(pdfText).not.toContain(fixtures.horizonteOrganizationName);

    // Before the transition, the known evidenced action is overdue and visible
    // in both the dashboard priority state and the authenticated bell.
    await page.getByRole("link", { name: /visão geral/i }).click();
    await expect(page.getByRole("heading", { name: /status nr-1 hoje/i })).toBeVisible();
    await expect(page.getByRole("heading", { name: /ação exige atenção/i })).toBeVisible();
    const bell = page.getByRole("button", { name: /notificações/i });
    await page.waitForTimeout(1_000);
    await page.waitForTimeout(1_000);
    await bell.click();
    await expect(
      page.getByTestId("notification-popover").getByText(fixtures.auroraNoticeActionTitle),
    ).toBeVisible();
    await page.waitForTimeout(1_000);
    await bell.click();

    // Transition the known action through the real UI. It already has evidence,
    // so implemented is the governed next state and removes its overdue notice.
    await page.getByRole("link", { name: "Plano de ação", exact: true }).click();
    await expect(page.getByRole("heading", { name: /plano de ação governado/i })).toBeVisible();
    const noticeCard = actionCard(page, fixtures.auroraNoticeActionTitle);
    await expect(noticeCard).toHaveAttribute("data-action-status", "in_progress");
    await noticeCard.getByTestId("transition-implemented").click();
    await expect(noticeCard).toHaveAttribute("data-action-status", "implemented");

    // Shared gro-actions invalidation must refresh the dashboard, bell and
    // cockpit rather than leaving any pre-mutation snapshot on screen.
    await page.getByRole("link", { name: /visão geral/i }).click();
    await expect(page.getByRole("heading", { name: /status nr-1 hoje/i })).toBeVisible();
    await expect(page.getByRole("heading", { name: /operação no prazo/i })).toBeVisible();
    await page.waitForTimeout(1_000);
    await bell.click();
    await expect(
      page.getByTestId("notification-popover").getByText(fixtures.auroraNoticeActionTitle),
    ).toHaveCount(0);
    await page.waitForTimeout(1_000);
    await bell.click();

    await page.getByRole("link", { name: /cockpit operacional/i }).click();
    await expect(page.getByRole("heading", { name: /cockpit operacional/i })).toBeVisible();
    const cockpitNotice = page.getByText(fixtures.auroraNoticeActionTitle);
    await expect(cockpitNotice).toBeVisible();
    await expect(cockpitNotice.locator("..")).toContainText(/implementada/i);
    await expect(page.getByTestId("metric-awaiting-evidence")).toHaveAttribute(
      "data-state",
      "ready",
    );
  });
});
