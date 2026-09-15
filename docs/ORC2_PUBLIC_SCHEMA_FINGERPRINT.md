# ORC-2 Public Schema Fingerprint (Lovable Cloud)

Date: 2026-09-15  
Method: **read-only** HTTP probing (GET/OPTIONS/HEAD only) against the public
PostgREST endpoint of the current Lovable Cloud project, using the publishable
key that is already hardcoded as the public build fallback in `vite.config.ts`
(`FALLBACK_BACKEND_URL` / `FALLBACK_BACKEND_KEY`). That key is public by
design — it ships inside the deployed frontend bundle — so probing with it
grants no more access than any visitor's browser already has. No POST/PATCH/
PUT/DELETE, no RPC invocation, no SQL write, no migration, no `--linked`
command was executed against this project.

The actual key value is not reproduced in this document or in chat; it is
referenced only as "the public build fallback key" already present in
`vite.config.ts`.

`PUBLIC_PROJECT_REF=taoxjkinvloceuoqewci`

## Evidence classification

Findings below are tagged by source. Only `PUBLIC_LIVE_EVIDENCE` proves the
current state of the public Lovable Cloud project. The other categories are
included for cross-reference only and must not be used to infer the public
project's current state.

- **PUBLIC_LIVE_EVIDENCE** — HTTP responses captured in this session (2026-09-15) directly from `https://taoxjkinvloceuoqewci.supabase.co/rest/v1/*`.
- **LOCAL_HISTORIC_DOCKER_EVIDENCE** — the local Docker container `supabase_db_taoxjkinvloceuoqewci` (a local CLI-managed Postgres instance carrying the same project ref as a local shadow/dev copy). This is **not** the remote Lovable Cloud database and is never treated as authoritative for public state.
- **TRACK_S_EVIDENCE** — the separate synthetic project `fvpsqsoscxcorrtjbode`, used only as the ORC-2 golden reference (Phase 9), not as evidence about the public project.
- **REPOSITORY_EVIDENCE** — prior documented preflights in `docs/EXECUTION_LEDGER_NR1_RC1.md` (dated 26/08/2026, i.e. before this session). Historical, not re-verified live in this pass; may be stale.

## Access model observed

- The project's **legacy API keys (anon/service_role JWT) were disabled** on the Supabase side on 2026-07-21 (confirmed live: any request using the legacy JWT format now returns `401 UNAUTHORIZED_DISABLED_LEGACY_KEY`, message "Legacy API keys are disabled").
- The project now uses the **new key scheme** (`sb_publishable_*` / `sb_secret_*`). Only the publishable key was available and used here; no secret key was available or attempted.
- The PostgREST **root OpenAPI document** (`GET /rest/v1/` with no table path) requires a **secret** key under this scheme — the publishable key gets `401 Secret API key required`. This means a full automatic schema dump was not obtainable read-only with the credential available; the fingerprint below is built by probing individual known table/RPC names instead.

## PUBLIC_TABLES (reachability probe, `select=<col>&limit=0`)

Source: **PUBLIC_LIVE_EVIDENCE**. `200` means the table exists in the public schema cache and the publishable/anon role has at least column-level SELECT reachability at the endpoint (row visibility is separately governed by RLS — see caveat below). `404` means the table does not exist in this project's current schema cache.

| Table | HTTP | Notes |
|---|---|---|
| organizations | 200 | reachable |
| profiles | 200 | reachable |
| user_roles | 200 | reachable |
| leads | 200 | reachable |
| cycles | 200 | reachable |
| units | 200 | reachable |
| risk_scores | 200 | reachable |
| action_items | 200 | reachable |
| instrument_versions | 200 | reachable, but column shape differs from ORC-1 model — see below |
| instrument_items | 200 | reachable |
| documents | 200 | reachable |
| subscriptions | 200 | reachable |
| runtime_gates | 200 | reachable via `select=key` (an earlier probe using `select=id` returned `400`, confirming `key` and not `id` is the exposed/primary column) |
| responses | 200 | reachable |
| invitations | 200 | reachable |
| org_controls | 200 | reachable |
| estrategia_messages | 200 | reachable |
| contextual_risk_reviews | 200 | reachable |
| ergonomic_assessments | 200 | reachable |
| gro_responsibilities | 200 | reachable |
| participation_plans | 200 | reachable |
| preliminary_risks | 200 | reachable |
| membership_invites | 200 | reachable |
| subscription_events | 200 | reachable |
| audit_events | 200 | reachable |
| **canonical_response_submissions** | **404** | **MISSING** — `PGRST205 Could not find the table 'public.canonical_response_submissions' in the schema cache`. This is an ORC-1/ORC-2 table (idempotent submission binding, `supabase/migrations/20260902120000_copsoq2_br_short_canonical_pipeline.sql`). Not present on the public project. |
| **instrument_sections** | **404** | **MISSING** — same error class. Another ORC-1/ORC-2 addition (versioned instrument sections). Not present on the public project. |

