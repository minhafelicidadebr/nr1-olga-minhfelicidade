export const OPERATIONAL_ERROR_CODES = [
  "AUTH_REQUIRED",
  "FORBIDDEN",
  "TENANT_MISMATCH",
  "VALIDATION_FAILED",
  "CONSENT_REQUIRED",
  "INVITATION_EXPIRED",
  "CYCLE_CLOSED",
  "K_ANONYMITY_NOT_MET",
  "STALE_VERSION",
  "CONFLICT",
  "RATE_LIMITED",
  "TIMEOUT",
  "DEPENDENCY_UNAVAILABLE",
  "INTERNAL",
] as const;

export type OperationalErrorCode = (typeof OPERATIONAL_ERROR_CODES)[number];

const RETRYABLE = new Set<OperationalErrorCode>([
  "TIMEOUT",
  "DEPENDENCY_UNAVAILABLE",
  "RATE_LIMITED",
]);

export type OperationalError = {
  code: OperationalErrorCode;
  retryable: boolean;
};

export function classifyOperationalError(error: unknown): OperationalError {
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  const code: OperationalErrorCode = /timeout|timed out|aborted/.test(message)
    ? "TIMEOUT"
    : /rate limit|too many requests/.test(message)
      ? "RATE_LIMITED"
      : /forbidden|not authorized|permission denied/.test(message)
        ? "FORBIDDEN"
        : /tenant_mismatch|cross.?tenant/.test(message)
          ? "TENANT_MISMATCH"
          : /stale_version|conflict|duplicate/.test(message)
            ? "CONFLICT"
            : /consent/.test(message)
              ? "CONSENT_REQUIRED"
              : /expired/.test(message)
                ? "INVITATION_EXPIRED"
                : /cycle.*closed|closed.*cycle/.test(message)
                  ? "CYCLE_CLOSED"
                  : /k.?anon|n.?responses|suppressed/.test(message)
                    ? "K_ANONYMITY_NOT_MET"
                    : /invalid|incomplete|required|validation/.test(message)
                      ? "VALIDATION_FAILED"
                      : /network|unavailable|fetch failed/.test(message)
                        ? "DEPENDENCY_UNAVAILABLE"
                        : "INTERNAL";
  return { code, retryable: RETRYABLE.has(code) };
}

export function safeOperationalMessage(error: unknown): string {
  const { code } = classifyOperationalError(error);
  return `Operação não concluída (${code}). Consulte a trilha operacional; dados sensíveis não são exibidos.`;
}
