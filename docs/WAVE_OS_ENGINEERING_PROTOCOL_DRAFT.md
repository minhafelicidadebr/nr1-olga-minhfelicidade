# WAVE-OS Engineering Protocol (DRAFT — NOT ACTIVE)

**Status: DRAFT ONLY.** This document is not steering, not a workflow
trigger, and not currently in effect. It is deliberately kept out of
`.kiro/steering/` so that it does not auto-load or influence any session.

**Activation condition:** this protocol becomes active only after
`ORC2_PUBLIC_RC=PASS` (i.e. after H1 DB bridge, H2 source promotion, and the
public smoke checklist all pass) and only by an explicit, separate human
decision to move it into `.kiro/steering/` at that time. Until then it is
reference material only.

## Philosophy

WAVE-OS is the engineering operating model this workstream has already been
running under, made explicit so it can be reused deliberately rather than
reconstructed each time. Its core claim: correctness and velocity are not in
tension when work is organized around **state and outcomes**, not around
ceremony.

### State-first

Every wave begins by reconstructing the actual state of the repository,
database, and prior evidence from primary sources (`git`, live read-only
probes, committed docs) — never from memory of a prior conversation and never
from assumption. This workstream's own recovery sessions (ORC-2's repeated
"reconstruct exact source state" openings) are the template: git/filesystem
(and, where authorized, the live system) are the source of truth, full stop.

### Outcome-driven macro-waves

Work is organized into waves defined by a target invariant or capability,
not by a fixed task list handed down in advance. A wave is "done" when its
target state is proven true, not when a checklist of steps has been
mechanically executed. (Compare: the ORC-2 bridge files are organized around
*invariants* — `risk_engine=false`, `COPSOQ 40/23 present` — not around
"run migration N".)

### Targeted tests during implementation

While building out a wave, run only the tests relevant to what just changed
(a single test file, a single pgTAP suite, a targeted `eslint` pass on the
touched files). This keeps the implementation feedback loop fast. Full
regression is deliberately deferred — see below.

### Full regression only at convergence

Before a wave is declared complete (before merge, before promotion, before
any gate that leaves autonomous execution and requires human sign-off), run
the full local acceptance suite: typecheck, full unit tests, full pgTAP,
build, build for every deploy target, dependency audit, secret scan. This
workstream's own Phase 10 ("Full ORC-2 local acceptance run") is this
pattern. Convergence checks are expensive and thorough; per-step checks are
cheap and narrow. Neither substitutes for the other.

### Max preferred human gates = 2

A wave should be designed so a human needs to make, at most, two real
decisions: typically "yes, apply this to the shared/production surface" (H1style)
and "yes, promote/publish this" (H2-style). Every other decision within the
wave — file classification, test selection, bridge sequencing, rollback
mechanics for a *routine* failure — should be resolved by the agent using
documented rubrics (like the `KEEP_MAIN`/`RESTORE_ORC1`/`MERGE_SEMANTICALLY`
classification already established), not escalated piecemeal. If a wave
design requires more than 2 human gates, the wave is probably not scoped
correctly yet — split it or fold decisions together.

### Autonomous routine engineering

Within the boundaries set by the two human gates, the agent should act
without pausing to ask: read code before changing it, write the fix, run the
targeted test, iterate. Asking permission for "should I read this file" or
"should I run typecheck" defeats the purpose of state-first, autonomous
execution. Reserve questions for genuine ambiguity or genuine risk, not
routine steps already covered by the wave's design.

### STOP only at real risk boundaries

The only mandatory stops are the ones with real, hard-to-reverse
consequences: the first write to a shared/production system, a merge that
triggers deploy, an actual publish action, enabling a previously-gated
capability (real-worker use, a feature flag with compliance implications).
Everything upstream of that boundary — planning, drafting, local rehearsal,
even constructing the exact commands that *would* run — can and should
happen without a stop. This workstream's repeated "prepared, not executed"
packets are exactly this: maximal preparation, single real stop.

### Scope freeze

Once a wave's target invariant is defined, its scope does not expand
mid-wave. New findings go into the *next* wave's backlog, not into the
current one, unless they block the current wave's own invariant from being
achievable. (Example: this workstream explicitly excluded seed-data
invocation and Track S tenant seeding from the public bridge scope, even
though they exist in the ORC-1 lineage — different wave, not this one.)

### Evidence budget

Every claim of "done" is backed by a specific, checkable artifact: a test
result, a query output, a file hash, a live probe result — not a narrative
description. Where evidence cannot be obtained (e.g. a credential is
unavailable, a remote system is unreachable), the wave says so explicitly
(`UNKNOWN_READONLY_LIMIT`, `TRACK_S_REFERENCE=UNAVAILABLE`) rather than
inferring or asserting past the available evidence. The budget is finite —
don't gold-plate evidence-gathering for claims nobody is contesting, but
never assert past what was actually checked.

### UX / IX / design / security / data / AI quality contract

Every wave that touches user-facing surface, security posture, data model,
or AI behavior carries an implicit contract that must hold at convergence,
even if the wave's primary goal is narrower:

- **UX**: the change does not regress an existing user-facing flow (checked
  via the smoke checklist class of artifact, not a full audit each time).
- **IX** (information experience / content integrity): claims made in UI copy
  match what the system actually does (e.g. never claim RAG without proven
  retrieval).
- **Design**: visual/structural consistency with the existing design system;
  new UI reuses existing primitives rather than introducing parallel ones
  without cause.
- **Security**: least-privilege, fail-closed defaults, no widening of an
  existing boundary without an explicit, documented decision.
- **Data**: no schema/ACL change is applied without a precondition/
  postcondition proof of the intended before/after state.
- **AI quality**: where the product includes AI-driven behavior (chat,
  aggregation, scoring), the wave states plainly what is and is not
  algorithmically verified (e.g. "synthetic-only," "never
  production_approved," "risk_engine=false") rather than overclaiming
  capability.

### Simulate users/data, not product

When a wave needs to prove a flow works, it constructs synthetic users and
synthetic data that exercise the *real* code path (real RPCs, real RLS, real
constraints) — it does not build a separate mock product or a parallel
"demo mode" implementation. The distinction that matters is
`data_classification` (synthetic vs. real), not a different code path. This
workstream's synthetic tenant seeding (`seed_synthetic_rc1`, Aurora/Horizonte/
Nexa) and the local pre-ORC-1 shadow rehearsal are both instances of this:
same schema, same functions, same policies — different, explicitly classified
data.

## What this draft does NOT do

- It does not define new tooling, new CI jobs, or new file locations beyond
  what already exists in this repository.
- It does not retroactively reclassify any already-completed wave in this
  workstream; ORC-1/ORC-2 already followed this shape informally, and this
  document is the write-up, not a new mandate.
- It does not activate itself. Moving this file into `.kiro/steering/` is a
  distinct, later, human-authorized action gated on `ORC2_PUBLIC_RC=PASS`.
