# REAL-PILOT-PUBLIC-RELEASE — public database release packet

Status: **PREPARED, NOT EXECUTED.** No command in this document has been run
against the public Lovable project. This is a distinct, independent document
from `docs/ORC2_H1_SQL_EDITOR_PACKET.md` — that packet is a historical ORC-2
artifact (Bridges 01–03), already applied and locked; it is not reused, not
overwritten, and not re-executed by this packet.

Scope of this packet: exactly three forward-only, additive migrations that
implement the governed real-pilot activation and retention lifecycle. Nothing
else. This packet does not touch ORC-2 objects, does not modify COPSOQ
scoring, does not change `risk_engine`, and does not enable real-worker
collection anywhere by itself — activation remains a separate, explicit,
human-gated action (`activate_pilot`) that must be invoked deliberately after
this schema exists.

## Migration order

```
20260917100000_pilot_activation_contract.sql
  → 20260917110000_pilot_retention_lifecycle.sql
    → 20260917120000_invitation_lookup_data_classification.sql
```

Order is mandatory: 110000 adds `retention_policies` and a foreign key on
`pilot_activations.retention_policy_id` created by 100000; 120000 depends on
neither structurally but is sequenced last because it touches a
pre-existing, already-in-use public function (`invitation_lookup`) and
should land after the new tables it references conceptually (cycles'
`data_classification`, already present from ORC-2) are confirmed stable.

---

## Migration 1 — `20260917100000_pilot_activation_contract.sql`

1. **Filename**: `supabase/migrations/20260917100000_pilot_activation_contract.sql`
2. **SHA-256**: `9B438873869E03DE2B294D462C9B8C3A176A89A3559198CEE74D785FBAF6F917`
3. **Purpose**: Creates the governed, pilot-scoped contract (`pilot_activations`)
   that is the only path by which a specific `(organization, cycle,
   instrument_version)` triple may collect real-worker data. Adds a
   `dpo`-role-gated request→approve→activate→revoke state machine and a
   separate submission RPC, `submit_real_pilot_response`, that does not
   modify `submit_canonical_response`.
4. **Dependencies**: `organizations`, `cycles`, `instrument_versions`,
   `invitations`, `responses`, `canonical_response_submissions`,
   `instrument_items`, `instrument_scales`, `current_org()`,
   `has_any_role()`, `append_audit_event()`, and the `app_role` enum
   (requires the `dpo` label, already present from ORC-2). Precondition
   block verifies all of these exist before proceeding.
5. **Transaction boundary**: Single `BEGIN…COMMIT`. All DDL, grants, and the
   postcondition `DO` block execute inside one transaction; a failure at
   any point rolls back the entire migration with no partial state.
6. **Forward-only assessment**: Purely additive — one new table
   (`pilot_activations`), five new functions
   (`request_pilot_activation`, `approve_pilot_activation`,
   `activate_pilot`, `revoke_pilot_activation`, `submit_real_pilot_response`).
   No `ALTER`/`DROP` on any existing object. Safe to apply against a
   database whose lineage differs from the local ledger, since it only adds.
7. **Preconditions** (enforced by `DO $$ … RAISE EXCEPTION` block):
   `cycles`, `instrument_versions` exist; `append_audit_event(text,text,text,jsonb)`
   and `has_any_role(uuid,uuid,app_role[])` exist; `app_role` enum contains
   `dpo`.
8. **Expected schema delta**: `+1 table` (`pilot_activations`, 18 columns),
   `+5 functions`.
9. **ACL/RLS delta**: `pilot_activations` has RLS enabled with a single
   SELECT policy scoped to `owner|admin|dpo|manager` via `has_any_role`;
   `REVOKE ALL … FROM PUBLIC, anon, authenticated` then `GRANT SELECT …
   TO authenticated` only (no direct INSERT/UPDATE/DELETE grant for any
   client role — all writes are RPC-mediated).
10. **RPC grants**:
    - `request_pilot_activation`, `approve_pilot_activation`,
      `activate_pilot`, `revoke_pilot_activation`: `REVOKE ALL FROM PUBLIC,
      anon`; `GRANT EXECUTE TO authenticated, service_role`.
    - `submit_real_pilot_response`: `REVOKE ALL FROM PUBLIC`; `GRANT EXECUTE
      TO anon, authenticated, service_role` (token-authenticated, same
      security model as the existing `submit_canonical_response` — required
      because respondents are not logged in).
