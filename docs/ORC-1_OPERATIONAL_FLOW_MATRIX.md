# ORC-1 zero-console operational flow matrix

Date: 2026-09-03  
Boundary: synthetic-only; `risk_engine=false`; COPSOQ wording/source lock is immutable.

## Status vocabulary

- **PASS**: an authenticated user can complete the path from the product UI and the server/DB gate is verified.
- **PARTIAL**: the domain contract exists, but the UI has a material limitation or lacks an end-to-end proof.
- **BLOCKED**: intentionally unavailable under synthetic/governance policy.

| Capability | Role | UI entry point | API/RPC | Server validation / DB state | Audit event | Error state | E2E coverage | Status |
|---|---|---|---|---|---|---|---|---|
| Organization creation/configuration | SST owner | `/signup/sst`, `/company` | `create_sst_organization`; authenticated PostgREST updates | Auth session, CNPJ/UI validation, owner role, organization/profile rows; RLS limits updates | signup/org function chain; configuration audit is partial | Inline signup errors; generic save errors | Local O-XL owner login; signup not browser-E2E | PASS synthetic / audit follow-up |
| Units and scope | owner/admin/manager | `/company`, `/readiness` | PostgREST `units` | Tenant RLS and manager role; headcount/activity fields | No consistent unit CRUD audit event | Mutation error text; no normalized taxonomy on all paths | Local rehearsal creates cycle; unit UI not E2E | PARTIAL: add unit audit event |
| Users and roles | owner/admin; invitee | `/company` membership panel; `/accept-invite` | `create_membership_invite`, `list_membership_invites`, `accept_membership_invite` | Named email, fixed role, expiry 1–30d, single use, email match, RPC-only role binding | RPC path and membership operations are auditable; UI now lists pending invites and copies acceptance links | Generic creation/acceptance errors; mismatch/expired/duplicate/invalid token are mapped safely | Acceptance route exists; full create→accept browser rehearsal remains follow-up | PASS synthetic / E2E follow-up |
| Cycle lifecycle | owner/admin/manager | `/cycles` | PostgREST `cycles` | Synthetic flag forces canonical SHORT; RLS manager write; status/open-close checks | archive/reopen/delete events | Inline create error; archive/delete confirmation | Local O-XL API rehearsal covers create/close/reopen | PASS synthetic |
| Invitations / QR / code | owner/admin/manager | `/cycles` → **Gerar convite**; `/signup/collaborator` | PostgREST `invitations`; `invitation_lookup` | Tenant RLS, random token, max uses, expiry, public RPC exposes minimal lookup | `invitation.created` plus cycle events | Generic invitation generation error; expired/exhausted UI messages | API rehearsal covers active/expired invite; UI generation needs E2E | PASS path / E2E follow-up; QR intentionally unavailable |
| Respondent consent + 40-item SHORT | anonymous respondent | `/respond/$token` | `invitation_lookup`, `submit_canonical_response` | Manifest binding, exactly 40 keys, consent/privacy versions, no imputation, idempotency, rate limit | submission/audit chain in DB | Safe generic error; no answer/token exposure | Remote COPSOQ 22/22; local O-XL 49/49 | PASS synthetic |

## Remaining operational capabilities

| Capability | Role | UI entry point | API/RPC | Server validation / DB state | Audit event | Error state | E2E coverage | Status |
|---|---|---|---|---|---|---|---|---|
| Canonical scoring and signal release | SST/manager | `/risk`, `/cockpit`, `/executive` | `freeze_canonical_cycle_signals`; protected `psychosocial_signals` reads | Exact canonical version binding, 40 required answers, source-coded dimensions 1–19, occurrence-only dimensions 20–23, closed cycle, k ≥ 5, immutable aggregate hash; no imputation or automatic GRO conversion | Freeze/audit chain in migration 42/43 | Generic freeze failure; no raw responses or answer payloads | Local rehearsal 49/49; remote COPSOQ E2E 22/22 | PASS synthetic |
| SST/psychology contextual review | SST/qualified reviewer | `/risk-review` | `start_gro_review`; `transition_gro_review` | Versioned workflow `draft → context_required → technical_review → approved`; required context/evidence, human probability/severity/classification, qualified reviewer, rationale, stale-version rejection | Version transitions are chained and versioned | Server rejects missing context, unqualified approval, stale version, or invalid transition | Local rehearsal covers tenant denial, context, stale version, and qualified approval | PASS synthetic |
| RH/manager action plan | Manager/SST | `/actions` | `create_gro_action`; `transition_gro_action`; `add_gro_action_evidence`; `review_gro_action_effectiveness`; `plan_gro_reassessment` | Only approved human review can create an action; implementation requires evidence; closure requires effective review; ineffective result keeps corrective loop open | Action/evidence/effectiveness transitions are auditable | Generic mutation errors; server blocks evidence/closure preconditions | Local rehearsal covers action, stale version, evidence, effectiveness, closure, reassessment, and lineage | PASS synthetic |
| Executive dashboard | Manager/viewer | `/dashboard`, `/cockpit`, `/executive` | Read-only queries plus `operational_health` | RLS tenant scope; only frozen aggregate signals, review versions, governed actions, and lineage; `risk_engine=false`; no raw response or automatic risk query | Health, event hashes, and signal-to-effectiveness lineage are available; no raw response payload | Query errors render bounded status panels; no payload disclosure | Local rehearsal verifies health, lineage, zero risk scores, and tenant isolation | PASS synthetic |
| Audit and governance | SST/owner/release council | `/audit` plus operational pages | `listAuditEvents`, `verifyAuditChain`, read-only `gro_evidence_lineage`, `operational_health` | Hash-chain audit, fixed search paths, RPC-only sensitive mutation, RLS/ACL, canonical source lock, synthetic-only gates | Audit events and signal-to-effectiveness lineage are browsable with hashes and status; no raw response payload | Query errors render bounded status panel; no payload disclosure | Local pgTAP 493/493; postflight and rehearsal evidence; dedicated viewer now available | PASS synthetic / real-worker governance follow-up |
| Limitations and follow-up tasks | Release council | This matrix and activation checklist | N/A | Real-worker/public/commercial use remains blocked by governance/license, privacy/legal, security, and backup/restore sign-offs; route-level role gating is UX-only and DB/RLS is the security boundary | Release evidence must link each exception to owner/date | Block activation rather than silently degrade | No real-worker data or public deployment permitted | BLOCKED by policy |

## Follow-up register

1. Keep the audit viewer and route-level persona guards covered by browser E2E before any real-worker gate.
2. Keep QR/logo generation disabled until their privacy, branding, and delivery contracts are implemented and tested.
3. Keep spreadsheet import unavailable until a validated schema, provenance, idempotency, and tenant/isolation path exists.
4. Migration 43 has been promoted to Track S and passed read-only postflight plus the remote synthetic O-XL rehearsal; preserve this evidence and rerun it after any forward correction.
5. Do not enable real-worker flags, public deployment, commercial operation, automatic legal conclusions, automatic laudos, or professional signatures under ORC-1.
