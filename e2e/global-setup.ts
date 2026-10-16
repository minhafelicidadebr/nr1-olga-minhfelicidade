import { assertLoopbackBackend } from "../scripts/check-e2e-network-safety.mjs";

export default function globalSetup() {
  const backend = process.env.VITE_SUPABASE_URL;
  if (!backend) throw new Error("E2E backend URL is missing; refusing to run.");
  assertLoopbackBackend(backend);
  if (process.env.LOVABLE_API_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("E2E refuses gateway or service-role credentials.");
  }
}
