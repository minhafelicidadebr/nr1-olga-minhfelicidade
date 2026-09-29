BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(62);

-- ============================================================================
-- SCIENTIFIC_GOVERNANCE_ZERO_CONSOLE
-- ----------------------------------------------------------------------------
-- Proves register_methodological_rationale(...) and the hardened
-- record_license_decision(...) are fail-closed, atomic, and touch only the
-- narrow fields they are allowed to touch on the CANONICAL COPSOQ II-Br
-- BR40/23 instrument_version (b2000000-0000-4000-8000-000000000002) — the
-- only version this RPC accepts, mirroring the scientific-review-links
-- canonical-lock convention. manifest/scoring/status/usage_scope/release_hash
-- are asserted untouched throughout. The rationale link and license decision
-- ARE expected to change (that is the point of this RPC); everything else on
-- instrument_versions is not. Runs inside one transaction, rolled back at
-- the end — the canonical row's rationale link and any license_decisions
-- rows created here never persist past this test.
-- ============================================================================

-- ── Fixtures ──────────────────────────────────────────────────────────────────
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-0000000a1001', 'sgzc-platform-admin@test.invalid'),
  ('00000000-0000-4000-8000-0000000a1002', 'sgzc-non-admin@test.invalid');
INSERT INTO public.organizations (id, name) VALUES
  ('00000000-0000-4000-8000-0000000a0001', 'SGZC Org synthetic');
INSERT INTO public.profiles (id, organization_id) VALUES
  ('00000000-0000-4000-8000-0000000a1001', '00000000-0000-4000-8000-0000000a0001'),
  ('00000000-0000-4000-8000-0000000a1002', '00000000-0000-4000-8000-0000000a0001')
ON CONFLICT (id) DO UPDATE SET organization_id = EXCLUDED.organization_id;
INSERT INTO public.platform_admins (user_id, note) VALUES
  ('00000000-0000-4000-8000-0000000a1001', 'SGZC platform admin fixture');

CREATE TEMP TABLE sgzc_ids (kind text PRIMARY KEY, id uuid);
GRANT ALL ON sgzc_ids TO authenticated, anon;

-- Snapshot of the canonical row's protected fields, captured BEFORE any
-- call in this test, to diff against at the end.
CREATE TEMP TABLE sgzc_snapshot AS
SELECT status, usage_scope, release_hash, manifest, scoring, license, approved_at
  FROM public.instrument_versions
 WHERE id = 'b2000000-0000-4000-8000-000000000002';

-- Canonical identity constants (mirrored in-line since pgTAP scripts can't
-- easily share plpgsql CONSTANTs across statements/role switches).
-- instrument_version_id: b2000000-0000-4000-8000-000000000002
-- release_hash:          6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97

-- ── 0: governance_documents_org_scope_check is fail-closed per document_type ─
-- Direct DML is used here deliberately (not the RPCs) to prove the table-
-- level CHECK constraint itself is fail-closed, independent of any RPC-side
-- validation. Authenticated has no direct INSERT grant on this table anyway
-- (proved by existing postcondition checks in prior migrations), so this
-- must run as a role that bypasses RLS/grants to reach the constraint layer.
RESET ROLE;
SELECT throws_ok(
  $$INSERT INTO public.governance_documents (organization_id, document_type, version, reference, created_by)
    VALUES (NULL, 'consent', 'sgzc-consent-orgless', 'evidence://x', '00000000-0000-4000-8000-0000000a1001')$$,
  '23514', NULL, '0: consent with organization_id NULL violates governance_documents_org_scope_check');
SELECT throws_ok(
  $$INSERT INTO public.governance_documents (organization_id, document_type, version, reference, created_by)
    VALUES (NULL, 'privacy_notice', 'sgzc-privacy-orgless', 'evidence://x', '00000000-0000-4000-8000-0000000a1001')$$,
  '23514', NULL, '0b: privacy_notice with organization_id NULL violates governance_documents_org_scope_check');
