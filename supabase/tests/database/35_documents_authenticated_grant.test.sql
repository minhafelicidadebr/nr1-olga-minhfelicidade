BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(7);

SELECT ok(to_regclass('public.documents') IS NOT NULL, 'documents table exists');
SELECT ok(
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.documents'::regclass),
  'documents keeps RLS enabled'
);
SELECT ok(
  has_table_privilege('authenticated', 'public.documents', 'SELECT'),
  'authenticated can list own documents under RLS'
);
SELECT ok(
  has_table_privilege('authenticated', 'public.documents', 'INSERT'),
  'authenticated can insert documents through the owner/manager RLS policy'
);
SELECT ok(
  NOT has_table_privilege('authenticated', 'public.documents', 'UPDATE'),
  'authenticated cannot update persisted documents'
);
SELECT ok(
  NOT has_table_privilege('authenticated', 'public.documents', 'DELETE'),
  'authenticated cannot delete persisted documents'
);
SELECT ok(
  NOT has_table_privilege('anon', 'public.documents', 'SELECT,INSERT,UPDATE,DELETE'),
  'anon has no direct documents privileges'
);

SELECT * FROM finish();
ROLLBACK;
