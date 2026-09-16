# ORC-2 Public Smoke Checklist

Purpose: the shortest high-confidence check that the real product flow works
against the live public URL, after H1 (DB bridge) and H2 (source promotion)
both complete. This is a smoke checklist, not an audit — each item is a
single pass/fail observation, not a deep-dive test suite. Run manually
against the live URL; no automation is prescribed here beyond what already
exists in the repo (e.g. `scripts/postflight-track-s.mjs` for read-only DB
checks, reused against the public project only with explicit authorization).

**Canonical public URL:** `https://nr1-ia.lovable.app/`

The previous public URL, `https://nr1-olga-minhfelicidade.lovable.app/`, is
historical only. It is not the current app and must not be used for this
smoke pass. Backend project ref (`taoxjkinvloceuoqewci`) is unchanged by this
URL rename — the rename is a frontend/hosting-alias change only.

Check items top-to-bottom in order; a failure partway through does not
invalidate the items already checked, but does trigger the rollback decision
in `docs/ORC2_H2_PROMOTION_PACKET.md` Step 10 before continuing further.

## Public landing

- [ ] Landing page loads (HTTP 200, no blank/error page).
- [ ] Primary navigation links resolve (no 404 on header/footer links).
- [ ] No uncaught JavaScript error in the browser console on initial load.
- [ ] Waitlist/lead form (`WaitlistForm`) submits without error (synthetic
      test input, not a real lead — use an obviously fictitious name/email).

## Authenticated app

- [ ] Login with a known synthetic demo account succeeds (session
      established, redirected to the authenticated area).
- [ ] Organization context resolves correctly (the logged-in user sees their
      own organization's name/data, not another tenant's).
- [ ] Persona-based route guards behave as expected (a `viewer`/`manager`
      account cannot reach an owner/admin-only route directly by URL).
- [ ] Dashboard renders without error and shows expected widgets for the
      logged-in persona.

## Canonical COPSOQ

- [ ] The canonical COPSOQ II-Br SHORT instrument (40 items / 23 dimensions)
      is selectable/visible where the product exposes instrument choice.
- [ ] A cycle using the canonical instrument only accepts collection when
      `data_classification = 'synthetic'` (attempt against a non-synthetic
      cycle is rejected with `real_worker_collection_blocked`, per the RPC's
      own governance check).
- [ ] Submitting consent fails closed: omitting/altering the consent
      version, privacy-notice version, or `consented_at` timestamp causes
      `submit_canonical_response` to reject the submission
      (`invalid_consent`).
- [ ] Submitting fewer than 40 answers (or answers for the wrong item IDs)
      is rejected (`incomplete_answers`).
- [ ] Submitting the exact 40 valid answers succeeds and returns a response
      id.
- [ ] Re-submitting with the same idempotency key returns the same response
      id without creating a duplicate row (idempotent submission).
- [ ] The k-anonymity floor holds: `copsoq_br_short_cycle_aggregate`/the
      product's aggregate view returns no rows (or an explicit "insufficient
      responses" state) for a cohort with fewer than 5 responses.

## GRO (operational evidence chain)

- [ ] A closed synthetic cycle with ≥5 canonical responses can be frozen
      into `psychosocial_signals` via the product's freeze action (or
      directly confirms `freeze_canonical_cycle_signals` succeeds).
- [ ] Starting a GRO review (`start_gro_review`) from a signal succeeds and
      the review begins in `draft` status.
- [ ] Attempting to move a review straight to `approved` without a qualified
      reviewer role, decision, rationale, probability, severity,
      classification, and at least one evidence reference is rejected
      (`qualified_human_approval_required`) — i.e. the human-review gate
      cannot be bypassed from the UI.
- [ ] Completing a properly qualified review reaches `approved` status.
- [ ] Creating a GRO action (`create_gro_action`) from an approved review
      succeeds; attempting it from a non-approved review is rejected
      (`approved_human_review_required`).
- [ ] Adding evidence to an action, then recording an effectiveness review,
      then closing the action follows the documented transition order (an
      out-of-order transition, e.g. closing without an effectiveness review,
      is rejected).
- [ ] Planning a reassessment from a closed action succeeds.
- [ ] `gro_evidence_lineage` (or the product's equivalent view) shows the
      signal → review → action → evidence → effectiveness → reassessment
      chain for the cycle just exercised.

## Security

- [ ] No UI path exposes an individual respondent's raw answers to another
      user (aggregate/signal views only; direct `responses` table access is
      not reachable from the client).
- [ ] `risk_engine` remains `false` (spot-check
      `SELECT enabled FROM public.runtime_gates WHERE key='risk_engine'` via
      an authorized read-only channel, or observe that the legacy risk
      button/flow, if present in UI, is disabled/hidden).
- [ ] No legacy auto-finalization occurs: closing a cycle does not silently
      populate `risk_scores` (confirm `risk_scores` count for the exercised
      cycle is 0 unless a human explicitly and separately triggers the
      legacy path, which should not be reachable while the gate is off).

## Audit

- [ ] `/audit` route loads for an authorized user and lists events.
- [ ] The hash-chain verification (`verify_audit_chain` or the product's
      equivalent UI action) reports the chain as valid (no broken links) for
      the organization exercised in this smoke pass.
- [ ] At least one of the actions exercised above (submission, review
      transition, action creation) produced a corresponding audit event
      visible in the `/audit` view.

## Public chat

- [ ] The existing public chat (Sra. EstratégIA / `PublicEstrategIAChat`)
      behaves exactly as before this promotion — same streaming behavior,
      same persistence/history, same sanitization of input.
- [ ] The chat's marketing/help copy does **not** claim retrieval-augmented
      generation (RAG) or verifiable source-grounding unless that capability
      has been separately and actually proven in this promotion (per
      `ORC2_RECONCILIATION_MATRIX.md`, RAG remains `NOT_IMPLEMENTED/FUTURE`
      as of this workstream).
- [ ] Chat context handoff to the leads backoffice (`_authenticated.leads.tsx`
      "Contexto da conversa" column, from the recent origin/main drift) still
      displays correctly for a chat-originated lead.

## Responsive

- [ ] Landing page renders correctly at a desktop viewport (≥1280px wide).
- [ ] Landing page renders correctly at a tablet viewport (~768px wide).
- [ ] Landing page renders correctly at a mobile viewport (~390px wide),
      including the mobile-specific CTA/waitlist elements.
- [ ] Authenticated dashboard is usable (not just "doesn't crash") at both
      desktop and mobile viewport widths.

## Sign-off

```
SMOKE_RESULT=PASS|FAIL
SMOKE_DATE=____________________
SMOKE_OPERATOR=____________________
FAILED_ITEMS (if any)=____________________
ROLLBACK_TRIGGERED=true|false
```
