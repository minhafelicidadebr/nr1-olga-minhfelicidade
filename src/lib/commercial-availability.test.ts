import { describe, expect, it } from "vitest";
import type { AuthorizationRecord } from "./commercial-authorization";
import { resolvePublicAvailability } from "./commercial-availability";

const NOW = new Date("2026-09-10T12:00:00.000Z");
const TEST_MANIFEST_SHA = "a".repeat(64);

function record(overrides: Partial<AuthorizationRecord> = {}): AuthorizationRecord {
  return {
    recordVersion: 1,
    status: "approved_for_controlled_promotion",
    authorizationId: "auth-current",
    sourcePath: "docs/governance/current-authorization.json",
    authorizedCommit: "build-sha",
    manifestSha256: TEST_MANIFEST_SHA,
    issuedAt: "2026-09-01T00:00:00.000Z",
    validFrom: "2026-09-01T00:00:00.000Z",
    validUntil: "2026-09-30T00:00:00.000Z",
    authorizedBy: "release-owner",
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
    expect(resolvePublicAvailability(null, NOW, "build-sha")).toBe("interest_only");
    expect(resolvePublicAvailability(record(), NOW, null)).toBe("interest_only");
  });

  it("requires a current record with the same build SHA", () => {
    expect(resolvePublicAvailability(record(), NOW, "build-sha")).toBe("assisted_available");
    expect(resolvePublicAvailability(record(), NOW, "other-sha")).toBe("interest_only");
  });

  it("rejects records outside either validity window", () => {
    expect(
      resolvePublicAvailability(
        record({ validFrom: "2026-09-11T00:00:00.000Z" }),
        NOW,
        "build-sha",
      ),
    ).toBe("interest_only");
    expect(
      resolvePublicAvailability(
        record({ validUntil: "2026-09-10T12:00:00.000Z" }),
        NOW,
        "build-sha",
      ),
    ).toBe("interest_only");
    expect(
      resolvePublicAvailability(
        record({
          capacity: { ...record().capacity, validUntil: "2026-09-10T12:00:00.000Z" },
        }),
        NOW,
        "build-sha",
      ),
    ).toBe("interest_only");
  });

  it("rejects invalid schema, manifest, and capacity counters", () => {
    expect(resolvePublicAvailability(record({ recordVersion: 2 as 1 }), NOW, "build-sha")).toBe(
      "interest_only",
    );
    expect(
      resolvePublicAvailability(record({ manifestSha256: "not-a-sha" }), NOW, "build-sha"),
    ).toBe("interest_only");
    expect(
      resolvePublicAvailability(
        record({
          capacity: { ...record().capacity, qualifiedLeadsAtIssue: 10 },
        }),
        NOW,
        "build-sha",
      ),
    ).toBe("interest_only");
    expect(
      resolvePublicAvailability(
        record({
          capacity: { ...record().capacity, activeClientsAtIssue: Number.NaN },
        }),
        NOW,
        "build-sha",
      ),
    ).toBe("interest_only");
    expect(
      resolvePublicAvailability(
        { ...record(), capacity: undefined } as unknown as AuthorizationRecord,
        NOW,
        "build-sha",
      ),
    ).toBe("interest_only");
  });
});
