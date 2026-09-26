# Real-Ops Autonomous Checkpoint — Wave D-J E2E Convergence

## CURRENT_STATE
Branch `feat/first-controlled-pilot-prep` (PR #22, open, not merged). Full synthetic
E2E rehearsal (org → governance → retention → synthetic collection → k-anon
freeze → GRO review/action/evidence/effectiveness/reassessment → activation
request/approval → instrument promotion → PILOT_READY) proven in one
continuous pgTAP fixture. `risk_engine=false` throughout. Zero real-worker
data introduced. Pilot never activated (approved only).

## EVIDENCE
- New test `24_full_synthetic_e2e_rehearsal.test.sql`: 23/23 assertions pass.
- Full local pgTAP suite: 606/606 assertions across 25 files, zero regressions.
- `tsc --noEmit`: clean. `eslint`: zero new errors (pre-existing `no-explicit-any`
  warnings only).
- Vitest `pilot-runtime-state.test.ts`: 17/17 pass.

## FIXES (all proven by the rehearsal, not speculative)
1. **PRODUCT_GAP (real, fixed):** `append_audit_event`/`verify_audit_chain`
   used `id` (random uuid) as the ORDER BY tiebreaker for same-`created_at`
   events. Any transaction appending >1 audit event at the same timestamp —
   the normal case for GRO/pilot/governance RPCs — could chain events out of
   true insertion order, and `verify_audit_chain` would then correctly report
   them as broken. Fixed in `20260926100000_fix_audit_chain_ordering_race.sql`
   by adding a monotonic `seq bigint generated always as identity` column and
   using it as the sole tiebreaker in both functions. Additive only: hash
   algorithm, `audit_hash_body`, and all grants/RLS are untouched.
2. **UX_GAP (real, fixed):** `/pilot-activation`'s cycle selector allowed
   picking a closed cycle. `get_pilot_runtime_state` treats any closed cycle
   without an activated pilot as `PILOT_CLOSED`, which is correct, but the UI
   gave no indication before selection that a closed cycle can never reach
   `PILOT_READY`/`PILOT_ACTIVE`. Fixed with a label suffix on closed options
   and an inline warning explaining a real pilot needs its own open/draft
   cycle, separate from a closed synthetic-rehearsal cohort.
3. **TEST_FIXTURE_GAP (not a product defect):** the rehearsal's own first
   draft reused a single cycle for both the synthetic rehearsal (which must be
   closed to freeze k-anon signals) and the real-pilot activation target
   (which must stay open to ever reach `PILOT_READY`). Confirmed by direct
   code read that `activate_pilot` never checks cycle status and
   `submit_real_pilot_response` requires `status='open'` — the two paths are
   correctly designed to require separate cycles. Fixed the fixture, not the
   product.

## OPEN_BLOCKERS
None functional. CI `database` job has a known, unrelated `ghcr.io
toomanyrequests` infra rate-limit signature on `supabase start`, before any
migration/test executes — classified `INFRA_BLOCKED`, not retried further
than once per commit.

## NEXT_GATE
FIRST_REAL_CONTROLLED_PILOT_ACTIVATION_GATE — human-authorized only. No code
change in this repo can cross it; `activate_pilot` remains callable via RPC
but is intentionally not exposed in the prepared UI.
