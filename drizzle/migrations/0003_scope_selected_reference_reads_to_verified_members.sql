DO $migration$
DECLARE
  selected record;
BEGIN
  FOR selected IN SELECT * FROM (VALUES
    ('instrument_definitions', 'instrument_definitions_read'),
    ('sector_benchmarks', 'read benchmarks'),
    ('instrument_sections', 'instrument_sections_read'),
    ('instrument_items', 'instrument_items_read'),
    ('risk_criteria_versions', 'crit_read'),
    ('control_catalog', 'catalog_read_all_auth'),
    ('kb_chunks', 'kb_chunks_read'),
    ('instrument_version_items', 'ivi_read'),
    ('instrument_dimensions', 'instrument_dimensions_read'),
    ('instrument_versions', 'instrument_versions_read'),
    ('instrument_scales', 'instrument_scales_read'),
    ('kb_documents', 'kb_docs_read')
  ) AS policies(table_name, policy_name)
  LOOP
    EXECUTE format(
      'ALTER POLICY %I ON public.%I TO authenticated USING (
        (select public.is_platform_admin((select auth.uid())))
        OR (select public.has_any_role(
          (select auth.uid()),
          (select public.current_org()),
          ARRAY[''owner''::public.app_role, ''admin''::public.app_role,
                ''dpo''::public.app_role, ''manager''::public.app_role,
                ''viewer''::public.app_role, ''respondent''::public.app_role]
        ))
      )', selected.policy_name, selected.table_name
    );
  END LOOP;
END
$migration$;

ALTER POLICY runtime_gates_read ON public.runtime_gates TO authenticated
USING ((select public.is_platform_admin((select auth.uid()))));

ALTER POLICY instrument_approvals_read ON public.instrument_approvals TO authenticated
USING ((select public.is_platform_admin((select auth.uid()))));

ALTER POLICY license_decisions_read ON public.license_decisions TO authenticated
USING (
  decision_by = (select auth.uid())
  OR (select public.is_platform_admin((select auth.uid())))
);