11. **Postconditions** (enforced in-migration): `pilot_activations` exists;
    `anon` cannot SELECT it; `authenticated` cannot INSERT/UPDATE/DELETE it
    directly; `submit_real_pilot_response` is EXECUTE-able by
    `authenticated`; `submit_canonical_response` still exists (regression
    guard — proves this migration did not touch it).
12. **STOP conditions**: any precondition/postcondition `RAISE EXCEPTION`
    fires → migration aborts, transaction rolls back, public schema
    unchanged. If this happens, do not retry blindly — read the exact
    exception message first (it names the missing/incorrect object).
13. **Forward-fix strategy**: if a defect is found after this migration is
    live, fix with a new forward migration (e.g.
    `2026MMDDhhmmss_pilot_activation_fix_<description>.sql`). Never edit
    this file in place once applied to any shared environment; never use
    `supabase migration repair` or remote reset.

---

## Migration 2 — `20260917110000_pilot_retention_lifecycle.sql`

1. **Filename**: `supabase/migrations/20260917110000_pilot_retention_lifecycle.sql`
2. **SHA-256**: `A73DBB2E53B4364735EE74031BEAEAC7ADB222817A51B322AD8487F38C06B9A2`
3. **Purpose**: Adds the smallest auditable retention/deletion lifecycle for
   real-worker responses: a `retention_policies` table, four new columns on
   `responses` (`retention_until`, `legal_hold`, `deletion_status`,
   `deleted_at`), and four RPCs (`create_retention_policy`,
   `preview_retention_purge`, `set_legal_hold`, `execute_retention_purge`).
   Deletion never removes the response row or any audit evidence — it only
   clears `answers` in place and marks `deletion_status='deleted'`.
4. **Dependencies**: `pilot_activations` (adds the FK constraint on its
   `retention_policy_id` column), `responses`, `cycles`, `organizations`,
   `has_any_role()`, `append_audit_event()`. Precondition block verifies
   `pilot_activations` and `responses` exist.
5. **Transaction boundary**: Single `BEGIN…COMMIT`, same guarantee as
   migration 1.
6. **Forward-only assessment**: Additive only — one new table, four new
   nullable/defaulted columns on an existing table (no rewrite of existing
   rows required beyond default backfill, which Postgres does in-place for
   simple defaults on this column count), four new functions, one new FK
   constraint on a table this same release also creates. No data loss risk.
7. **Preconditions**: `pilot_activations`, `responses` exist.
8. **Expected schema delta**: `+1 table` (`retention_policies`), `+4 columns`
   on `responses`, `+1 FK constraint` on `pilot_activations`,
   `+4 functions`.
9. **ACL/RLS delta**: `retention_policies` RLS enabled, SELECT policy scoped
   to `owner|admin|dpo`; `REVOKE ALL … FROM PUBLIC, anon, authenticated`
   then `GRANT SELECT … TO authenticated` only. The new `responses` columns
   inherit the table's existing deny-all RLS/grant boundary automatically —
   no new grant statement touches `responses` directly, and the migration's
   own postcondition explicitly re-verifies `anon`/`authenticated` still
   have zero DML on `responses` after the column addition.
10. **RPC grants**: `create_retention_policy`, `preview_retention_purge`,
    `set_legal_hold`, `execute_retention_purge`: `REVOKE ALL FROM PUBLIC,
    anon`; `GRANT EXECUTE TO authenticated, service_role`. None of these are
    `anon`-callable — all four require an `owner|admin|dpo` role check
    evaluated inside the function body against the caller's own
    organization.
11. **Postconditions**: `retention_policies` exists; `anon` cannot read it;
    `anon` and `authenticated` both retain zero direct DML on `responses`.
12. **STOP conditions**: same as migration 1 — any `RAISE EXCEPTION` in the
    precondition/postcondition blocks aborts and rolls back cleanly.
13. **Forward-fix strategy**: same as migration 1 — new forward migration
    only.

---

## Migration 3 — `20260917120000_invitation_lookup_data_classification.sql`

1. **Filename**: `supabase/migrations/20260917120000_invitation_lookup_data_classification.sql`
2. **SHA-256**: `3913F3A8D5A36C93F622C7F9ECD4F66C4A5938444608E2023591566FB06A4BFF`
3. **Purpose**: Extends the existing, already-public, respondent-facing
   `invitation_lookup(text)` function to also return `cycles.data_classification`,
   so the client can select the correct consent UI (`CanonicalInstrumentFlow`
   for `synthetic`, `RealPilotConsentFlow` for `real_worker`) without any new
   table grant.
