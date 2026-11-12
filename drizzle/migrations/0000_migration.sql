DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('control_catalog','catalog_read_all_auth'),('kb_chunks','kb_chunks_read'),('kb_documents','kb_docs_read'),
    ('sector_benchmarks','read benchmarks'),('instrument_definitions','instrument_definitions_read'),
    ('instrument_versions','instrument_versions_read'),('instrument_scales','instrument_scales_read'),
    ('instrument_dimensions','instrument_dimensions_read'),('instrument_items','instrument_items_read'),
    ('instrument_approvals','instrument_approvals_read'),('instrument_version_items','ivi_read'),
    ('risk_criteria_versions','crit_read'),('runtime_gates','runtime_gates_read'),
    ('instrument_sections','instrument_sections_read'),('scientific_approvals','scientific_approvals_read'),
    ('license_decisions','license_decisions_read')) AS t(tbl,pol)
  LOOP
    EXECUTE format('ALTER POLICY %I ON public.%I USING (auth.uid() IS NOT NULL)', r.pol, r.tbl);
  END LOOP;
END $$;