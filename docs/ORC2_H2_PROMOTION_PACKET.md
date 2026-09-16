# ORC-2 H2 Promotion Packet

Status: **PREPARED, NOT EXECUTED.** This describes the exact path to take
once H1 (public Lovable Cloud DB bridge) reports `PASS`. It does not itself
authorize merge, publish, or deploy. No step in this document has been run.

Precondition for opening this packet at all: `docs/ORC2_H1_SQL_EDITOR_PACKET.md`
(commit `fc3e319`) has been executed in the Lovable Cloud SQL Editor and its
H1-POST invariants have been verified `PASS` by the human operator.

**Canonical public URL:** `https://nr1-ia.lovable.app/`. The previous public
URL, `https://nr1-olga-minhfelicidade.lovable.app/`, is historical only and
must not be used as the target for any smoke check or verification step
below. The backend project ref (`taoxjkinvloceuoqewci`) that H1 already
bridged is unaffected by this frontend/hosting-alias rename.

## Non-negotiable invariants carried through H2

These must remain true at every step below, and are re-checked at each gate,
not just assumed once:

```
REAL_WORKER_USE=false
REAL_DATA_INTRODUCED=false
RISK_ENGINE=false
```

Nothing in H2 activates real-worker collection, introduces real tenant data,
or turns `risk_engine` on. H2 promotes **source code** to `main` and,
separately and only if explicitly re-authorized, publishes the already-
bridged public database's frontend. It does not change the database's
data-classification/governance state established by the H1 bridges.

## Step 1 — Verify H1 evidence

Read-only. Confirm before touching source:

1. The H1 final postcheck (Section E of `ORC2_H1_SQL_EDITOR_PACKET.md`) was
   run in the SQL Editor and every result matched the documented expectation.
2. Specifically re-confirm the three headline invariants directly:
   - `risk_engine` = `false`
   - zero PUBLIC-executable application functions
   - `canonical_response_submissions` and `instrument_sections` now exist
3. Record the actual H1 completion evidence (operator confirmation, screenshots,
   or copied query output) somewhere durable (e.g. appended to
   `docs/ORC2_PUBLIC_BRIDGE_RUNBOOK.md` or a dated ledger entry) before
   proceeding. H2 should not proceed on a verbal "it worked" — it proceeds on
   recorded evidence.

**Gate:** if any H1 invariant is not confirmed, STOP. Do not proceed to Step 2.

## Step 2 — Verify branch/source state

Read-only, local:

```powershell
git status --short --untracked-files=all   # expect clean
git branch --show-current                    # expect reconcile/orc2-operational
git log --oneline -5                          # confirm HEAD is the reviewed commit
git fetch origin --quiet
git rev-parse origin/main
git rev-list --left-right --count HEAD...origin/main
```

Confirm the branch has not been altered since the H1 packet's hashes were
computed (recompute and diff the three bridge SHA-256 values against
`docs/ORC2_PUBLIC_BRIDGE_RUNBOOK.md` once more — cheap insurance against any
accidental edit during the wait).

**Gate:** if the worktree is not clean, or HEAD differs unexpectedly from the
last known-good commit, STOP and investigate before proceeding.

## Step 3 — Reconcile any new origin/main delta, only if needed

Per the wait-lane source snapshot (this session), as of `277c21e` origin/main
has 13 new commits touching exactly 6 files, all classified `KEEP_MAIN` /
`OUT_OF_SCOPE` (`roadmap.md`, `DashboardQuickBar.tsx`, `WaitlistForm.tsx`,
`PublicEstrategIAChat.tsx`, `_authenticated.dashboard.tsx`,
`_authenticated.leads.tsx`) with zero overlap against ORC-2's touched files.

At H2 execution time:

1. Re-run `git fetch origin` and `git diff --stat <recorded-merge-base>..origin/main`.
2. If the delta is unchanged from this snapshot (same 6 files, same
   classification), merge `origin/main` into `reconcile/orc2-operational`
   exactly as done previously (`git merge origin/main --no-edit`) — expect a
   clean, conflict-free merge based on the precedent in this workstream.
3. If origin/main has moved further and touches a file ORC-2 also touched,
   classify that file using the same rubric as
   `docs/ORC2_RECONCILIATION_MATRIX.md` (`KEEP_MAIN` for landing/chat/UX,
   `RESTORE_ORC1`/`KEEP_ORC2` for security/scientific/GRO, `MERGE_SEMANTICALLY`
   for anything touching both) before merging — do not blind-merge a file
   that overlaps ORC-2 scope.
4. After merging, worktree must be clean and `git log --oneline -3` must show
   the new merge commit.

**Gate:** any file requiring `SEMANTIC_RECONCILIATION_REQUIRED` must be
resolved and documented (following the existing delta-matrix pattern) before
proceeding to Step 4. Do not defer conflict resolution past this point.

## Step 4 — Targeted regression

Per the test-economy rule: run full regression only if source code changed
in Step 3's merge. If the merge only touched the 6 already-classified
`KEEP_MAIN`/`OUT_OF_SCOPE` files (no ORC-2 file changed), a targeted check is
sufficient:

```powershell
npm run typecheck
npx vitest run
```

If the merge touched any file ORC-2 also depends on (shared config, shared
component, shared route), run the fuller local acceptance suite instead
(same set as Phase 10 of the ORC-2 fast-bridge workstream):

```powershell
npm run typecheck
npx vitest run
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/run-pgtap.ps1
npm run build
npm run build:track-s
npm audit --omit=dev
```

