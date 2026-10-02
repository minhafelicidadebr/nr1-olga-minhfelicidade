BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(3);
-- ============================================================================
-- P2.0 — document_kind contains every kind the app generates
-- ----------------------------------------------------------------------------
-- The app-side guarantee is the typed client: KindSchema in
-- src/lib/documents.functions.ts is passed to next_document_version and to the
-- documents INSERT without casts, so `tsc` fails if it offers a kind the enum
-- lacks. This test pins the DB side: exact labels, in creation order.
-- ============================================================================

SELECT enum_has_labels(
  'public', 'document_kind',
  ARRAY[
    'drps', 'plano_acao', 'ra_nr1', 'pgr_nr1', 'inventario_riscos',
    'tcle', 'comunicado_trab', 'pgr_metodologia', 'ata_cipa',
    'controles_implantados', 'evolucao'
  ],
  'document_kind has exactly the expected labels, including evolucao'
);

-- next_document_version accepts the new kind (previously: invalid enum input).
SELECT lives_ok(
  $$ SELECT public.next_document_version(
       '00000000-0000-4000-8000-0000000000e1'::uuid, 'evolucao'::public.document_kind, NULL
     ) $$,
  'next_document_version accepts evolucao'
);

SELECT is(
  public.next_document_version(
    '00000000-0000-4000-8000-0000000000e1'::uuid, 'evolucao'::public.document_kind, NULL
  ),
  1,
  'next_document_version starts evolucao at version 1 for an org with no documents'
);

SELECT * FROM finish();
ROLLBACK;
