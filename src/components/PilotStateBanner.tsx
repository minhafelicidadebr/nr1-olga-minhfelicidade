// ─────────────────────────────────────────────────────────────────────────────
// PilotStateBanner — per-cycle runtime state banner
// ─────────────────────────────────────────────────────────────────────────────
// Distinct from StageBanner (src/components/StageBanner.tsx), which reflects
// the whole-product deployment stage from build-time env vars. This banner
// reflects the DERIVED, per-cycle runtime state from
// public.get_pilot_runtime_state (never manually typed, never independently
// recomputed here) so it is always truthful to what the database actually
// says about this specific cycle's real-pilot contract.
// ─────────────────────────────────────────────────────────────────────────────

import { usePilotRuntimeState, RUNTIME_STATE_BANNER } from "@/lib/pilot-runtime-state";

const TONE_CLASSES: Record<string, string> = {
  demo: "border-amber-300 bg-amber-50 text-amber-900",
  preparing: "border-sky-300 bg-sky-50 text-sky-900",
  active: "border-emerald-300 bg-emerald-50 text-emerald-900",
  closed: "border-border bg-secondary/60 text-muted-foreground",
};

export function PilotStateBanner({ cycleId }: { cycleId: string | undefined }) {
  const runtime = usePilotRuntimeState(cycleId);
  if (!cycleId || runtime.isLoading || !runtime.data) return null;

  const banner = RUNTIME_STATE_BANNER[runtime.data.runtime_state];

  return (
    <div
      role="status"
      aria-live="polite"
      className={`w-full rounded-xl border px-4 py-2 text-xs sm:text-sm ${TONE_CLASSES[banner.tone]}`}
    >
      <span className="mr-2 inline-flex items-center rounded-full bg-white/60 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
        {banner.label}
      </span>
      {banner.message}
    </div>
  );
}
