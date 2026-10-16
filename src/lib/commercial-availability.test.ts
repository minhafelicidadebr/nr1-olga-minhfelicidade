import { describe, expect, it } from "vitest";
import type { AuthorizationRecord } from "./commercial-authorization";
import { resolvePublicAvailability } from "./commercial-availability";

const NOW = new Date("2026-09-10T12:00:00.000Z");
const BUILD_COMMIT = "b".repeat(40);
const TEST_MANIFEST_SHA = "a".repeat(64);

function record(overrides: Partial<AuthorizationRecord> = {}): AuthorizationRecord {
  return {
    recordVersion: 1,
    status: "approved_for_controlled_promotion",
    authorizationId: "auth-current",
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
    authorizedBy: "release-owner",
    gates: {
      evidencePath: "docs/governance/current-gates.json",
      goForCollection: true,
      licenseReviewVerified: true,
      capacityVerified: true,
    },
    capacity: {
      snapshotId: "capacity-current",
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
  it("fails closed for a missing record or build commit", () => {
    expect(resolvePublicAvailability(null, NOW, BUILD_COMMIT)).toBe("interest_only");
    expect(resolvePublicAvailability(record(), NOW, null)).toBe("interest_only");
  });

  it("requires a current record with the same full build SHA", () => {
    expect(resolvePublicAvailability(record(), NOW, BUILD_COMMIT)).toBe("assisted_available");
    expect(resolvePublicAvailability(record(), NOW, "c".repeat(40))).toBe("interest_only");
    expect(resolvePublicAvailability(record(), NOW, "build-sha")).toBe("interest_only");
  });

  it("rejects records outside either validity window", () => {
    expect(
      resolvePublicAvailability(
        record({ validFrom: "2026-09-11T00:00:00.000Z" }),
        NOW,
        BUILD_COMMIT,
      ),
    ).toBe("interest_only");
    expect(
      resolvePublicAvailability(
        record({ validUntil: "2026-09-10T12:00:00.000Z" }),
        NOW,
        BUILD_COMMIT,
      ),
    ).toBe("interest_only");
    expect(
      resolvePublicAvailability(
        record({
          capacity: { ...record().capacity, validUntil: "2026-09-10T12:00:00.000Z" },
        }),
        NOW,
        BUILD_COMMIT,
      ),
    ).toBe("interest_only");
  });

  it("requires linked manifest evidence and every governed gate", () => {
    expect(
      resolvePublicAvailability(
        record({ manifest: { ...record().manifest, sourcePath: "future-manifest" } }),
        NOW,
        BUILD_COMMIT,
      ),
    ).toBe("interest_only");
    expect(
      resolvePublicAvailability(
        record({ manifest: { ...record().manifest, sha256: "c".repeat(64) } }),
        NOW,
        BUILD_COMMIT,
      ),
    ).toBe("interest_only");
    expect(
      resolvePublicAvailability(
        record({ gates: { ...record().gates, goForCollection: false as true } }),
        NOW,
        BUILD_COMMIT,
      ),
    ).toBe("interest_only");
  });

  it("rejects invalid schema and capacity counters", () => {
    expect(resolvePublicAvailability(record({ recordVersion: 2 as 1 }), NOW, BUILD_COMMIT)).toBe(
      "interest_only",
    );
    expect(
      resolvePublicAvailability(
        record({ manifestSha256: "not-a-sha" }),
        NOW,
        BUILD_COMMIT,
      ),
    ).toBe("interest_only");
    expect(
      resolvePublicAvailability(
        record({
          capacity: { ...record().capacity, qualifiedLeadsAtIssue: 10 },
        }),
        NOW,
        BUILD_COMMIT,
      ),
    ).toBe("interest_only");
    expect(
      resolvePublicAvailability(
        record({
          capacity: { ...record().capacity, activeClientsAtIssue: Number.NaN },
        }),
        NOW,
        BUILD_COMMIT,
      ),
    ).toBe("interest_only");
    expect(
      resolvePublicAvailability(
        { ...record(), capacity: undefined } as unknown as AuthorizationRecord,
        NOW,
        BUILD_COMMIT,
      ),
    ).toBe("interest_only");
  });
});