## PUBLIC_COLUMNS (partial — only where a mismatch was actively probed)

Source: **PUBLIC_LIVE_EVIDENCE**. Full column enumeration was not obtainable read-only (OpenAPI root requires a secret key). Only targeted probes were run:

- `instrument_versions.instrument` → **does not exist** (Postgres `42703`). The public table does not have the `instrument` column that the ORC-1 local schema (`src/integrations/supabase/types.ts`) models for `instrument_versions.instrument: Database["public"]["Enums"]["cycle_instrument"]`.
- `instrument_versions.manifest_key` → **does not exist** (Postgres `42703`) either. Column naming on the public table's instrument identifier is unresolved from read-only probing alone; would need either a secret-key OpenAPI dump or a `information_schema` read via an authenticated/service-role session to enumerate exactly.
- All other column-level shape questions: `STATUS=UNKNOWN_READONLY_LIMIT`.

## PUBLIC_EXPOSED_RPC

Source: **PUBLIC_LIVE_EVIDENCE**, via `OPTIONS /rest/v1/rpc/<name>` (structural existence check only; no invocation, no mutation):

| RPC | OPTIONS HTTP | Notes |
|---|---|---|
| invitation_lookup | 200 | exists, matches ORC-1 documented anon allowlist |
| submit_response | 200 | exists, matches ORC-1 documented anon allowlist |
| submit_lead | 200 | exists, matches ORC-1 documented anon allowlist |
| find_org_by_invite_code | 200 | exists, matches ORC-1 documented anon allowlist |
| compute_cycle_risk | 200 | exists structurally; **not invoked** (would require an authenticated cycle and could have side effects depending on server implementation, so left untested) |
| current_org | 200 | exists structurally; **not invoked** |
| append_audit_event | 200 | exists structurally; **not invoked** (this is a write-shaped RPC by name, correctly not exercised) |
| verify_audit_chain | 200 | exists structurally; **not invoked** |

`OPTIONS` confirms the RPC endpoint is routed and responds; it does **not** prove which roles (`anon` vs `authenticated`) actually hold `EXECUTE`. Determining the effective per-role `EXECUTE` grant read-only, without a secret key or `information_schema` access, is `STATUS=UNKNOWN_READONLY_LIMIT`.

Also observed: `OPTIONS /rest/v1/organizations` reports `Allow: GET, HEAD, POST, OPTIONS`. This reflects what the HTTP method router allows structurally at the PostgREST layer, not what the `anon` role can actually persist — actual INSERT success for `anon` is separately gated by table GRANTs and RLS, neither of which is enumerable read-only with this key. `STATUS=UNKNOWN_READONLY_LIMIT` for the effective anon INSERT capability on `organizations`.

## PUBLIC_INSTRUMENT_STATE

- `instrument_versions` table is reachable but returns **0 rows** to the publishable/anon role for every probe (`Content-Range: */0` with `Prefer: count=exact`).
- Caveat that applies to every row-count result in this document: an anon/publishable key seeing 0 rows is consistent with **either** an empty table **or** an RLS policy that filters all rows for the `anon` role (which is the documented ORC-1 design — anon has no direct table access to tenant data, only to select public/allowlisted RPCs). This probe **cannot distinguish** the two. No count in this document should be read as "the table is empty" — only as "anon sees 0 rows."
- Whether COPSOQ II-Br SHORT (or any instrument) is present and in what `status` on the public project: `STATUS=UNKNOWN_READONLY_LIMIT`.

## PUBLIC_RUNTIME_GATES

- `runtime_gates` table is reachable (`SELECT` on the `key` column returns `200`, not `401`/`403`), but returns **0 rows visible to anon** (`Content-Range: */0`).
- Per the same caveat above, this does **not** prove `risk_engine` is off, on, or that the table is empty. Reading the actual gate value requires either a secret-key/service-role session or an authenticated session with the necessary RLS-covered role.
- `PUBLIC_RISK_ENGINE_STATE=STATUS=UNKNOWN_READONLY_LIMIT` (live, this session).
- `PUBLIC_COMPUTE_CYCLE_RISK_LEGACY=STATUS=UNKNOWN_READONLY_LIMIT` (the RPC exists per the OPTIONS probe above; whether it still runs the legacy `WIDTH_BUCKET`/`ILIKE` scoring path cannot be determined without invoking it or reading its definition, and neither was done).

## PUBLIC_RESPONSE_SURFACE

- `responses` table: reachable, anon sees 0 rows (same caveat as above).
- `submit_response` RPC: exists structurally (OPTIONS 200).
- `PUBLIC_RESPONSES_ACL=STATUS=UNKNOWN_READONLY_LIMIT` — the actual grant state for `anon`/`authenticated` on the `responses` table (direct table access should be denied per the ORC-1 design; this cannot be confirmed live without a secret-key/service-role session or an authenticated probe, neither of which was performed).

## PUBLIC_GRO_SURFACE

