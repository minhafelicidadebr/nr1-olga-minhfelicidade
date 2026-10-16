import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

let fixtures: { auroraActionTitle: string };

test.beforeAll(() => {
  fixtures = JSON.parse(
    readFileSync(resolve("e2e/.auth/fixtures.json"), "utf8"),
  ) as typeof fixtures;
});

// Capability/read failure scenarios (simulated failures ONLY here, per the
// task's "simulate failures only for error scenarios"). The owner session is
// a confirmed writer on the happy path; these tests intercept specific calls
// to prove the UI never shows a false "no permission", "no evidence", or a
// trustworthy count when the capability/read is not confirmed.

const RPC_CAPABILITY = "**/rest/v1/rpc/can_write_gro_actions*";
const EVIDENCE_READ = "**/rest/v1/gro_action_evidence*";

async function blockCapability(page: Page, mode: "error" | "hang") {
  await page.route(RPC_CAPABILITY, async (route) => {
    if (mode === "error") {
      await route.fulfill({ status: 500, contentType: "application/json", body: "{}" });
    } else {
      // Never resolve → the probe stays "loading".
      await new Promise((r) => setTimeout(r, 15_000));
      await route.abort();
    }
  });
}

async function failAfterFirstCapability(page: Page) {
  let calls = 0;
  await page.route(RPC_CAPABILITY, async (route) => {
    calls += 1;
    if (calls === 1) {
      await route.continue();
    } else {
      await route.fulfill({ status: 500, contentType: "application/json", body: "{}" });
    }
  });
}

test.describe("owner — capability not confirmed", () => {
  test("probe FAILURE → create unavailable, labelled 'não verificada' (not a denial)", async ({
    page,
  }) => {
    await blockCapability(page, "error");
    await page.goto("/actions");
    await expect(page.getByRole("heading", { name: /plano de ação governado/i })).toBeVisible();

    const section = page.getByTestId("new-action-section");
    await expect(section).toHaveAttribute("data-create-capability", "error");
    // Mutations unavailable; message is "não verificada", NOT a confirmed denial.
    await expect(page.getByTestId("create-action-submit")).toHaveCount(0);
    await expect(page.getByTestId("create-unverified")).toBeVisible();
    await expect(page.getByTestId("create-readonly")).toHaveCount(0);
  });

  test("probe LOADING → create unavailable, shown as verifying, no action cards write controls", async ({
    page,
  }) => {
    await blockCapability(page, "hang");
    await page.goto("/actions");
    await expect(page.getByTestId("new-action-section")).toHaveAttribute(
      "data-create-capability",
      "loading",
    );
    await expect(page.getByTestId("create-action-submit")).toHaveCount(0);
    await expect(page.getByTestId("create-unverified")).toBeVisible();
    // Transition/evidence controls are not offered while capability is unknown.
    await expect(page.getByTestId("action-transitions")).toHaveCount(0);
    await expect(page.getByTestId("evidence-form")).toHaveCount(0);
  });

  test("successful capability followed by refetch failure disables every write control", async ({
    page,
  }) => {
    await failAfterFirstCapability(page);
    await page.goto("/actions");
    await expect(page.getByTestId("new-action-section")).toHaveAttribute(
      "data-create-capability",
      "writer",
    );
    const knownAction = page.locator(
      `[data-testid="action-card"][data-action-title="${fixtures.auroraActionTitle}"]`,
    );
    await expect(knownAction).toHaveCount(1);

    // Preserve the first confirmed writer result, then navigate within the
    // same React Query client so the second probe fails with true still cached.
    await page.getByRole("link", { name: /cockpit operacional/i }).click();
    await expect(page.getByRole("heading", { name: /cockpit operacional/i })).toBeVisible();
    await expect(page.getByTestId("metric-awaiting-evidence")).toHaveAttribute(
      "data-state",
      "error",
    );
    await page.getByRole("link", { name: /plano de ação/i }).click();
    await expect(page.getByRole("heading", { name: /plano de ação governado/i })).toBeVisible();
    await expect(page.getByTestId("new-action-section")).toHaveAttribute(
      "data-create-capability",
      "error",
    );
    await expect(page.getByTestId("create-unverified")).toBeVisible();
    await expect(page.getByTestId("create-readonly")).toHaveCount(0);
    await expect(page.getByTestId("create-action-submit")).toHaveCount(0);
    await expect(knownAction).toHaveCount(1);
    await expect(knownAction.getByTestId("action-transitions")).toHaveCount(0);
    await expect(knownAction.getByTestId("evidence-form")).toHaveCount(0);
    await expect(knownAction.getByTestId("effectiveness-submit")).toHaveCount(0);
    await expect(knownAction.getByTestId("evidence-unverified")).toBeVisible();
  });

  test("cockpit evidence read FAILURE → metric '—' (error), never a false count or alert", async ({
    page,
  }) => {
    // Capability confirms (writer), but the evidence read itself fails.
    await page.route(EVIDENCE_READ, (route) => route.fulfill({ status: 500, body: "{}" }));
    await page.goto("/cockpit");
    await expect(page.getByRole("heading", { name: /cockpit operacional/i })).toBeVisible();

    const metric = page.getByTestId("metric-awaiting-evidence");
    await expect(metric).toHaveAttribute("data-state", "error");
    await expect(metric).toContainText("—");
    await expect(page.getByText(/sem evidência anexada/i)).toHaveCount(0);
  });
});