SELECT throws_ok(
  $$INSERT INTO public.governance_documents (organization_id, document_type, version, reference, created_by)
    VALUES ('00000000-0000-4000-8000-0000000a0001', 'methodological_rationale', 'sgzc-rationale-orgful', 'evidence://x', '00000000-0000-4000-8000-0000000a1001')$$,
  '23514', NULL, '0c: methodological_rationale with a non-NULL organization_id violates governance_documents_org_scope_check');

-- ── 1: non-admin cannot register a methodological rationale ────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a1002","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.register_methodological_rationale(
      'b2000000-0000-4000-8000-000000000002', NULL, '1.0.0', 'evidence://rationale-v1',
      '6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97', true)$$,
  'P0001', NULL, '1: non-admin cannot register a methodological rationale');
RESET ROLE;

-- ── 2: anon cannot register a methodological rationale ─────────────────────
SET LOCAL ROLE anon;
SELECT throws_ok(
  $$SELECT public.register_methodological_rationale(
      'b2000000-0000-4000-8000-000000000002', NULL, '1.0.0', 'evidence://rationale-v1',
      '6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97', true)$$,
  NULL, NULL, '2: anon cannot execute register_methodological_rationale');
RESET ROLE;

-- ── 3: confirm=false is blocked ──────────────────────────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a1001","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.register_methodological_rationale(
      'b2000000-0000-4000-8000-000000000002', NULL, '1.0.0', 'evidence://rationale-v1',
      '6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97', false)$$,
  'P0001', NULL, '3: confirm=false is blocked (confirmation_required)');
RESET ROLE;

-- ── 4: divergent expected_release_hash is blocked ───────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a1001","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.register_methodological_rationale(
      'b2000000-0000-4000-8000-000000000002', NULL, '1.0.0', 'evidence://rationale-v1',
      'deadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef', true)$$,
  'P0001', NULL, '4: divergent expected_release_hash is blocked (release_hash_mismatch)');
RESET ROLE;

-- ── 5: empty reference is blocked ────────────────────────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a1001","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.register_methodological_rationale(
      'b2000000-0000-4000-8000-000000000002', NULL, '1.0.0', '',
      '6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97', true)$$,
  'P0001', NULL, '5: empty reference is blocked (reference_required)');
SELECT throws_ok(
  $$SELECT public.register_methodological_rationale(
      'b2000000-0000-4000-8000-000000000002', NULL, '1.0.0', NULL,
      '6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97', true)$$,
  'P0001', NULL, '5b: NULL reference is blocked (reference_required)');
RESET ROLE;

-- ── 5c: non-canonical instrument_version_id is blocked ──────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a1001","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.register_methodological_rationale(
      '00000000-0000-4000-8000-000000000000', NULL, '1.0.0', 'evidence://rationale-v1',
      '6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97', true)$$,
  'P0001', NULL, '5c: non-canonical instrument_version_id is blocked');
RESET ROLE;

-- ── 6: rationale created / published / linked with valid confirmed input ───
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a1001","role":"authenticated"}';
INSERT INTO sgzc_ids VALUES ('rationale_doc', public.register_methodological_rationale(
  'b2000000-0000-4000-8000-000000000002', NULL, 'sgzc-rationale-v1', 'evidence://methodology-review',
  '6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97', true));
RESET ROLE;
SELECT is(
  (SELECT document_type FROM public.governance_documents WHERE id = (SELECT id FROM sgzc_ids WHERE kind = 'rationale_doc')),
  'methodological_rationale', '6: rationale document created with document_type=methodological_rationale');
SELECT is(
  (SELECT status FROM public.governance_documents WHERE id = (SELECT id FROM sgzc_ids WHERE kind = 'rationale_doc')),
  'published', '6b: rationale document is published');
SELECT is(
  (SELECT methodological_rationale_document_id FROM public.instrument_versions WHERE id = 'b2000000-0000-4000-8000-000000000002'),
  (SELECT id FROM sgzc_ids WHERE kind = 'rationale_doc'),
  '6c: instrument_versions.methodological_rationale_document_id is linked to the new document');

