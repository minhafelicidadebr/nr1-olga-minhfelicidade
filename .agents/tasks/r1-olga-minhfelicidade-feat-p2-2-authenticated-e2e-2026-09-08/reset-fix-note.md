# Local reset fix — PR #35 / P2.2

Date: 2026-09-08
Branch: `feat/p2-2-authenticated-e2e`
Base preserved: `ec1aeca` (`fix: close P2.2 capability and fixture seams`)

## Root cause

The invitation table was created by `20260512201741_6541a0fb-f7e8-45ab-bb41-503d4645d666.sql` with RLS policies but no direct table grant. The later tenant grant sweep (`20260805120000_grants_least_privilege_tenant_tables.sql`) also omitted `public.invitations`. The only invitation-specific ACL statements found later are `REVOKE ALL ... FROM anon` in `20260903120000_operational_gro_evidence_chain.sql` and `20260915140000_orc2_bridge_03_gro_operational.sql`; neither grants UPDATE to `authenticated`. The later default-privilege revocation affects future tables and does not add UPDATE to this existing table.

Therefore the checked-in migration history does not contain an earlier UPDATE grant. The failing state was a residual/stale direct ACL on the database that caused the postcondition to observe UPDATE; a clean replay of the original migration history did not reproduce it. The migration previously granted SELECT/INSERT without first reconciling that possible direct ACL.

## Fix

Changed only `supabase/migrations/20260927110000_fix_invitations_missing_authenticated_grant.sql`:

```sql
REVOKE UPDATE, DELETE ON TABLE public.invitations FROM authenticated;
GRANT SELECT, INSERT ON public.invitations TO authenticated;
```

The existing postconditions remain unchanged. This preserves the intended final ACL: `authenticated` has SELECT and INSERT, not UPDATE or DELETE; the existing public/authenticated RPC grants and RLS policies are untouched. The existing focused pgTAP test `supabase/tests/database/26_invitations_grant_fix.test.sql` already asserts the required grants, absence of UPDATE/DELETE, anon denial, authorized owner insertion, viewer denial, and tenant isolation; no new broad audit was added.

## Verification

CLI used: `npx --yes supabase@2.115.0` (the CI-pinned version).

1. `npx --yes supabase@2.115.0 db reset --local`
   - Exit code: 0
   - Completed all migrations, including `20260927110000_fix_invitations_missing_authenticated_grant.sql`, and printed `Finished supabase db reset on branch feat/p2-2-authenticated-e2e.`
   - No `invitations_grant_fix_postcondition_failed` error.

2. CI seed command, executed against the local database:

   `docker exec -i supabase_db_taoxjkinvloceuoqewci psql -U postgres -d postgres -v ON_ERROR_STOP=1 < e2e/sql/seed-e2e-viewer.sql`

   - Exit code: 0
   - Output: `DO`
   - No `e2e viewer seed skipped: not a synthetic-only base` notice.
   - Confirmed `viewer.aurora@demo.invalid` exists with profile organization `00000000-0000-4000-8000-00005a000001` and persona `manager`.

3. Effective ACL after reset/seed:

   ```text
   invitations | {postgres=arwdDxtm/postgres,service_role=Dxtm/postgres,authenticated=ar/postgres}
   can_select=t | can_insert=t | can_update=f | can_delete=f
   ```

4. Residual-ACL regression proof:

   - Granted UPDATE locally to `authenticated`; observed `stale_update_before = t`.
   - Replayed the corrected migration through local Postgres; it completed `BEGIN / DO / REVOKE / GRANT / DO / COMMIT`.
   - Final result: `can_select=t`, `can_insert=t`, `can_update=f`, `can_delete=f`.

5. `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/run-pgtap.ps1`
   - Exit code: 0
   - `files=34 plan=842 ran=842 not_ok=0 err=0`
   - `RESULT=PASS`

6. `git diff --check`
   - Exit code: 0.

No remote database, deploy, apply, merge, push, or real data was touched.
