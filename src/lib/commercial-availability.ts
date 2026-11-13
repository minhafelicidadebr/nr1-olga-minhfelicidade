import type { AuthorizationRecord } from "./commercial-authorization";

export type PublicAvailability = "assisted_available" | "interest_only";

/**
 * Publicação positiva ainda não é implementada com segurança nesta base.
 *
 * Um verificador futuro deverá executar em build/release, ler os artefatos
 * reais do repositório, calcular seus hashes e derivar o commit do objeto Git
 * servido. Um registro com caminhos, hashes, booleanos ou commit fornecidos
 * pelo ambiente não é evidência suficiente. Até esse verificador existir, a
 * disponibilidade pública permanece explicitamente fail-closed.
 */
export function resolvePublicAvailability(
  _record: AuthorizationRecord | null,
  _now: Date,
  _buildCommit: string | null,
): PublicAvailability {
  return "interest_only";
}
