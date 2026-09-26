-- ============================================================================
-- Onda 2D · 08 — Funções públicas de convite/submissão sem exposição indevida
-- ----------------------------------------------------------------------------
-- Invariantes:
--   (a) `invitation_lookup` não devolve PII (e-mail, nome de pessoa, token);
--   (b) ingresso por código público concede apenas `viewer` (sem escalação);
--   (c) `submit_lead` valida e-mail (fail-closed em payload inválido);
--   (d) `submit_response` exige token válido.
-- ============================================================================
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(9);

-- ── (a) invitation_lookup nao expoe PII ─────────────────────────────────────
SELECT is(
  (SELECT count(*)::int
     FROM unnest(string_to_array(
            pg_get_function_result('public.invitation_lookup(text)'::regprocedure),
            ',')) AS col
    WHERE col ILIKE '%email%'
       OR col ILIKE '%person%'
       OR col ILIKE '%cpf%'
       OR col ILIKE '%token%'),
  0,
  'invitation_lookup NAO devolve email, nome de pessoa, CPF ou token'
);

-- ── (b) Ingresso por codigo publico concede apenas viewer ───────────────────
SELECT ok(
  position('''viewer''::app_role' IN
    pg_get_functiondef('public.join_org_by_invite_code(text,text,text)'::regprocedure)) > 0,
  'join_org_by_invite_code concede papel viewer'
);

SELECT is(
  (SELECT count(*)::int FROM (
     SELECT regexp_matches(
       pg_get_functiondef('public.join_org_by_invite_code(text,text,text)'::regprocedure),
       '''(owner|admin|manager)''::app_role', 'g') AS m
   ) s),
  0,
  'join_org_by_invite_code NAO concede owner, admin nem manager (sem escalacao)'
);

-- ── (c) submit_lead valida payload ──────────────────────────────────────────
SELECT throws_ok(
  $$SELECT public.submit_lead('nao-e-email', NULL, NULL, NULL, NULL, NULL, 'test')$$,
  NULL,
  NULL,
  'submit_lead rejeita e-mail invalido'
);

SELECT throws_ok(
  $$SELECT public.submit_lead('ok@test.local', NULL, NULL, NULL, NULL,
      repeat('x', 2500), 'test')$$,
  NULL,
  NULL,
  'submit_lead rejeita note acima do limite de 2000 chars'
);

-- ── (d) submit_response exige token valido ──────────────────────────────────
SELECT throws_ok(
  $$SELECT public.submit_response('token-que-nao-existe', '{"q1":1}'::jsonb)$$,
  NULL,
  NULL,
  'submit_response rejeita token inexistente'
);

-- ── Superficie publica: anon nao le tabelas de tenant ───────────────────────
INSERT INTO public.organizations (id, name) VALUES
  ('00000000-0000-4000-8000-0000000a0001', 'Org Sigilosa');

-- FIXTURE: GRANT a anon dentro da transacao para provar que o bloqueio vem da
-- RLS (anon nao satisfaz nenhuma policy), nao da ausencia de GRANT.
GRANT SELECT ON public.organizations, public.profiles, public.leads TO anon;

SET LOCAL ROLE anon;
SELECT is((SELECT count(*)::int FROM public.organizations), 0,
  'anon NAO le organizations');
SELECT is((SELECT count(*)::int FROM public.profiles), 0,
  'anon NAO le profiles');
SELECT is((SELECT count(*)::int FROM public.leads), 0,
  'anon NAO le leads (deny-by-default)');
RESET ROLE;

SELECT finish();
ROLLBACK;
