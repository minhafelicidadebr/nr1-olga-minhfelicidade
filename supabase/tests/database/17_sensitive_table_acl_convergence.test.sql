-- ============================================================================
-- R4.1 — TESTE REGRESSIVO DO CONTRATO ACL DAS TABELAS SENSÍVEIS
-- ============================================================================
-- Cada combinação tabela x papel x privilégio é verificada individualmente.
-- O teste usa has_table_privilege para medir privilégio efetivo, incluindo
-- qualquer herança via PUBLIC, e não apenas uma contagem de grants diretos.
-- ============================================================================
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(54);

-- ── Contrato ACL exato: zero privilégio efetivo para anon/authenticated ─────
WITH sensitive(table_name) AS (
  VALUES ('responses'::text), ('user_roles'::text), ('leads'::text)
), principals(grantee) AS (
  VALUES ('anon'::name), ('authenticated'::name)
), privileges(privilege_type) AS (
  VALUES ('SELECT'::text), ('INSERT'::text), ('UPDATE'::text), ('DELETE'::text),
         ('TRUNCATE'::text), ('REFERENCES'::text), ('TRIGGER'::text)
)
SELECT ok(
  NOT has_table_privilege(p.grantee, format('public.%I', s.table_name), v.privilege_type),
  format('%s: %s NAO tem %s efetivo', s.table_name, p.grantee, v.privilege_type)
)
FROM sensitive s CROSS JOIN principals p CROSS JOIN privileges v
ORDER BY s.table_name, p.grantee, v.privilege_type;

-- ── Caminhos RPC preservados ────────────────────────────────────────────────
SELECT ok(has_function_privilege('anon', 'public.submit_response(text,jsonb)', 'EXECUTE'),
  'submit_response continua executavel por anon');
SELECT ok(has_function_privilege('authenticated', 'public.submit_response(text,jsonb)', 'EXECUTE'),
  'submit_response continua executavel por authenticated');
SELECT ok((SELECT prosecdef FROM pg_proc WHERE oid = 'public.submit_response(text,jsonb)'::regprocedure),
  'submit_response continua SECURITY DEFINER');

SELECT ok(has_function_privilege('anon', 'public.submit_lead(text,text,integer,text,text,text,text)', 'EXECUTE'),
  'submit_lead continua executavel por anon');
SELECT ok(has_function_privilege('authenticated', 'public.submit_lead(text,text,integer,text,text,text,text)', 'EXECUTE'),
  'submit_lead continua executavel por authenticated');
SELECT ok((SELECT prosecdef FROM pg_proc WHERE oid = 'public.submit_lead(text,text,integer,text,text,text,text)'::regprocedure),
  'submit_lead continua SECURITY DEFINER');

-- Gestão de roles permanece RPC-only e autenticada.
SELECT ok(has_function_privilege('authenticated', 'public.create_membership_invite(uuid,text,public.app_role,integer)', 'EXECUTE'),
  'create_membership_invite continua executavel por authenticated');
SELECT ok(has_function_privilege('authenticated', 'public.accept_membership_invite(text)', 'EXECUTE'),
  'accept_membership_invite continua executavel por authenticated');
SELECT ok(has_function_privilege('authenticated', 'public.list_membership_invites(uuid)', 'EXECUTE'),
  'list_membership_invites continua executavel por authenticated');
SELECT ok(NOT has_function_privilege('anon', 'public.create_membership_invite(uuid,text,public.app_role,integer)', 'EXECUTE'),
  'anon NAO executa create_membership_invite');
SELECT ok(NOT has_function_privilege('anon', 'public.accept_membership_invite(text)', 'EXECUTE'),
  'anon NAO executa accept_membership_invite');
SELECT ok(NOT has_function_privilege('anon', 'public.list_membership_invites(uuid)', 'EXECUTE'),
  'anon NAO executa list_membership_invites');

SELECT finish();
ROLLBACK;
