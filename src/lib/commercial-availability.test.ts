import { describe, expect, it } from "vitest";
import type { AuthorizationRecord } from "./commercial-authorization";
import { CURRENT_AUTHORIZATION } from "./commercial-authorization";
import { resolvePublicAvailability } from "./commercial-availability";

const NOW = new Date("2026-09-10T12:00:00.000Z");
const BUILD_COMMIT = "b".repeat(40);
const TEST_MANIFEST_SHA = "a".repeat(64);

function syntheticRecord(overrides: Partial<AuthorizationRecord> = {}): AuthorizationRecord {
  return {
    recordVersion: 1,
    status: "approved_for_controlled_promotion",
    authorizationId: "synthetic-test-authorization",
    sourcePath: "docs/governance/current-authorization.json",
    authorizedCommit: BUILD_COMMIT,
    manifestSha256: TEST_MANIFEST_SHA,
    manifest: {
      sourcePath: "src/lib/instruments/manifest.json",
      version: "1.0.0",
      sha256: TEST_MANIFEST_SHA,
    },
    issuedAt: "2026-09-01T00:00:00.000Z",
    validFrom: "2026-09-01T00:00:00.000Z",
    validUntil: "2026-09-30T00:00:00.000Z",
    authorizedBy: "synthetic-test-fixture",
    gates: {
      evidencePath: "docs/governance/current-gates.json",
      goForCollection: true,
      licenseReviewVerified: true,
      capacityVerified: true,
    },
    capacity: {
      snapshotId: "synthetic-test-capacity",
      sourcePath: "docs/governance/current-capacity.json",
      observedAt: "2026-09-09T00:00:00.000Z",
      validUntil: "2026-09-20T00:00:00.000Z",
      maxActiveClients: 10,
      maxQualifiedLeads: 10,
      maxParallelProposals: 10,
      activeClientsAtIssue: 1,
      qualifiedLeadsAtIssue: 1,
      parallelProposalsAtIssue: 1,
    },
    ...overrides,
  };
}

describe("resolvePublicAvailability", () => {
  it("keeps the current authorization explicitly null", () => {
    expect(CURRENT_AUTHORIZATION).toBeNull();
  });

  it("never releases a self-attested record", () => {
    expect(resolvePublicAvailability(syntheticRecord(), NOW, BUILD_COMMIT)).toBe("interest_only");
    expect(resolvePublicAvailability(syntheticRecord(), NOW, "c".repeat(40))).toBe("interest_only");
    expect(resolvePublicAvailability(syntheticRecord(), NOW, "build-sha")).toBe("interest_only");
  });

  it("fails closed for missing or fabricated evidence", () => {
    expect(resolvePublicAvailability(null, NOW, BUILD_COMMIT)).toBe("interest_only");
    expect(
      resolvePublicAvailability(
        syntheticRecord({ sourcePath: "C:\\evidence\\current.json" }),
        NOW,
        BUILD_COMMIT,
      ),
    ).toBe("interest_only");
    expect(
      resolvePublicAvailability(
        syntheticRecord({ manifestSha256: "f".repeat(64) }),
        NOW,
        BUILD_COMMIT,
      ),
    ).toBe("interest_only");
  });
});
