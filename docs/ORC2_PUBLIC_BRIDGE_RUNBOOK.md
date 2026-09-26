# ORC-2 Public Bridge Runbook

Status: **PREPARED, NOT EXECUTED.** This document is the execution packet for
applying the forward-only ORC-2 bridge to the current Lovable Cloud public
project. No command in this runbook has been run against the public project.
Human Gate H1 authorization is required before any step below is executed.

## PUBLIC_SCHEMA_FINGERPRINT

Full detail: `docs/ORC2_PUBLIC_SCHEMA_FINGERPRINT.md` (captured 2026-09-15,
read-only, publishable key only). Summary:

```
PUBLIC_PROJECT_REF=taoxjkinvloceuoqewci
PUBLIC_LEGACY_JWT_KEYS_DISABLED=true
PUBLIC_CANONICAL_RESPONSE_SUBMISSIONS_TABLE_EXISTS=false
PUBLIC_INSTRUMENT_SECTIONS_TABLE_EXISTS=false
PUBLIC_INSTRUMENT_VERSIONS_HAS_COLUMN_INSTRUMENT=false
PUBLIC_INSTRUMENT_VERSIONS_HAS_COLUMN_MANIFEST_KEY=false
PUBLIC_ANON_RPC_ALLOWLIST_REACHABLE={invitation_lookup, submit_response, submit_lead, find_org_by_invite_code}
PUBLIC_ACL_ANON_TABLE_GRANTS=UNKNOWN_READONLY_LIMIT
PUBLIC_RLS_POLICY_DEFINITIONS=UNKNOWN_READONLY_LIMIT
PUBLIC_SECDEF_FUNCTION_LIST=UNKNOWN_READONLY_LIMIT
PUBLIC_SEARCH_PATH_HARDENING=UNKNOWN_READONLY_LIMIT
PUBLIC_RISK_ENGINE_STATE=UNKNOWN_READONLY_LIMIT
```

The bridge is designed to be safe under this uncertainty: every statement is
idempotent (`to_regclass`/`to_regprocedure` guards, `IF NOT EXISTS`,
`CREATE OR REPLACE`, declarative `REVOKE`/`GRANT`), so it corrects the gap
where one exists and is a no-op where the target state is already present.

## BRIDGE_FILES

| # | File | SHA-256 |
|---|---|---|
| 1 | `supabase/migrations/20260915120000_orc2_bridge_01_security.sql` | `7e7520c9206730dc55eb158f520b625a60150528a4b28f88159b76d50d5984f7` |
| 2 | `supabase/migrations/20260915130000_orc2_bridge_02_copsoq.sql` | `bcf56c531ea619d93467672b2e7bfb190847c0bf35798e0200162aa4f5b54d20` |
| 3 | `supabase/migrations/20260915140000_orc2_bridge_03_gro_operational.sql` | `fd6f58af259445fe2596a210de28dbf9ae661c162e58a7de5e33510119b2df75` |

Hashes computed with `Get-FileHash -Algorithm SHA256` over the files as
committed at `4a95df8`. Recompute and compare before executing to detect any
drift between this runbook and the actual file content:

```powershell
Get-FileHash -Algorithm SHA256 `
  supabase\migrations\20260915120000_orc2_bridge_01_security.sql, `
  supabase\migrations\20260915130000_orc2_bridge_02_copsoq.sql, `
  supabase\migrations\20260915140000_orc2_bridge_03_gro_operational.sql
```

Apply strictly in numeric order (01 → 02 → 03); 02 depends on 01's function
grants, 03 depends on 02's `canonical_response_submissions` table and
`copsoq_br_short_cycle_aggregate` function.

## EXPECTED_SCHEMA_BEFORE

Per the live fingerprint: `canonical_response_submissions` and
`instrument_sections` absent (404 `PGRST205`); `instrument_versions` missing
`instrument`/`manifest_key` columns (whatever its actual COPSOQ-relevant
columns are, `variant`/`locale`/`usage_scope` are additions this bridge makes
if not already present); ACL/RLS/gate state otherwise unverified read-only.

## EXPECTED_SCHEMA_AFTER

Verified in the local rehearsal against a genuine pre-ORC-1 shadow (Phase 8):

```
canonical_response_submissions  EXISTS, RLS enabled, zero client GRANT
instrument_sections             EXISTS, RLS enabled, authenticated SELECT only
psychosocial_signals            EXISTS, RLS enabled, authenticated SELECT only
gro_actions (+evidence/effectiveness/reassessments/transitions)  EXIST, RLS enabled
instrument_versions             +variant, +locale, +usage_scope columns
instrument_dimensions           +position, +score_min/max, +interpretation_bands, +special_handling
instrument_items                +position, +section_key, +required, +score_role
responses                       +instrument_version_id, +consent_version, +consented_at,
                                 +privacy_notice_version, +collection_context