- `gro_responsibilities`, `preliminary_risks`, `participation_plans`, `contextual_risk_reviews`, `ergonomic_assessments`, `org_controls` all reachable, anon sees 0 rows each (same caveat).
- No GRO-specific RPCs were probed beyond the general table reachability above.

## PUBLIC_AUDIT_SURFACE

- `audit_events` table: reachable, anon sees 0 rows.
- `append_audit_event`, `verify_audit_chain` RPCs: exist structurally (OPTIONS 200), not invoked.
- Hash-chain integrity, `search_path` hardening, and `SECURITY DEFINER` status for these functions: `STATUS=UNKNOWN_READONLY_LIMIT` (requires source/catalog access, not obtainable via anon PostgREST).

## PUBLIC_USER_ROLES_ACL / PUBLIC_LEADS_ACL

- Both tables reachable at `200` for anon column probes; anon sees 0 rows for both under `Prefer: count=exact`.
- `PUBLIC_USER_ROLES_ACL=STATUS=UNKNOWN_READONLY_LIMIT`, `PUBLIC_LEADS_ACL=STATUS=UNKNOWN_READONLY_LIMIT` — same caveat; direct row visibility for anon is expected to be zero by design (ORC-1 documents `user_roles`/`leads` as no-direct-access tables), but this probe cannot distinguish "denied by RLS" from "genuinely empty."

## ACL / RLS / SECDEF / search_path — explicit statuses

Per the instruction to use only genuinely available public evidence for these and mark `UNKNOWN_READONLY_LIMIT` otherwise:

```
PUBLIC_ACL_ANON_TABLE_GRANTS       = UNKNOWN_READONLY_LIMIT (no information_schema access with publishable key)
PUBLIC_RLS_POLICY_DEFINITIONS      = UNKNOWN_READONLY_LIMIT
PUBLIC_SECDEF_FUNCTION_LIST        = UNKNOWN_READONLY_LIMIT
PUBLIC_SEARCH_PATH_HARDENING       = UNKNOWN_READONLY_LIMIT
PUBLIC_RISK_ENGINE_STATE           = UNKNOWN_READONLY_LIMIT
PUBLIC_COMPUTE_CYCLE_RISK_LEGACY   = UNKNOWN_READONLY_LIMIT
PUBLIC_RESPONSES_ACL               = UNKNOWN_READONLY_LIMIT
PUBLIC_USER_ROLES_ACL              = UNKNOWN_READONLY_LIMIT
PUBLIC_LEADS_ACL                   = UNKNOWN_READONLY_LIMIT
```

The only structurally certain, positively proved facts from this session are:

```
PUBLIC_CANONICAL_RESPONSE_SUBMISSIONS_TABLE_EXISTS = false  (404, live)
PUBLIC_INSTRUMENT_SECTIONS_TABLE_EXISTS            = false  (404, live)
PUBLIC_INSTRUMENT_VERSIONS_HAS_COLUMN_INSTRUMENT    = false  (42703, live)
PUBLIC_INSTRUMENT_VERSIONS_HAS_COLUMN_MANIFEST_KEY  = false  (42703, live)
PUBLIC_ANON_RPC_ALLOWLIST_REACHABLE = {invitation_lookup, submit_response, submit_lead, find_org_by_invite_code} all 200 (matches ORC-1 documented allowlist)
PUBLIC_LEGACY_JWT_KEYS_DISABLED    = true (401 UNAUTHORIZED_DISABLED_LEGACY_KEY, live)
```

## Reference-only, non-authoritative context

**REPOSITORY_EVIDENCE** (documented prior preflight, `docs/EXECUTION_LEDGER_NR1_RC1.md`, dated 26/08/2026 — three weeks before this session, not re-verified live here, may be stale):
`MIGRATION_LEDGER_REMOTE=15` (local was 35 at that time), `organizations=2`, `profiles=2`, `user_roles=2`, `leads=5`, `responses=0`, `rolbypassrls=true` for `service_role`, `risk_engine=true` observed at that date, and the `current_org`/`has_role`/`has_any_role`/`gate_enabled` EXECUTE-for-`authenticated` regression (later fixed forward-only by `20260824120000`, per the same document).

**LOCAL_HISTORIC_DOCKER_EVIDENCE** (local container `supabase_db_taoxjkinvloceuoqewci`, not the remote project): local migration count 43, local `organizations` row count 3. This is a local CLI-managed shadow database sharing the historic project ref for local development; it is explicitly excluded from being treated as evidence about the public project's live state.

## Conclusion for Phase 6

The one fact from this fingerprint that changes the bridge design is concrete and live: **`canonical_response_submissions` and `instrument_sections` do not exist on the public project**, and `instrument_versions` there does not have the columns the ORC-1/ORC-2 local schema expects. Everything else about the public project's current ACL/RLS/gate state is honestly `UNKNOWN_READONLY_LIMIT` from this vantage point — the bridge in Phase 7 must be written to be safe under that uncertainty (precondition-checked, fail-closed, additive-only), not written as if the exact prior state were known.
