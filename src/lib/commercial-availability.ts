import type { AuthorizationRecord, CapacitySnapshot } from "./commercial-authorization";

export type PublicAvailability = "assisted_available" | "interest_only";

function isFiniteDate(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function isCapacitySnapshot(value: unknown): value is CapacitySnapshot {
  if (!value || typeof value !== "object") return false;
  const capacity = value as Partial<CapacitySnapshot>;
  if (
    typeof capacity.snapshotId !== "string" ||
    typeof capacity.sourcePath !== "string" ||
    !capacity.snapshotId ||
    !capacity.sourcePath ||
    !isFiniteDate(capacity.observedAt) ||
    !isFiniteDate(capacity.validUntil)
  ) {
    return false;
  }

  const limits = [
    capacity.maxActiveClients,
    capacity.maxQualifiedLeads,
    capacity.maxParallelProposals,
  ];
  const counters = [
    capacity.activeClientsAtIssue,
    capacity.qualifiedLeadsAtIssue,
    capacity.parallelProposalsAtIssue,
  ];
  return (
    limits.every((value) => typeof value === "number" && Number.isInteger(value) && value > 0) &&
    counters.every((value) => isNonNegativeInteger(value))
  );
}

function isValidRecord(record: AuthorizationRecord, now: Date, buildCommit: string): boolean {
  if (!record || typeof record !== "object" || record.recordVersion !== 1) return false;
  if (record.status !== "approved_for_controlled_promotion") return false;
  if (
    !record.authorizationId ||
    !record.sourcePath ||
    !record.authorizedCommit ||
    !record.authorizedBy ||
    !/^[a-f0-9]{64}$/i.test(record.manifestSha256) ||
    !buildCommit
  ) {
    return false;
  }
  if (
    !isFiniteDate(record.issuedAt) ||
    !isFiniteDate(record.validFrom) ||
    !isFiniteDate(record.validUntil) ||
    !isCapacitySnapshot(record.capacity)
  ) {
    return false;
  }

  const nowMs = now.getTime();
  const validFromMs = Date.parse(record.validFrom);
  const validUntilMs = Date.parse(record.validUntil);
  const capacityObservedMs = Date.parse(record.capacity.observedAt);
  const capacityUntilMs = Date.parse(record.capacity.validUntil);
  if (!Number.isFinite(nowMs)) return false;
  if (!(validFromMs <= nowMs && nowMs < validUntilMs)) return false;
  if (!(capacityObservedMs <= nowMs && nowMs < capacityUntilMs)) return false;

  const limits = [
    record.capacity.maxActiveClients,
    record.capacity.maxQualifiedLeads,
    record.capacity.maxParallelProposals,
  ];
  const counters = [
    record.capacity.activeClientsAtIssue,
    record.capacity.qualifiedLeadsAtIssue,
    record.capacity.parallelProposalsAtIssue,
  ];
  return counters.every((value, index) => value < limits[index]);
}

export function resolvePublicAvailability(
  record: AuthorizationRecord | null,
  now: Date,
  buildCommit: string | null,
): PublicAvailability {
  if (!record || !buildCommit) return "interest_only";
  if (record.authorizedCommit !== buildCommit) return "interest_only";
  return isValidRecord(record, now, buildCommit) ? "assisted_available" : "interest_only";
}
