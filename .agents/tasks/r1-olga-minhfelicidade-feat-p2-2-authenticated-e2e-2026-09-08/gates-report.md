# FEAT-002 gates report
Date: 2026-10-05
Branch: `feat/p2-2-authenticated-e2e`
Local `main`: `bdba5ae54337f09a5337233320d255c3221f2c52`
Merge-base with `main`: `bdba5ae54337f09a5337233320d255c3221f2c52`
Source commit tested: `e25413ab73ab6fa324f3c42403229d9f83bfa3c` (`fix: retain owner lifecycle diagnostics`)
Remote/deploy/apply/merge: none
## Review convergence
This is a later iteration. `gates-review.json` and its referenced review document were present at the start. Both confirmed findings were addressed without changing product rules:
1. `diagnostics/initial-failure.json` preserves the first no-retry lifecycle failure as structured diagnostic data, including the exact phase, observed/expected state, command, exit code, and original artifact paths. The previous binary bundle was not recoverable because it had been written below the reused ignored `test-results/` directory. The owner lifecycle test now wraps the whole test in the diagnostic `try/catch`, so failures during creation, transitions, evidence, or effectiveness are attached before `page.reload()` as well as reload failures. The three final no-retry passes are retained under `diagnostics/reload-diagnosis-final-1/`, `diagnostics/reload-diagnosis-final-2/`, and `diagnostics/reload-diagnosis-final-3/`.
2. The workflow's broad `npm run lint` command was executed once and is now recorded below instead of being omitted. It remains red on the documented repository-wide baseline (250 pre-existing problems, 210 errors and 40 warnings), so the local `verify` equivalent is not all-green. Targeted ESLint for the changed lifecycle test is green. No unrelated repository lint debt was changed. No remote CI run was started because this step is explicitly forbidden to push or open/modify remote CI state; the report records the exact local baseline that must be resolved or accepted before merge.
The existing `can_write_gro_actions` probe, RLS, keyset pagination, evidence fail-closed behavior, and corrective-loop rules remain unchanged.
## Final gates
The final source gate run used commit `e25413ab73ab6fa324f3c42403229d9f83bfa3c` on the local Supabase stack. Exit status `0` means pass. The first pgTAP run and the first unqualified types check were environment/setup attempts and are listed under non-final attempts; the clean reruns are the final evidence.
| Gate                      | Exact command                                                                                                                                             | Exit | Result                                                                                                                       |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ---: | ---------------------------------------------------------------------------------------------------------------------------- |
| TypeScript                | `npm run typecheck`                                                                                                                                       |    0 | PASS                                                                                                                         |
| Workflow lint baseline    | `npm run lint`                                                                                                                                            |    1 | KNOWN BASELINE; `eslint .` reported 250 problems: 210 errors and 40 warnings, all repository-wide debt outside this scope.   |
| Unit/integration          | `npm run test`                                                                                                                                            |    0 | PASS; 29 test files, 382 tests passed                                                                                        |
| Build                     | `$env:NODE_OPTIONS='--max-old-space-size=6144'; npm run build`                                                                                            |    0 | PASS; existing route/deprecation/Cloudflare warnings only                                                                    |
| Database                  | `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/run-pgtap.ps1` after local reset                                                             |    0 | PASS; 35 files, plan=849, ran=849, not_ok=0, err=0, `RESULT=PASS`                                                            |
| API smoke Wave A          | `node scripts/smoke-wave-a.mjs`                                                                                                                           |    0 | PASS; pass=28, fail=0                                                                                                        |
| AI rate-limit concurrency | `node scripts/smoke-ai-rate-limit-concurrency.mjs`                                                                                                        |    0 | PASS; pass=7, fail=0                                                                                                         |
| GRO action journey        | `node scripts/smoke-gro-actions-journey.mjs`                                                                                                              |    0 | PASS; pass=53, fail=0, `GRO_ACTIONS_JOURNEY=PASS`; includes 1,001 evidence rows and later-page failure/completeness behavior |
| Types drift               | `npx --yes --package supabase@2.115.0 -- npm run types:check`                                                                                             |    0 | PASS; `types-drift: OK`                                                                                                      |
| Owner reload diagnosis 1  | `npm run test:e2e -- e2e/authenticated/actions-lifecycle.owner.spec.ts --project=owner-desktop --retries=0 --output=diagnostics/reload-diagnosis-final-1` |    0 | PASS; 1 test passed                                                                                                          |
| Owner reload diagnosis 2  | same command with `--output=diagnostics/reload-diagnosis-final-2`                                                                                         |    0 | PASS; 1 test passed                                                                                                          |
| Owner reload diagnosis 3  | same command with `--output=diagnostics/reload-diagnosis-final-3`                                                                                         |    0 | PASS; 1 test passed                                                                                                          |
| Full Playwright           | `npx playwright test --retries=0`                                                                                                                         |    0 | PASS; 25 tests passed, 1 worker, no retries                                                                                  |
The authenticated runs used `VITE_SUPABASE_URL=http://127.0.0.1:54321`, the local publishable key, real GoTrue sessions, local storage, local PostgREST, and RLS. The local database was reset and the governed viewer seed was applied before the diagnosis runs and again before the full suite, matching the CI job's local preparation.
## Targeted validation
- `npx prettier --check e2e/authenticated/actions-lifecycle.owner.spec.ts diagnostics/initial-failure.json diagnostics/initial-failure.md`: exit 0.
- `npx eslint e2e/authenticated/actions-lifecycle.owner.spec.ts`: exit 0.
- `git diff --check`: exit 0.
- The broad lint result above is intentionally not fixed here; it is pre-existing repository-wide debt and not part of FEAT-002.
## Browser evidence
- Viewer/isolation: the full 25/25 run waits for known Aurora actions in both Aurora cycles and the Horizonte fixture before asserting foreign absence; no missing-card conditional skip is used.
- Capability cache failure: the owner capability scenario verifies that a failed refetch makes creation, transitions, evidence, and effectiveness unavailable even when `true` remains cached; loading/error is not rendered as confirmed viewer denial.
- PDF: the owner document scenario generates and downloads the persisted PDF through the UI and checks selected-cycle actions are present while the other Aurora cycle, Horizonte cycle/action, and Horizonte organization are absent. Local artifact: `test-results/authenticated-documents-an-31656--governed-update-everywhere-owner-desktop/aurora-plano-acao.pdf`.
- Propagation: the known overdue/evidenced action is changed through the UI and the same browser test observes dashboard attention cleared, the known bell notice removed, cockpit status updated to `Implementada`, and the evidence metric remaining ready.
- Desktop/mobile: the complete run includes owner, manager, viewer, isolation, capability, documents, and mobile navigation projects with no horizontal overflow assertion failure.
## Owner reload diagnosis and retained artifacts
The required no-retry lifecycle executions were independent and all passed:
```text
PRESERVED_RELOAD_EXITS=0,0,0
```
Each final directory contains the pass screenshot and attached copy:
- `diagnostics/reload-diagnosis-final-1/authenticated-actions-life-6d0bb-ses-persists-and-propagates-owner-desktop/owner-reload-pass.png`
- `diagnostics/reload-diagnosis-final-1/authenticated-actions-life-6d0bb-ses-persists-and-propagates-owner-desktop/attachments/owner-reload-pass-fa41bcc80f47cbcfa94b0106e1aa9a711e10ceb8.png`
- `diagnostics/reload-diagnosis-final-2/authenticated-actions-life-6d0bb-ses-persists-and-propagates-owner-desktop/owner-reload-pass.png`
- `diagnostics/reload-diagnosis-final-2/authenticated-actions-life-6d0bb-ses-persists-and-propagates-owner-desktop/attachments/owner-reload-pass-8886b219e345ee234ab8490770101c653075dc84.png`
- `diagnostics/reload-diagnosis-final-3/authenticated-actions-life-6d0bb-ses-persists-and-propagates-owner-desktop/owner-reload-pass.png`
- `diagnostics/reload-diagnosis-final-3/authenticated-actions-life-6d0bb-ses-persists-and-propagates-owner-desktop/attachments/owner-reload-pass-fa4c46cb6826a135dd44d7e3b401bb22eb04d688.png`
- `diagnostics/initial-failure.json` — structured record of the original pre-reload failure and unavailable binary paths.
- `playwright-report/index.html` — report from the final 25/25 suite.
The first two final diagnosis commands passed. A separate attempted third invocation from the homonymous sibling checkout exited `1` with npm `ENOENT` before Playwright started; it is not counted as a lifecycle outcome. The corrected third invocation above is the required third run and passed. The earlier textual finding remains at `diagnostics/initial-failure.md`.
## Non-final exit codes and causes
1. `npm run lint`: exit `1`, 250 problems (210 errors, 40 warnings). This is the known repository-wide lint baseline; targeted lint for the changed test is green and no unrelated lint debt was modified.
2. First pgTAP invocation before local reset: exit `1`, four fixture assertions failed in database tests 14–16 because earlier local smoke/E2E data remained. The CI workflow resets the local database before this gate. After `npx --yes supabase@2.115.0 db reset --local`, the same pgTAP command passed 849/849; no SQL was changed in response.
3. First bare `npm run types:check`: exit `1`, Windows could not resolve the `supabase` CLI. The final script was run with the pinned local CLI exposed through `npx --yes --package supabase@2.115.0 -- ...` and passed; no wrapper was committed.
4. A third lifecycle command issued from the homonymous outer checkout: exit `1`, npm `ENOENT` for `package.json`; Playwright did not start. The corrected command from the actual checkout passed as diagnosis 3.
5. The preparation reset immediately before the full suite returned tool exit `-1` without output while the local database container was restarting. `supabase status` became healthy, the viewer seed was applied explicitly, and the full no-retry suite then passed 25/25. No test result was attributed to the interrupted preparation call.
No remote database, deployment, merge, push, real users, real data, or remote SQL apply was used.