-- ── 7: manifest / scoring / status / usage_scope / release_hash intact ─────
SELECT is(
  (SELECT manifest FROM public.instrument_versions WHERE id = 'b2000000-0000-4000-8000-000000000002'),
  (SELECT manifest FROM sgzc_snapshot), '7: manifest intact after rationale registration');
SELECT is(
  (SELECT scoring FROM public.instrument_versions WHERE id = 'b2000000-0000-4000-8000-000000000002'),
  (SELECT scoring FROM sgzc_snapshot), '7b: scoring intact after rationale registration');
SELECT is(
  (SELECT status::text FROM public.instrument_versions WHERE id = 'b2000000-0000-4000-8000-000000000002'),
  (SELECT status::text FROM sgzc_snapshot), '7c: status intact after rationale registration');
SELECT is(
  (SELECT usage_scope FROM public.instrument_versions WHERE id = 'b2000000-0000-4000-8000-000000000002'),
  (SELECT usage_scope FROM sgzc_snapshot), '7d: usage_scope intact after rationale registration');
SELECT is(
  (SELECT release_hash FROM public.instrument_versions WHERE id = 'b2000000-0000-4000-8000-000000000002'),
  (SELECT release_hash FROM sgzc_snapshot), '7e: release_hash intact after rationale registration');
SELECT is(
  (SELECT license FROM public.instrument_versions WHERE id = 'b2000000-0000-4000-8000-000000000002'),
  (SELECT license FROM sgzc_snapshot), '7f: license metadata intact after rationale registration');

-- ── 8: rationale blocker removed once valid and published ──────────────────
SELECT ok(
  NOT ((SELECT blockers FROM public.is_instrument_promotion_eligible('b2000000-0000-4000-8000-000000000002'))
    @> ARRAY['METHODOLOGICAL_RATIONALE_REQUIRED']),
  '8: METHODOLOGICAL_RATIONALE_REQUIRED blocker is removed once rationale is published and linked');
-- Scientific approvals (<2 for the canonical row, by design) and license
-- decision blockers must still be present — the rationale RPC does not
-- clear them.
SELECT ok(
  (SELECT blockers FROM public.is_instrument_promotion_eligible('b2000000-0000-4000-8000-000000000002'))
    @> ARRAY['INSUFFICIENT_SCIENTIFIC_APPROVALS'],
  '8b: INSUFFICIENT_SCIENTIFIC_APPROVALS blocker remains (this RPC never creates a scientific approval)');
SELECT ok(
  (SELECT blockers FROM public.is_instrument_promotion_eligible('b2000000-0000-4000-8000-000000000002'))
    @> ARRAY['LICENSE_DECISION_REQUIRED'],
  '8c: LICENSE_DECISION_REQUIRED blocker remains (no license decision recorded yet)');

-- ── 9: re-registering does not silently overwrite; supersedes explicitly ───
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a1001","role":"authenticated"}';
INSERT INTO sgzc_ids VALUES ('rationale_doc_v2', public.register_methodological_rationale(
  'b2000000-0000-4000-8000-000000000002', NULL, 'sgzc-rationale-v2', 'evidence://methodology-review-v2',
  '6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97', true));
RESET ROLE;
SELECT isnt(
  (SELECT id FROM sgzc_ids WHERE kind = 'rationale_doc_v2'),
  (SELECT id FROM sgzc_ids WHERE kind = 'rationale_doc'),
  '9: re-registering creates a new document rather than mutating the prior one');
SELECT is(
  (SELECT status FROM public.governance_documents WHERE id = (SELECT id FROM sgzc_ids WHERE kind = 'rationale_doc')),
  'retired', '9b: the prior rationale document is retired, not deleted, after supersession');
SELECT is(
  (SELECT methodological_rationale_document_id FROM public.instrument_versions WHERE id = 'b2000000-0000-4000-8000-000000000002'),
  (SELECT id FROM sgzc_ids WHERE kind = 'rationale_doc_v2'),
  '9c: instrument_versions now points at the new (v2) rationale document');
SELECT is(
  (SELECT count(*)::int FROM public.governance_documents WHERE document_type = 'methodological_rationale'),
  2, '9d: both rationale document versions still exist in history (nothing deleted)');

