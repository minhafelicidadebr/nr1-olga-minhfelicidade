export type CapacitySnapshot = {
  snapshotId: string;
  sourcePath: string;
  observedAt: string;
  validUntil: string;
  maxActiveClients: number;
  maxQualifiedLeads: number;
  maxParallelProposals: number;
  activeClientsAtIssue: number;
  qualifiedLeadsAtIssue: number;
  parallelProposalsAtIssue: number;
};

export type AuthorizationRecord = {
  recordVersion: 1;
  status: "approved_for_controlled_promotion";
  authorizationId: string;
  sourcePath: string;
  authorizedCommit: string;
  manifestSha256: string;
  issuedAt: string;
  authorizedBy: string;
  validFrom: string;
  validUntil: string;
  capacity: CapacitySnapshot;
};

// A autorização histórica encontrada no repositório pertence a outro SHA e janela.
// Ela não autoriza esta build. Um registro atual só pode ser inserido com evidência nova.
export const CURRENT_AUTHORIZATION: AuthorizationRecord | null = null;
