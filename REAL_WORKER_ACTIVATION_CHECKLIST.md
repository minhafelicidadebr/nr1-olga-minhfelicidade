# Real-worker activation checklist

Status: **BLOCKED — synthetic release candidate only**  
Owner: Release Council with independent security, scientific, privacy, and governance sign-off.

## Absolute holds

- [ ] `LICENSE_STATUS=GOVERNANCE_PENDING` resolved by written external scientific/license approval.
- [ ] Product policy explicitly permits the exact COPSOQ II-Br SHORT wording, scoring, and intended use.
- [ ] Independent scientific review confirms the immutable source lock: `6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97`.
- [ ] Legal/privacy approval covers consent, retention, deletion, worker communications, and incident handling.
- [ ] No unresolved production-reachable high/critical vulnerability; `npm audit --omit=dev` remains zero.
- [ ] Security review signs off tenant isolation, k-anonymity, anti-differencing, raw-response access, and role boundaries.
- [ ] No real-worker rows, production credentials, public deployment, or real-worker feature flag is enabled during rehearsal.

## Technical release evidence

- [ ] Fresh local reset/replay from migration zero; full pgTAP and unit/type/build/lint gates pass.
- [ ] Track S migration ledger reconciled; only the authorized forward migration is applied.
- [ ] Track S read-only postflight and synthetic API/privacy rehearsal pass.
- [ ] Managed backup identifier and restore rehearsal receipt recorded.
- [ ] Incident and rollback operators named; stop/disable path tested.
- [ ] Product-flow matrix is PASS or has an approved exception with owner/date.

## Activation sequence

1. Freeze code, migration, configuration, and evidence hashes.
2. Take/verify backup; record restore point and checksum.
3. Apply only approved forward migration in the authorized environment.
4. Run read-only postflight and synthetic boundary checks.
5. Enable no real-worker flag until independent sign-offs are attached.
6. Shadow observe with synthetic traffic; stop on privacy, tenant, integrity, or governance anomaly.
7. Activate a narrowly scoped pilot only after the Release Council records approval.