-- ── 9e: duplicate platform rationale version is rejected (never silently
-- duplicated, never silently ignored) ───────────────────────────────────────
-- Re-registering 'sgzc-rationale-v1' (already retired, not currently linked)
-- with a NEW reference must fail closed with an explicit conflict, not
-- create a second row for the same version string and not silently return
-- success.
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a1001","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.register_methodological_rationale(
      'b2000000-0000-4000-8000-000000000002', NULL, 'sgzc-rationale-v1', 'evidence://a-different-reference',
      '6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97', true)$$,
  'P0001', NULL, '9e: re-registering a retired version string is rejected (methodological_rationale_version_conflict)');
RESET ROLE;
SELECT is(
  (SELECT count(*)::int FROM public.governance_documents WHERE document_type = 'methodological_rationale' AND version = 'sgzc-rationale-v1'),
  1, '9f: the conflicting re-registration attempt created no duplicate row');

-- ── 9g: idempotent re-execution of the SAME (version, reference) succeeds
-- deterministically and returns the SAME document id, without creating a
-- duplicate or altering the linked document ─────────────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a1001","role":"authenticated"}';
SELECT is(
  (SELECT public.register_methodological_rationale(
      'b2000000-0000-4000-8000-000000000002', NULL, 'sgzc-rationale-v2', 'evidence://methodology-review-v2',
      '6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97', true)),
  (SELECT id FROM sgzc_ids WHERE kind = 'rationale_doc_v2'),
  '9g: re-registering the exact same (version, reference) is idempotent and returns the existing document id');
RESET ROLE;
SELECT is(
  (SELECT count(*)::int FROM public.governance_documents WHERE document_type = 'methodological_rationale' AND version = 'sgzc-rationale-v2'),
  1, '9h: the idempotent repeat created no duplicate row for sgzc-rationale-v2');

-- ── 9h1: anon (unauthenticated) cannot read the platform-wide rationale
-- document at all ────────────────────────────────────────────────────────────
SET LOCAL ROLE anon;
SELECT throws_ok(
  $$SELECT count(*) FROM public.governance_documents$$,
  '42501', NULL, '9h1: anon cannot read governance_documents at all (permission denied, not an empty result)');
RESET ROLE;

-- ── 9i: a plain authenticated (non-platform-admin) tenant user cannot read
-- the platform-wide rationale document via RLS ──────────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a1002","role":"authenticated"}';
SELECT is(
  (SELECT count(*)::int FROM public.governance_documents WHERE document_type = 'methodological_rationale'),
  0, '9i: a non-platform-admin authenticated user sees zero methodological_rationale rows (RLS-hidden)');
RESET ROLE;

-- ── 9i1: the RLS fix does not widen is_platform_admin's own privilege —
-- authenticated still cannot call it directly, and no policy on
-- governance_documents references it directly (only the approved wrapper
-- am_i_platform_admin() may appear in a policy) ─────────────────────────────
SELECT ok(
  NOT has_function_privilege('authenticated', 'public.is_platform_admin(uuid)', 'EXECUTE'),
  '9i1: authenticated still cannot execute is_platform_admin directly (no privilege widening)');
SELECT ok(
  has_function_privilege('authenticated', 'public.am_i_platform_admin()', 'EXECUTE'),
  '9i2: authenticated can execute am_i_platform_admin (the approved wrapper used by the new RLS policy)');
SELECT is(
  (SELECT count(*)::int FROM pg_policies
     WHERE schemaname = 'public' AND tablename = 'governance_documents'
       AND (coalesce(qual, '') || ' ' || coalesce(with_check, '')) ILIKE '%is_platform_admin(%'),
  0, '9i3: no RLS policy on governance_documents calls is_platform_admin directly');

-- ── 9j: platform_admin CAN read the platform-wide rationale document via
-- the narrowly-scoped RLS policy ─────────────────────────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a1001","role":"authenticated"}';
SELECT is(
  (SELECT count(*)::int FROM public.governance_documents WHERE document_type = 'methodological_rationale'),
  2, '9j: platform_admin can read both methodological_rationale rows (published v2 + retired v1) via governance_documents_platform_admin_read');
