# Incident runbook — ORC-1

Status: synthetic-only operating procedure. This is not authorization for real-worker use.

## Severity and first response

1. **S0 privacy/tenant/integrity/governance**: stop workflows immediately, disable collection and exports, preserve evidence, notify security/privacy owner.
2. **S1 availability or data-integrity degradation**: keep flags off, stop affected mutation paths, capture correlation IDs and sanitized error codes.
3. **S2 isolated UI defect**: contain the route, record reproduction, and keep the synthetic boundary unchanged.

Never place answers, tokens, emails, worker identifiers, tenant payloads, or raw request bodies in tickets or logs.

## Containment

- Confirm `risk_engine=false`, `synthetic_only`, and no real-worker rows.
- Revoke affected sessions/invitations and freeze exports if isolation or privacy is suspected.
- Do not run destructive SQL, migration repair, remote reset, or broad process kills.
- Preserve migration version, deployment/build hash, sanitized error taxonomy code, timestamps, and audit-chain verification output.

## Investigation and recovery

- Classify: authorization/tenant isolation, privacy/differencing, availability, integrity, or governance.
- Compare against the last known-good local replay and Track S postflight evidence.
- Require independent review for privacy, integrity, scientific, license, or governance incidents.
- Fix forward with a reviewed code/configuration/migration change; rerun targeted and full gates.
- Reopen only with named approver, evidence links, and explicit scope.

## Closure record

Record impact, containment time, affected synthetic fixtures, evidence hashes, root cause, corrective action, regression results, owner, approver, and follow-up due date.
