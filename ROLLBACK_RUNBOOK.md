# Rollback runbook — ORC-1

Database policy: forward-only. Historical migrations are immutable; rollback never means remote reset, migration repair, or destructive data surgery.

## Application rollback

1. Stop the affected synthetic workflow and disable the relevant feature path.
2. Keep `risk_engine=false`, `synthetic_only`, and all real-worker/public/commercial flags off.
3. Revert the application artifact to the last approved feature-branch build only after confirming its migration compatibility.
4. Invalidate caches/session tokens only when required by the incident class.
5. Run health, ACL/RLS, tenant, canonical-source-lock, and zero-real-data checks.

## Database correction

1. Identify the exact invariant failure and capture read-only evidence.
2. Restore the latest authorized backup only into an isolated rehearsal database first.
3. Write and review a corrective forward migration; do not edit an applied migration.
4. Replay from zero, run all pgTAP assertions, unit/type/lint/build gates, and the synthetic O-XL rehearsal.
5. Apply the forward correction to Track S only through the approved direct database strategy, after human authorization.
6. Run Track S postflight and synthetic negative/privacy rehearsals.

## Restore decision

A managed restore is permitted only for a declared integrity/privacy incident with Release Council approval, verified backup receipt, and a documented data-loss window. No real-worker or public restore is authorized by this runbook.

## Exit criteria

- Root cause and blast radius recorded.
- Corrective migration/build hashes recorded.
- `risk_engine=false` and zero real-worker rows verified.
- Full release evidence regenerated.
- Independent security/privacy review and explicit reopening approval attached.
