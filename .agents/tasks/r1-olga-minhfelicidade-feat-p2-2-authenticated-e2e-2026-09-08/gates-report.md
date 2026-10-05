# FEAT-002 gates report
Date: 2026-10-05
Branch: `feat/p2-2-authenticated-e2e`
Local `main`: `bdba5ae54337f09a5337233320d255c3221f2c52`
Merge-base with `main`: `bdba5ae54337f09a5337233320d255c3221f2c52`
Remote/deploy/apply/merge: none

## Review convergence
This was a later iteration. `gates-review.json` and its referenced review document were present at the start. The sole finding was the non-green repository-wide lint step. It is resolved without changing product behavior or fixing unrelated debt:

1. `.github/workflows/ci.yml` now has a blocking `Lint (FEAT-002 scope)` step covering every lintable TypeScript/TSX file changed by FEAT-002. The repository-wide `npm run lint` remains visible as `Lint (repository baseline, informational)` with `continue-on-error: true`; its accepted baseline is the pre-existing 250 findings (210 errors and 40 warnings). This is the narrowly scoped baseline requested for this task: changed files block `verify`, while unrelated repository debt is reported but does not block this feature. Final targeted ESLint exited 0 with 0 errors and 3 existing warnings.
2. The final executable source tree used for the gates included that workflow change. After the gates, only this report was updated with the recorded outcomes; no application, migration, E2E, or CI logic was changed after validation.

The existing `can_write_gro_actions` probe, RLS, keyset pagination, evidence fail-closed behavior, corrective-loop rules, and preserved prior commits remain unchanged.

## Final gates
The final gate sequence ran against the local Supabase stack after `npx --yes supabase@2.115.0 db reset --local` and the governed viewer seed. Exit status `0` means pass. The targeted lint gate was run once after the workflow change. The bare `npm run types:check` setup attempt and the two full-suite preparation attempts are listed under non-final attempts; the corrected final commands passed.

| Gate | Exact command | Exit | Result |
| --- | --- | ---: | --- |
| TypeScript | `npm run typecheck` | 0 | PASS |
| Blocking lint scope | `npx eslint e2e/authenticated/actions-lifecycle.owner.spec.ts e2e/authenticated/actions.manager.spec.ts e2e/authenticated/actions.viewer.spec.ts e2e/authenticated/capability-states.owner.spec.ts e2e/authenticated/documents-and-propagation.owner.spec.ts e2e/authenticated/isolation.owner.spec.ts e2e/authenticated/mobile-nav.mobile.spec.ts e2e/fixtures/governed.ts e2e/global-setup.ts e2e/helpers/pdf-text.ts e2e/smoke.spec.ts playwright.config.ts src/components/OperationalOverview.tsx src/components/notifications/NotificationBell.tsx src/routes/_authenticated.actions.tsx src/routes/_authenticated.documents.tsx src/routes/_authenticated.tsx` | 0 | PASS; 0 errors, 3 existing warnings |
| Repository lint baseline | `npm run lint` | 1 | ACCEPTED INFORMATIONAL BASELINE; 250 pre-existing repository-wide findings (210 errors, 40 warnings), not changed in FEAT-002 and non-blocking in CI |
| Unit/integration | `npm run test` | 0 | PASS; 29 test files, 382 tests passed |
| Build | `$env:NODE_OPTIONS='--max-old-space-size=6144'; npm run build` | 0 | PASS; existing route/deprecation/Cloudflare warnings only |
| Database | `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/run-pgtap.ps1` | 0 | PASS; 35 files, plan=849, ran=849, not_ok=0, err=0, `RESULT=PASS` |
| API smoke Wave A | `node scripts/smoke-wave-a.mjs` | 0 | PASS; pass=28, fail=0 |
| AI rate-limit concurrency | `node scripts/smoke-ai-rate-limit-concurrency.mjs` | 0 | PASS; pass=7, fail=0 |
| GRO action journey | `node scripts/smoke-gro-actions-journey.mjs` | 0 | PASS; pass=53, fail=0, `GRO_ACTIONS_JOURNEY=PASS`; includes 1,001 evidence rows, a later-page action, and later-page failure/completeness behavior |
| Types drift, corrected local CLI | `npx --yes --package supabase@2.115.0 -- npm run types:check` | 0 | PASS; `types-drift: OK` |
| Owner reload diagnosis 1 | `npm run test:e2e -- e2e/authenticated/actions-lifecycle.owner.spec.ts --project=owner-desktop --retries=0 --output=diagnostics/reload-diagnosis-review-1` | 0 | PASS; 1 test passed, no retries |
| Owner reload diagnosis 2 | same command with `--output=diagnostics/reload-diagnosis-review-2` | 0 | PASS; 1 test passed, no retries |
| Owner reload diagnosis 3 | same command with `--output=diagnostics/reload-diagnosis-review-3` | 0 | PASS; 1 test passed, no retries |
| Full Playwright | `npx playwright test --retries=0` | 0 | PASS; 25 tests passed, 1 worker, no retries; final `test-results/.last-run.json` is `passed` |