RESET ROLE;

-- ── 9k: get_methodological_rationale_state is the governed read path and
-- returns the correct published document after "reload" (a fresh query, not
-- reliance on any client-side state from the mutation above) ───────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a1002","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT * FROM public.get_methodological_rationale_state('b2000000-0000-4000-8000-000000000002')$$,
  'P0001', NULL, '9l: non-platform-admin cannot call get_methodological_rationale_state');
RESET ROLE;

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a1001","role":"authenticated"}';
SELECT is(
  (SELECT governance_document_id FROM public.get_methodological_rationale_state('b2000000-0000-4000-8000-000000000002')),
  (SELECT id FROM sgzc_ids WHERE kind = 'rationale_doc_v2'),
  '9m: get_methodological_rationale_state returns the currently linked (v2) governance_document_id');
SELECT is(
  (SELECT status FROM public.get_methodological_rationale_state('b2000000-0000-4000-8000-000000000002')),
  'published', '9n: get_methodological_rationale_state reports status=published for the current rationale');
SELECT is(
  (SELECT version FROM public.get_methodological_rationale_state('b2000000-0000-4000-8000-000000000002')),
  'sgzc-rationale-v2', '9o: get_methodological_rationale_state reports the correct version string');
SELECT is(
  (SELECT reference FROM public.get_methodological_rationale_state('b2000000-0000-4000-8000-000000000002')),
  'evidence://methodology-review-v2', '9p: get_methodological_rationale_state reports the correct reference');
SELECT is(
  (SELECT release_hash FROM public.get_methodological_rationale_state('b2000000-0000-4000-8000-000000000002')),
  '6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97',
  '9q: get_methodological_rationale_state reports the instrument''s current release_hash');
RESET ROLE;

-- ── 10: PERMITTED without evidence_reference is blocked ────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a1001","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.record_license_decision('b2000000-0000-4000-8000-000000000002', 'PERMITTED', NULL, NULL)$$,
  'P0001', NULL, '10: PERMITTED without evidence_reference is blocked (evidence_reference_required)');
SELECT throws_ok(
  $$SELECT public.record_license_decision('b2000000-0000-4000-8000-000000000002', 'PERMITTED', '', NULL)$$,
  'P0001', NULL, '10b: PERMITTED with empty-string evidence_reference is blocked');
SELECT throws_ok(
  $$SELECT public.record_license_decision('b2000000-0000-4000-8000-000000000002', 'PERMITTED', 'TBD', NULL)$$,
  'P0001', NULL, '10c: PERMITTED with a placeholder evidence_reference ("TBD") is blocked');
SELECT throws_ok(
  $$SELECT public.record_license_decision('b2000000-0000-4000-8000-000000000002', 'RESTRICTED', 'n/a', NULL)$$,
  'P0001', NULL, '10d: RESTRICTED with a placeholder evidence_reference ("n/a") is blocked');
RESET ROLE;

-- ── 11: PENDING may still omit evidence_reference ───────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a1001","role":"authenticated"}';
SELECT lives_ok(
  $$SELECT public.record_license_decision('b2000000-0000-4000-8000-000000000002', 'PENDING', NULL, NULL)$$,
  '11: PENDING with NULL evidence_reference is accepted');
RESET ROLE;

-- ── 12: PERMITTED with a real evidence_reference is accepted ───────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a1001","role":"authenticated"}';
INSERT INTO sgzc_ids VALUES ('license_permitted', public.record_license_decision(
  'b2000000-0000-4000-8000-000000000002', 'PERMITTED', 'evidence://license-permitted-sgzc', NULL));
RESET ROLE;
SELECT is(
  (SELECT status::text FROM public.license_decisions WHERE id = (SELECT id FROM sgzc_ids WHERE kind = 'license_permitted')),
  'PERMITTED', '12: PERMITTED with a real evidence_reference is accepted');