4. **Dependencies**: `public.invitation_lookup(text)` must already exist
   (it does — this is the same function ORC-2 already exposed to `anon`).
5. **Transaction boundary**: Single `BEGIN…COMMIT`. **This is the special
   case documented below.**
6. **Forward-only assessment**: Functionally additive (one new output
   column) but *mechanically* requires a `DROP FUNCTION` because
   `CREATE OR REPLACE FUNCTION` cannot change a function's `RETURNS TABLE`
   shape in PostgreSQL. See the dedicated section below for why this is
   still safe.
7. **Preconditions**: `public.invitation_lookup(text)` exists.
8. **Expected schema delta**: `0` (no table changes) — one function
   redefinition with one additional output column
   (`data_classification text`).
9. **ACL/RLS delta**: None on any table. The function's own grants are
   reset and reapplied (see below) — this is the only ACL-relevant change
   in this migration.
10. **RPC grants**: `invitation_lookup(text)`: `REVOKE ALL FROM PUBLIC`
    (closes the default ACL that a fresh `CREATE FUNCTION` reinstates —
    see special check below), then `GRANT EXECUTE TO anon, authenticated,
    service_role` (identical role set to what it had before this migration;
    no widening, no narrowing).
11. **Postconditions**: `anon` retains EXECUTE; `PUBLIC` does **not** have
    EXECUTE (this exact assertion is what caught a real regression during
    local development — see below).
12. **STOP conditions**: if the postcondition fires, the transaction rolls
    back and `invitation_lookup` reverts to its pre-migration definition —
    the respondent-facing lookup is never left in an inconsistent or
    partially-open state.
13. **Forward-fix strategy**: same as migrations 1–2 — new forward
    migration only. Never `DROP FUNCTION` again outside a full transaction
    with an immediate `CREATE` and grant restoration in the same block.

### Special check — `20260917120000`, `DROP` + `CREATE` safety

This migration was specifically flagged for extra scrutiny because a real
defect was found and fixed against it during local development. Documenting
both the defect and the proof it's closed:

- **The DROP/CREATE sequence is transactional.** Both statements
  (`DROP FUNCTION public.invitation_lookup(text)` and the subsequent
  `CREATE FUNCTION public.invitation_lookup(...)`) are inside the same
  `BEGIN…COMMIT` block as every other statement in the file, including the
  grants and the postcondition check. PostgreSQL DDL is transactional: if
  any statement after the `DROP` fails — including the postcondition
  `RAISE EXCEPTION` — the entire transaction rolls back and the original
  function (pre-migration) is restored exactly as it was. **No
  application-visible gap is possible**: within a single transaction, no
  other session can observe the intermediate "function does not exist"
  state, because PostgreSQL's MVCC only exposes the transaction's changes
  atomically at COMMIT.
- **anon EXECUTE is restored.** Verified in two ways: (a) the migration
  file itself does `GRANT EXECUTE ON FUNCTION public.invitation_lookup(text)
  TO anon, authenticated, service_role` immediately after the `CREATE`, and
  (b) the in-migration postcondition explicitly re-checks
  `has_function_privilege('anon', 'public.invitation_lookup(text)', 'EXECUTE')`
  and raises if false.
- **The real defect this caught**: the first version of this migration only
  did `GRANT EXECUTE … TO anon, authenticated` without first issuing
  `REVOKE ALL … FROM PUBLIC`. A fresh `CREATE FUNCTION` (required by the
  `DROP`) reinstates PostgreSQL's default ACL, which grants `EXECUTE` to
  `PUBLIC` — meaning `service_role` and every other role silently regained
  broader access than intended immediately after the drop/recreate. This was
  caught by the full local pgTAP run (`10_execute_allowlist.test.sql`,
  assertion "ZERO funcoes de aplicacao executaveis por PUBLIC") failing
  after this migration was first added. Fixed by adding an explicit
  `REVOKE ALL ON FUNCTION public.invitation_lookup(text) FROM PUBLIC;`
  before the `GRANT`, and the postcondition block was strengthened to check
  `has_function_privilege('public', …, 'EXECUTE')` is false, so this class
  of regression cannot silently reappear.
- **authenticated/service_role privileges are intentional.** `authenticated`
  needs `EXECUTE` because logged-in preview/QA sessions may also hit this
  respondent-facing route; `service_role` needs it because it bypasses RLS
  entirely and any backend/service-role caller must retain the same
  effective privilege it had before this migration (see the parallel
  rationale documented in migrations 1 and 2, and the established codebase
  convention in `10_execute_allowlist.test.sql` BLOCO 4b).