cycles                           +data_classification (unclassified|synthetic|real_worker)
organizations                    +data_classification (SYNTHETIC|REAL), +environment_class
documents                        +data_classification (inherited, immutable)
runtime_gates.risk_engine        enabled=false (asserted)
runtime_gates.synthetic_environment  row present (enabled stays at column default, false)
PUBLIC-executable application functions  0
TRUNCATE/REFERENCES/TRIGGER on anon/authenticated  revoked, all tables
responses/user_roles/leads direct SELECT/INSERT/UPDATE/DELETE for anon/authenticated  revoked
storage.objects docs_update_managers/docs_delete_managers policies  absent (deny-by-default)
anon-executable RPCs  exactly {invitation_lookup, submit_response, submit_lead,
                        find_org_by_invite_code, submit_canonical_response}
```

No row of `organizations`, `responses`, or any tenant data table is modified.
No seed function is invoked. No data is inserted except the governed
`instrument_definitions`/`instrument_versions`/`instrument_sections`/
`instrument_scales`/`instrument_dimensions`/`instrument_items` catalog rows
for `copsoq2_br_short` (definitional/reference data, not tenant data).

## PRECHECKS (to run before H1, read-only)

1. Confirm current backup/restore point exists and is recent (Lovable Cloud
   managed backup identifier + restore rehearsal receipt — not verifiable by
   this agent; operational precondition per `REAL_WORKER_ACTIVATION_CHECKLIST.md`).
2. Re-run the live fingerprint probes in `docs/ORC2_PUBLIC_SCHEMA_FINGERPRINT.md`
   immediately before applying, to catch any drift since 2026-09-15.
3. Recompute the three SHA-256 hashes above and diff against this runbook.
4. Confirm no other migration has landed on the public project since the
   fingerprint was captured (would require a secret-key/service-role
   `supabase_migrations.schema_migrations` read, not available to this agent
   with the current credential — flag as an open precondition for the human
   operator executing H1).
5. Confirm `git status` is clean and `HEAD` matches the reviewed commit
   before extracting the bridge files for application.

## WRITE_COMMAND (NOT EXECUTED — reference only)

The project is not linked (`--linked` is explicitly forbidden per BRIDGE
RULES). The safe path is applying the three SQL files directly through the
Lovable/Supabase SQL Editor, or via `psql` against the project's connection
string with a service-role/postgres-owner credential, one file at a time, in
order, confirming each `COMMIT` before proceeding to the next file:

```powershell
# Reference only. Requires the operator's own authorized credential.
# Do not use --linked. Apply one file at a time, confirm COMMIT before next.
psql "<public-project-connection-string>" -v ON_ERROR_STOP=1 `
  -f supabase\migrations\20260915120000_orc2_bridge_01_security.sql

psql "<public-project-connection-string>" -v ON_ERROR_STOP=1 `
  -f supabase\migrations\20260915130000_orc2_bridge_02_copsoq.sql

psql "<public-project-connection-string>" -v ON_ERROR_STOP=1 `
  -f supabase\migrations\20260915140000_orc2_bridge_03_gro_operational.sql
```

Each file is self-contained (`BEGIN` ... `COMMIT`) with an in-transaction
postcondition block that raises an exception and rolls back automatically if
any invariant is not met after applying that file — no separate manual
rollback step is needed for a failed file; a successful file's `COMMIT` is
the durability boundary.

## POSTCHECKS (read-only, run after each file and after all three)

```sql
-- After bridge 01
SELECT count(*) FROM pg_proc p
 WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f'
   AND p.prorettype <> 'trigger'::regtype
   AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
   AND has_function_privilege('public', p.oid, 'EXECUTE');
-- expect 0

SELECT enabled FROM public.runtime_gates WHERE key = 'risk_engine';
-- expect f

SELECT has_table_privilege('authenticated','public.responses','SELECT');
-- expect f

-- After bridge 02
SELECT to_regclass('public.canonical_response_submissions') IS NOT NULL,
       to_regclass('public.instrument_sections') IS NOT NULL;
-- expect t, t

SELECT count(*) FROM public.instrument_items
 WHERE version_id = 'b2000000-0000-4000-8000-000000000002';
-- expect 40

SELECT count(*) FROM public.instrument_dimensions
 WHERE version_id = 'b2000000-0000-4000-8000-000000000002';
-- expect 23

SELECT status, usage_scope FROM public.instrument_versions
 WHERE id = 'b2000000-0000-4000-8000-000000000002';
-- expect in_review, synthetic_only (never production_approved)

-- After bridge 03
SELECT to_regclass('public.psychosocial_signals') IS NOT NULL,
       to_regclass('public.gro_actions') IS NOT NULL;
-- expect t, t

SELECT enabled FROM public.runtime_gates WHERE key = 'risk_engine';
-- expect f (reasserted)
```