-- ── 13: supersession still works after hardening (exactly one current row) ─
SELECT is(
  (SELECT count(*)::int FROM public.license_decisions
     WHERE instrument_version_id = 'b2000000-0000-4000-8000-000000000002' AND superseded_at IS NULL),
  1, '13: exactly one current license decision after PENDING -> PERMITTED supersession');
SELECT is(
  (SELECT count(*)::int FROM public.license_decisions
     WHERE instrument_version_id = 'b2000000-0000-4000-8000-000000000002'),
  2, '13b: both PENDING and PERMITTED decisions preserved in history');

-- ── 13c: list_license_decisions is the governed read path (platform-admin
-- only), and returns both decisions ─────────────────────────────────────────
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a1002","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT * FROM public.list_license_decisions('b2000000-0000-4000-8000-000000000002')$$,
  'P0001', NULL, '13c: non-platform-admin cannot call list_license_decisions');
RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-0000000a1001","role":"authenticated"}';
SELECT is(
  (SELECT count(*)::int FROM public.list_license_decisions('b2000000-0000-4000-8000-000000000002')),
  2, '13d: platform-admin sees both license decisions via list_license_decisions');
RESET ROLE;

-- ── 14: license blocker removed once PERMITTED with evidence is recorded ───
SELECT ok(
  NOT ((SELECT blockers FROM public.is_instrument_promotion_eligible('b2000000-0000-4000-8000-000000000002'))
    @> ARRAY['LICENSE_DECISION_REQUIRED']),
  '14: LICENSE_DECISION_REQUIRED blocker removed once PERMITTED is recorded with evidence');
SELECT ok(
  NOT ((SELECT blockers FROM public.is_instrument_promotion_eligible('b2000000-0000-4000-8000-000000000002'))
    @> ARRAY['LICENSE_NOT_PERMITTED']),
  '14b: LICENSE_NOT_PERMITTED is not raised for a PERMITTED decision');

-- ── 15: scientific approvals blocker remains (this wave creates none) ──────
SELECT ok(
  (SELECT blockers FROM public.is_instrument_promotion_eligible('b2000000-0000-4000-8000-000000000002'))
    @> ARRAY['INSUFFICIENT_SCIENTIFIC_APPROVALS'],
  '15: INSUFFICIENT_SCIENTIFIC_APPROVALS blocker persists (fewer than 2 approvals; unaffected by this wave)');
SELECT ok(
  NOT (SELECT eligible FROM public.is_instrument_promotion_eligible('b2000000-0000-4000-8000-000000000002')),
  '15b: canonical instrument remains ineligible overall (scientific approvals still short of 2)');

-- ── 16: postcondition — canonical row fields still intact end-to-end ───────
SELECT is(
  (SELECT status::text FROM public.instrument_versions WHERE id = 'b2000000-0000-4000-8000-000000000002'),
  (SELECT status::text FROM sgzc_snapshot), '16: status intact at end of test');
SELECT is(
  (SELECT usage_scope FROM public.instrument_versions WHERE id = 'b2000000-0000-4000-8000-000000000002'),
  (SELECT usage_scope FROM sgzc_snapshot), '16b: usage_scope intact at end of test');
SELECT is(
  (SELECT release_hash FROM public.instrument_versions WHERE id = 'b2000000-0000-4000-8000-000000000002'),
  (SELECT release_hash FROM sgzc_snapshot), '16c: release_hash intact at end of test');
SELECT is(
  (SELECT approved_at FROM public.instrument_versions WHERE id = 'b2000000-0000-4000-8000-000000000002'),
  (SELECT approved_at FROM sgzc_snapshot), '16d: approved_at intact (no promotion occurred as a side effect)');

-- ── 17: no pilot / risk-engine side effects anywhere in this test ──────────
SELECT is((SELECT enabled FROM public.runtime_gates WHERE key='risk_engine'), false,
  '17: risk_engine remains false throughout this test');
SELECT is(
  (SELECT count(*)::int FROM public.pilot_activations WHERE organization_id = '00000000-0000-4000-8000-0000000a0001'),
  0, '17b: no pilot_activations row was created as a side effect of this test');

SELECT * FROM finish();
ROLLBACK;