---

## Public precheck (read-only, safe to run before any write)

All queries below are `SELECT`-only. None mutate state. None return
individual response payloads — only counts, booleans, and object identities.

```sql
-- 1. risk_engine remains disabled
SELECT enabled AS risk_engine_enabled FROM public.runtime_gates WHERE key = 'risk_engine';
-- expected: enabled = false

-- 2. ORC-2 objects still exist
SELECT to_regclass('public.psychosocial_signals') IS NOT NULL AS psychosocial_signals_exists,
       to_regclass('public.gro_actions') IS NOT NULL AS gro_actions_exists,
       to_regprocedure('public.freeze_canonical_cycle_signals(uuid)') IS NOT NULL AS freeze_fn_exists,
       to_regprocedure('public.copsoq_br_short_cycle_aggregate(uuid)') IS NOT NULL AS aggregate_fn_exists;
-- expected: all true

-- 3. Canonical COPSOQ version exists and remains ungoverned for real use
SELECT status, usage_scope, release_hash
  FROM public.instrument_versions
 WHERE id = 'b2000000-0000-4000-8000-000000000002';
-- expected: status='in_review', usage_scope='synthetic_only' (unless the
-- public project has already, separately, promoted it — if so STOP and
-- investigate before proceeding, since that is an unexpected state change
-- this packet did not authorize)

-- 4. No active real_worker cycle
SELECT count(*) AS real_worker_cycles FROM public.cycles WHERE data_classification = 'real_worker';
-- expected: 0

-- 5. No real_worker response
SELECT count(*) AS real_worker_responses FROM public.responses r
  JOIN public.cycles c ON c.id = r.cycle_id WHERE c.data_classification = 'real_worker';
-- expected: 0 (requires service_role or equivalent; anon/authenticated
-- cannot read this table by design, which is itself a confirmation of the
-- anti-correlation boundary)

-- 6. Conflicting objects check — these three migrations must not already exist
SELECT to_regclass('public.pilot_activations') IS NULL AS pilot_activations_absent,
       to_regclass('public.retention_policies') IS NULL AS retention_policies_absent,
       to_regprocedure('public.submit_real_pilot_response(text,jsonb,boolean,text,timestamptz,text,uuid)') IS NULL AS submit_real_pilot_absent;
-- expected: all true (if any is false, STOP — see PATH C)

-- 7. Current invitation_lookup(text) signature/state
SELECT pg_get_function_result('public.invitation_lookup(text)'::regprocedure) AS current_return_shape;
-- expected: TABLE(cycle_id uuid, cycle_name text, instrument cycle_instrument,
-- unit_id uuid, unit_name text, organization_name text, uses_remaining integer,
-- expired boolean, instrument_version_id uuid) — i.e. the pre-migration shape,
-- without data_classification yet

-- 8. No unexpected pilot activation already present (redundant with #6, kept
-- explicit per the wave's own checklist)
SELECT count(*) AS existing_pilot_activations FROM public.pilot_activations;
-- expected: query itself should fail with "relation does not exist" before
-- migration 1 is applied — that failure IS the expected/passing result here
```

## Public postflight (read-only, run immediately after applying all three migrations)