## SMOKE (read-only + the four already-live anon RPCs, no new data written)

```
node scripts/postflight-track-s.mjs   # read-only; point TRACK_S_DB_URL-equivalent
                                        # env at the public project connection
                                        # string ONLY under explicit operator
                                        # authorization — this script performs
                                        # SELECT-only queries (see script header)
```

Manual HTTP-level smoke (read-only + the existing anon-facing RPCs, no
mutating payload beyond what those RPCs already accept from real visitors
today):

```
OPTIONS /rest/v1/rpc/invitation_lookup       -> expect 200 (unchanged)
OPTIONS /rest/v1/rpc/submit_response         -> expect 200 (unchanged)
OPTIONS /rest/v1/rpc/submit_lead             -> expect 200 (unchanged)
OPTIONS /rest/v1/rpc/find_org_by_invite_code -> expect 200 (unchanged)
OPTIONS /rest/v1/rpc/submit_canonical_response -> expect 200 (new, from bridge 02)
GET /rest/v1/canonical_response_submissions?select=id&limit=0 (with anon key)
                                              -> expect 200 with 0 rows visible
                                                 (RLS-filtered) or 401/403,
                                                 NEVER a populated response
```

## FORWARD_FIX_PLAN (if a postcheck fails after a COMMIT)

Because each bridge file commits only after its own in-transaction
postcondition passes, a failed file never lands partially — PostgreSQL rolls
back the whole file automatically on the raised exception. There is no
"undo a committed bridge" step needed for a single-file failure.

If a problem is discovered only after all three files committed and some
time has passed (e.g., an unexpected interaction with data written by real
traffic in the interim):

1. **Do not run `migration repair`, `db reset`, or any destructive rollback.**
   Per BRIDGE RULES, only forward-only fixes are permitted.
2. Diagnose via read-only queries against the affected table/function first.
3. Write a new, additional forward-only migration (bridge 04+) that corrects
   the specific defect, following the same BEGIN/precondition/postcondition/
   COMMIT structure as bridges 01-03.
4. If the defect is in `submit_canonical_response` accepting traffic
   prematurely: the function's own governance checks (`ver.status <>
   'in_review'`, `usage_scope <> 'synthetic_only'`) already block anything
   but synthetic, in-review use — the fastest safe stop is `UPDATE
   public.instrument_versions SET usage_scope = 'real_worker_blocked' WHERE
   id = 'b2000000-0000-4000-8000-000000000002'`, which immediately makes the
   RPC raise `instrument_governance_blocked` for every call, with zero
   schema change and full backward compatibility (the RPC still exists, it
   just refuses).
5. If the defect is in an ACL/grant: re-run the specific `REVOKE`/`GRANT`
   statement from the relevant bridge file directly (all are idempotent).

## Explicit sensitive invariants expected after the bridge

```
RISK_ENGINE=false
LEGACY_AUTOFINALIZATION_BLOCKED=true   (compute_cycle_risk still requires the
                                         risk_engine gate, which is false)
ACL=least_privilege
TRUNCATE_HARDENING=true
RLS=PASS   (enabled on every new/touched table; verified locally via pgTAP
            01_schema_rls.test.sql equivalent invariants)
SECDEF=PASS   (search_path fixed on every application function; verified
               locally via 10_execute_allowlist.test.sql-equivalent postcheck)
TENANT_ISOLATION=PASS   (unchanged by this bridge; pre-existing invariant
                          from the base schema, not re-verified against the
                          public project in this pass — UNKNOWN_READONLY_LIMIT
                          for public, PASS for local rehearsal)
COPSOQ_II_BR_SHORT=40/23   (verified by postcondition in bridge 02 itself)
INDIVIDUAL_RESPONSE_EXPOSURE=false   (responses has zero anon/authenticated
                                       direct grant; canonical_response_submissions
                                       has zero client grant)
REAL_WORKER_USE=false   (instrument_versions.usage_scope='synthetic_only';
                          cycles.data_classification defaults to 'unclassified',
                          not 'synthetic', so submit_canonical_response
                          requires an explicit synthetic cycle to accept
                          anything at all)
```

## Human authorization required

This runbook does not authorize execution by itself. Applying it against the
public Lovable Cloud project requires explicit human sign-off (Human Gate
H1) per `REAL_WORKER_ACTIVATION_CHECKLIST.md` and the ORC-2 mission
constraints. No step in this document has been executed.