**Gate:** any failure here means STOP. Do not proceed to Step 5 with a red
test suite, regardless of how small the apparent cause.

## Step 5 — Final build

Confirm the production build succeeds cleanly one more time immediately
before any promotion action (build artifacts are not committed, so a stale
prior build result from earlier in the session should not be trusted at this
gate):

```powershell
npm run build
```

**Gate:** build must succeed with no error before proceeding.

## Step 6 — Secret scan

Before touching `main` or any publish path, re-run the same class of check
used throughout this workstream:

```powershell
git diff --check <recorded-merge-base>..HEAD
```

And a targeted grep across any newly changed files for secret-shaped strings
(`sb_secret_`, JWT triples, AKIA keys, PEM private key headers, connection
strings with embedded credentials) — the same pattern class used in every
prior phase of this workstream. No committed `.env*` file, no service-role
key, no database password should appear in any diff.

**Gate:** any positive secret-scan hit is an immediate STOP, not a "redact
and continue."

## Step 7 — Merge/promotion plan (source only — not executed here)

This step describes the plan; it is not carried out by this packet.

1. Confirm with the human operator that `main` is the intended promotion
   target and that this is the moment to do it (H2 authorization, distinct
   from H1 authorization already granted).
2. Push `reconcile/orc2-operational` to a remote branch if not already
   pushed (`git push -u origin reconcile/orc2-operational`) — this is a
   **new branch push**, not a push to `main`, and is a normal, reversible,
   low-risk action.
3. Open a pull/merge request from `reconcile/orc2-operational` into `main`
   using the appropriate CLI (`gh pr create` for GitHub). Title under 70
   characters; description summarizes the ORC-2 convergence (source
   reconciliation + forward-only public DB bridge already applied).
4. Wait for any required CI checks on the PR to pass.
5. **Do not merge automatically.** Merging into `main` on this project has a
   documented consequence per `docs/execution/DECISIONS_LEDGER.md` (DL-008):
   a merge to `main` triggers an automatic Lovable Cloud deploy. Merging
   `main` is therefore functionally equivalent to publishing, and requires
   its own explicit human authorization separate from "the PR looks good."

**Gate:** merging to `main` requires explicit human go-ahead at the moment of
merge, not implied by earlier H1/H2 authorization. This packet stops before
that action.

## Step 8 — Lovable publication gate

Because merge-to-`main` auto-deploys on this project, this step is largely
subsumed by Step 7's merge action — there is no separate manual "Publish"
click documented for this project's current CI/CD wiring. If a separate
manual publish step exists in the Lovable dashboard for this project (not
confirmed by this agent), it would be the actual point of production
traffic cutover and requires the same explicit human go-ahead as the merge.

Before whichever action is the actual cutover point:

1. Confirm the H1-bridged public database state is still intact (spot-check
   2-3 of the H1 postcheck queries again — cheap insurance against any
   maintenance-window side effect during the wait).
2. Confirm no one else has merged or deployed in the interim in a way that
   would conflict with this promotion.

**Gate:** STOP before the actual cutover action (merge or publish, whichever
applies) pending explicit operator confirmation at that exact moment.

## Step 9 — Post-publication smoke

Immediately after the cutover (merge/deploy), run the smoke checklist in
`docs/ORC2_PUBLIC_SMOKE_CHECKLIST.md` against `https://nr1-ia.lovable.app/`
(the canonical public URL — not the historical
`nr1-olga-minhfelicidade.lovable.app`). This is the same class of check as
the H1 backward-compatibility verification, extended to confirm the newly
promoted frontend source actually renders and functions against the
already-bridged backend.

**Gate:** any smoke failure triggers the rollback/recovery decision in Step 10
before any further action (no "fix forward in production" without going
through this decision point first).

## Step 10 — Rollback/recovery decision points

If post-publication smoke fails:

1. **Assess blast radius first.** Is the current public frontend broken for
   all users, or is it a narrow regression in one flow? This determines
   urgency, not the rollback mechanism itself.
2. **Frontend-only issue** (backend/DB is fine, only the newly promoted
   source has a defect): revert the merge commit on `main`
   (`git revert -m 1 <merge-commit>`) and push that revert through the same
   promotion path. This is forward-only (a new commit undoing the change),
   not a history rewrite or force-push.
3. **Backend/DB issue surfaced only now** (a gap the local rehearsal did not
   catch): follow the forward-fix plan in
   `docs/ORC2_PUBLIC_BRIDGE_RUNBOOK.md` — a new, additional forward-only
   migration, never `migration repair`, never a reset, never a rewrite of
   the already-applied bridge files.
4. **Never** attempt a destructive database rollback (no `DROP TABLE`, no
   restoring from backup as a first response) without separate, explicit
   human authorization at that moment — restoring from backup is itself a
   high-risk action with its own blast radius (loses any real interim writes)
   and is outside the scope any packet in this workstream has been
   pre-authorized to perform.
5. Record the incident and resolution in `INCIDENT_RUNBOOK.md` per its
   existing structure.

**Gate:** no rollback/recovery action in this step is pre-authorized for
autonomous execution — each requires the human operator's explicit
confirmation at the time, given the specific failure observed.

## Explicit non-goals of H2

- Does not activate `REAL_WORKER_USE`.
- Does not introduce any real tenant, real response, or real risk data.
- Does not turn `risk_engine` on.
- Does not modify anything already committed via the H1 bridge files.
- Does not touch Track S (`fvpsqsoscxcorrtjbode`) — it remains the golden
  reference only, not a promotion target.