```sql
-- 1. Pilot activation schema/functions exist
SELECT to_regclass('public.pilot_activations') IS NOT NULL AS pilot_activations_exists,
       to_regprocedure('public.request_pilot_activation(uuid,text,text)') IS NOT NULL AS request_fn_exists,
       to_regprocedure('public.approve_pilot_activation(uuid,jsonb)') IS NOT NULL AS approve_fn_exists,
       to_regprocedure('public.activate_pilot(uuid)') IS NOT NULL AS activate_fn_exists,
       to_regprocedure('public.revoke_pilot_activation(uuid,text)') IS NOT NULL AS revoke_fn_exists,
       to_regprocedure('public.submit_real_pilot_response(text,jsonb,boolean,text,timestamptz,text,uuid)') IS NOT NULL AS submit_real_fn_exists;
-- expected: all true

-- 2. Retention lifecycle schema/functions exist
SELECT to_regclass('public.retention_policies') IS NOT NULL AS retention_policies_exists,
       to_regprocedure('public.create_retention_policy(uuid,text,interval,text)') IS NOT NULL AS create_policy_fn_exists,
       to_regprocedure('public.preview_retention_purge(uuid)') IS NOT NULL AS preview_fn_exists,
       to_regprocedure('public.set_legal_hold(uuid[],boolean)') IS NOT NULL AS legal_hold_fn_exists,
       to_regprocedure('public.execute_retention_purge(uuid,boolean)') IS NOT NULL AS purge_fn_exists;
-- expected: all true

-- 3. invitation_lookup returns data_classification
SELECT pg_get_function_result('public.invitation_lookup(text)'::regprocedure) LIKE '%data_classification%' AS lookup_has_classification;
-- expected: true

-- 4. RLS enabled on all new tables
SELECT c.relname, c.relrowsecurity
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
 WHERE n.nspname = 'public' AND c.relname IN ('pilot_activations','retention_policies');
-- expected: both rows show relrowsecurity = true

-- 5. No unauthorized direct DML
SELECT ok1.x AS anon_no_pilot_dml, ok2.x AS auth_no_pilot_write_dml, ok3.x AS anon_no_retention_dml, ok4.x AS auth_no_retention_write_dml
  FROM (SELECT NOT has_table_privilege('anon','public.pilot_activations','SELECT,INSERT,UPDATE,DELETE') AS x) ok1,
       (SELECT NOT has_table_privilege('authenticated','public.pilot_activations','INSERT,UPDATE,DELETE') AS x) ok2,
       (SELECT NOT has_table_privilege('anon','public.retention_policies','SELECT,INSERT,UPDATE,DELETE') AS x) ok3,
       (SELECT NOT has_table_privilege('authenticated','public.retention_policies','INSERT,UPDATE,DELETE') AS x) ok4;
-- expected: all true

-- 6. New RPC allowlist is intentional (anon surface widened by exactly one)
SELECT array_agg(DISTINCT p.proname::text ORDER BY p.proname::text)
  FROM pg_proc p
 WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f'
   AND p.prorettype <> 'trigger'::regtype
   AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
   AND has_function_privilege('anon', p.oid, 'EXECUTE');
-- expected exactly: {find_org_by_invite_code, invitation_lookup,
-- submit_canonical_response, submit_lead, submit_real_pilot_response,
-- submit_response} — 6 entries, matching supabase/tests/database/10 and 14
-- after this wave's fix. Anything else present is a STOP condition.

-- 7. service_role retains EXECUTE on every new function
SELECT count(*) AS service_role_missing_execute
  FROM pg_proc p
 WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f'
   AND p.proname IN ('request_pilot_activation','approve_pilot_activation','activate_pilot',
                      'revoke_pilot_activation','submit_real_pilot_response',
                      'create_retention_policy','preview_retention_purge',
                      'set_legal_hold','execute_retention_purge','invitation_lookup')
   AND NOT has_function_privilege('service_role', p.oid, 'EXECUTE');
-- expected: 0

-- 8. risk_engine unchanged
SELECT enabled FROM public.runtime_gates WHERE key = 'risk_engine';
-- expected: false

-- 9. No real data introduced by this release
SELECT count(*) AS real_worker_responses FROM public.responses r
  JOIN public.cycles c ON c.id = r.cycle_id WHERE c.data_classification = 'real_worker';
SELECT count(*) AS activated_pilots FROM public.pilot_activations WHERE status = 'activated';
-- expected: both 0 immediately after this release (schema exists, nothing activated)
```

## STOP conditions (apply to the whole packet, not just one migration)

- Any precondition or postcondition `RAISE EXCEPTION` fires during
  application → transaction rolls back automatically, public schema
  unchanged, do not retry without reading the exact message first.
- Public precheck query #3 shows the canonical instrument already
  `production_approved`/`real_worker_approved` without this team's
  knowledge → STOP, do not apply, investigate drift first (PATH C).
- Public precheck query #4, #5, or #9 (postflight) shows any non-zero
  real-worker count → STOP immediately, this is unrelated real data that
  predates this release and must not be touched by it.
- Public precheck query #6 shows any of the three target objects already
  exist → STOP, do not apply (would conflict, not additive).
- Postflight query #6 shows any function beyond the expected 6 in the
  `anon` allowlist → STOP, do not merge/deploy source, investigate which
  function gained unintended public access.

## Forward-fix strategy (applies to all three migrations)

Consistent with `ROLLBACK_RUNBOOK.md`'s existing forward-only policy: no
`supabase migration repair`, no remote `db reset`, no destructive rollback.
If a defect is found after any of these three migrations is live on the
public project, the fix is a new, additional forward migration timestamped
after `20260917120000`. The three migrations in this packet are never edited
in place once applied to a shared environment.
