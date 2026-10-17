import {
  assertCommercialE2EEnvironment,
  LOCAL_BACKEND_ORIGIN,
} from "../scripts/check-e2e-network-safety.mjs";

export default async function commercialGlobalTeardown() {
  assertCommercialE2EEnvironment(process.env);
  const response = await fetch(`${LOCAL_BACKEND_ORIGIN}/__e2e/status`);
  if (!response.ok) {
    throw new Error(`E2E backend status unavailable: HTTP ${response.status}`);
  }
  const status = await response.json();
  if (status.rejectedCount !== 0) {
    throw new Error(
      `E2E backend rejected ${status.rejectedCount} payload(s): ${status.rejectionCodes.join(", ")}`,
    );
  }
}