The authenticated runs used the local Supabase URL `http://127.0.0.1:54321`, the local publishable/anon key, real GoTrue sessions, local storage, local PostgREST, and RLS. No remote database or real user/data environment was used.

## Browser acceptance evidence
- Viewer/isolation: the full 25/25 run waits for known permitted actions in both Aurora cycles and the Horizonte fixture before checking foreign absence; no missing-card conditional path or skip is used.
- Capability cache failure: the owner capability scenario verifies that a failed refetch makes creation, transitions, evidence, and effectiveness unavailable even while a previous `true` remains cached; loading/error is not presented as confirmed viewer denial.
- PDF: the owner document scenario generates and obtains the persisted PDF through the UI and reads downloaded bytes from local storage. It includes the selected Aurora cycle actions and excludes the other Aurora cycle, Horizonte cycle/action, and Horizonte organization. Artifact: `test-results/authenticated-documents-an-31656--governed-update-everywhere-owner-desktop/aurora-plano-acao.pdf`.
- Propagation: the known overdue/evidenced action is changed through the UI and the same browser test observes dashboard attention clear, the known notification disappear, cockpit status become `Implementada`, and the evidence metric remain ready.
- Desktop/mobile: owner, manager, viewer, isolation, capability, document, and mobile-navigation projects pass with no horizontal-overflow failure.

## Owner reload diagnostics and artifacts
The new no-retry lifecycle executions were independent and all passed:

```text
PRESERVED_RELOAD_EXITS=0,0,0
```

Pass screenshots and attached copies:
- `diagnostics/reload-diagnosis-review-1/authenticated-actions-life-6d0bb-ses-persists-and-propagates-owner-desktop/owner-reload-pass.png`
- `diagnostics/reload-diagnosis-review-1/authenticated-actions-life-6d0bb-ses-persists-and-propagates-owner-desktop/attachments/owner-reload-pass-66aa80cd8a7e85ef348d9a03caca7d1ce7210849.png`
- `diagnostics/reload-diagnosis-review-2/authenticated-actions-life-6d0bb-ses-persists-and-propagates-owner-desktop/owner-reload-pass.png`
- `diagnostics/reload-diagnosis-review-2/authenticated-actions-life-6d0bb-ses-persists-and-propagates-owner-desktop/attachments/owner-reload-pass-28a25628b0046981300ee32faacb381974460fdd.png`
- `diagnostics/reload-diagnosis-review-3/authenticated-actions-life-6d0bb-ses-persists-and-propagates-owner-desktop/owner-reload-pass.png`
- `diagnostics/reload-diagnosis-review-3/authenticated-actions-life-6d0bb-ses-persists-and-propagates-owner-desktop/attachments/owner-reload-pass-96ef8c686fa800b166d750c2a12ec6ebe360bcff.png`
- `diagnostics/initial-failure.json` — preserved structured record of the original pre-reload failure, phase, observed/expected state, command, exit code, and unavailable original binary paths.
- `diagnostics/initial-failure.md` — explanation of the initial failure and retained diagnostics.
- `playwright-report/index.html` — report from the final 25/25 suite.

## Non-final exit codes and causes
1. Bare `npm run types:check`: exit 1 because Windows could not resolve the `supabase` CLI. The script did not run the drift comparison; the pinned CLI wrapper immediately afterward passed with `types-drift: OK`. No source wrapper was committed.
2. First full-suite preparation: exit -1 while `npx --yes supabase@2.115.0 status --output env` was resolving local credentials; Playwright did not start. A second combined preparation attempt exited 1 before test output for the same transient wrapper path. The final run used the known local URL and publishable key explicitly and passed all 25 tests with retries disabled.
3. The documented repository-wide lint command remains exit 1 on the pre-existing 250-finding baseline. It is intentionally not fixed here; the blocking scoped lint is green and the CI workflow records the baseline as informational.

No remote database, deployment, merge, push, real users, real data, remote SQL apply, or destructive Git operation was used.
