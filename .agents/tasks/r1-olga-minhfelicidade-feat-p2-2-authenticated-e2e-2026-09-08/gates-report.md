# FEAT-002 gates report

Date: 2026-10-05  
Branch: `feat/p2-2-authenticated-e2e`  
Final implementation commit: `7895013ac90f0608bc279581d4540a80fb556ca5`  
Remote/deploy/apply/merge: none

## Scope and convergence

`gates-review.json` was absent at start, so this was the first iteration. The final change keeps the existing `can_write_gro_actions` probe, RLS, keyset pagination, and corrective-loop rules. It adds deterministic Aurora/Horizonte browser fixtures, real PDF download/content assertions, capability/error coverage, the documents ACL convergence, and reload diagnostics. The broad repository lint gate was intentionally not run: it is known-red on approximately 250 pre-existing findings outside this scope.

## Final gates

All commands below ran against the local Supabase stack. Exit status `0` means pass.

| Gate | Exact command | Exit | Result |
|---|---|---:|---|
| TypeScript | `npm run typecheck` | 0 | PASS |
| Unit/integration | `npm run test` | 0 | 29 test files, 382 tests passed |
| Build | `$env:NODE_OPTIONS='--max-old-space-size=6144'; npm run build` | 0 | PASS; only existing route/deprecation/Cloudflare warnings |
| Database | `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/run-pgtap.ps1` | 0 | PASS; 35 files, plan=849, ran=849, not_ok=0, err=0, `RESULT=PASS` |
| API smoke Wave A | `node scripts/smoke-wave-a.mjs` | 0 | PASS; pass=28, fail=0 |
| AI rate-limit concurrency | `node scripts/smoke-ai-rate-limit-concurrency.mjs` | 0 | PASS; pass=7, fail=0 |
| GRO action journey | `node scripts/smoke-gro-actions-journey.mjs` | 0 | PASS; pass=53, fail=0, `GRO_ACTIONS_JOURNEY=PASS`; includes 1,001 evidence rows and later-page completeness/failure behavior |
| Types drift | `npm run types:check` with the local pinned CLI temporarily prepended to `PATH` | 0 | PASS; `types-drift: OK` |
| Full browser gate | `npx playwright test --retries=0` | 0 | PASS; 25 tests passed, 1 worker, approximately 2.9 minutes |

The full browser gate ran once after the final reset/seed. Its HTML report is at `playwright-report/index.html`; the real downloaded PDF artifact is at `test-results/authenticated-documents-an-31656--governed-update-everywhere-owner-desktop/aurora-plano-acao.pdf` (attached copy under that directory's `attachments/`).

## Targeted checks and evidence

- `npx vitest run src/lib/gro/actions.test.ts src/lib/pdf-builder.server.test.ts`: exit 0, 51/51 tests. The PDF byte tests include actions 31/16 beyond the former 30/15 limits.
- Targeted ESLint on all changed TS/TSX/E2E files: exit 0. Three warnings remain in pre-existing code (`NotificationBell.tsx` existing `any`; documents hook dependency and existing `any`); no new error. `git diff --check`: exit 0.
- Targeted RLS/capability/PDF E2E: 14/14 passed with retries 0, including desktop/mobile viewer, manager, isolation, capability failure/cache, PDF storage download and cross-surface propagation.
- Browser PDF proof: selected Aurora cycle content is present; second Aurora cycle and Horizonte cycle/action/organization content are absent. The persisted PDF is obtained through the UI from local storage, not from a list-only assertion.
- Cross-surface proof: the known overdue/evidenced action transitions through the real UI; dashboard changes from attention to on-time, the known bell notice disappears from the notification popover, cockpit status becomes Implementada, and the evidence metric remains `ready`.
- Capability proof: loading/error/refetch failure renders unverified/error, not confirmed viewer denial; creation, transition, evidence, and effectiveness controls are absent after a previously true probe fails.
- Viewer/isolation proof: known Aurora actions in two Aurora cycles are asserted before foreign Horizonte absence; viewer evidence is restricted rather than falsely reported absent; no conditional card skips are used.

## Owner reload diagnosis

The corrected lifecycle command was run three independent times with retries disabled, with distinct output directories and pass diagnostics:

```text
npm run test:e2e -- e2e/authenticated/actions-lifecycle.owner.spec.ts --project=owner-desktop --retries=0 --output=diagnostics/reload-diagnosis-1
npm run test:e2e -- e2e/authenticated/actions-lifecycle.owner.spec.ts --project=owner-desktop --retries=0 --output=diagnostics/reload-diagnosis-2
npm run test:e2e -- e2e/authenticated/actions-lifecycle.owner.spec.ts --project=owner-desktop --retries=0 --output=diagnostics/reload-diagnosis-3
```

Results: `PRESERVED_RELOAD_EXITS=0,0,0`; each run had 1 passed test. Each directory contains `authenticated-actions-life-6d0bb-ses-persists-and-propagates-owner-desktop/owner-reload-pass.png` plus the attached pass screenshot. The test attaches URL, reload response status, console warnings/errors, page errors, failed requests, relevant responses, title, and screenshot on pass/failure. The initial pre-fix failure finding is preserved textually at `diagnostics/initial-failure.md`, with the original Playwright screenshot/video/trace/error-context paths recorded there.

## Non-final exit codes and causes

These were discovery/setup attempts, not final-gate failures:

1. `npx playwright test ... --project=owner-desktop --retries=0` run three times from the homonymous sibling checkout: exit `1` each. Cause: transient npx Playwright had no configured projects (`Project(s) "owner-desktop" not found`). Re-run from the actual checkout with the pinned local Playwright passed.
2. First corrected lifecycle diagnosis: exits `1,0,0`. Cause of run 1 was an intermittent effectiveness transition assertion before reload; the diagnostics instrumentation and fixture idempotence were completed, and the required retained rerun is `0,0,0`.
3. Initial full Playwright run before convergence: exit `1`, 24 tests with 3 demonstrated failures (stale public smoke expectation, cache/refetch test navigation assumption, and an incorrect same-org cycle exclusion). These were corrected without changing product isolation rules; the final full run is 25/25.
4. First browser PDF attempt: exit `1`, UI reported `permission denied for table documents`. The clean local ACL was `authenticated SELECT/INSERT/UPDATE/DELETE = f/f/f/f`; migration `20261005100000_fix_documents_missing_authenticated_grant.sql` now converges it to `t/t/f/f`, with focused pgTAP coverage.
5. First `powershell ... run-pgtap.ps1`: exit `1`, because the new focused test omitted `CREATE EXTENSION IF NOT EXISTS pgtap` in its isolated transaction. The corrected final pgTAP gate is `0`, 849/849.
6. First `node scripts/smoke-wave-a.mjs`: exit `1`, from the homonymous sibling checkout; Node reported `MODULE_NOT_FOUND` for `scripts/smoke-wave-a.mjs`. The exact command from the actual checkout passed with exit `0` and 28/0.
7. First `npm run types:check`: exit `2`, because Windows could not resolve the `supabase` executable (`'supabase' não é reconhecido...`). The final exact types command passed with exit `0` after a temporary PATH wrapper invoking pinned `supabase@2.115.0`; the wrapper was removed and no wrapper was committed.
8. A preservation loop launched from the wrong sibling produced project-not-found exits `1,1,1`; a later loop launched with the project-local npm script produced the retained required `0,0,0`. A later direct-binary attempt returned command-not-found due the same path spelling issue; none of these changed source or the final gate result.

No remote database, deployment, merge, push, real users, real data, or remote SQL apply was used.
