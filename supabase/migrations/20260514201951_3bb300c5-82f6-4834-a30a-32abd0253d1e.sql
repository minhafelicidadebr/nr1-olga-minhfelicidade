
-- Tipos de documentos auditáveis
DO $$ BEGIN
  CREATE TYPE public.document_kind AS ENUM ('drps','plano_acao','ra_nr1','pgr_nr1','inventario_riscos');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  cycle_id uuid,
  kind public.document_kind NOT NULL,
  version int NOT NULL DEFAULT 1,
  title text NOT NULL,
  storage_path text NOT NULL,
  sha256 text NOT NULL,
  byte_size int NOT NULL DEFAULT 0,
  generated_by uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS documents_org_kind_idx ON public.documents(organization_id, kind, created_at DESC);
CREATE INDEX IF NOT EXISTS documents_cycle_idx ON public.documents(cycle_id);

ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS documents_select_org ON public.documents;
CREATE POLICY documents_select_org ON public.documents
  FOR SELECT TO authenticated
  USING (organization_id = current_org());

DROP POLICY IF EXISTS documents_insert_managers ON public.documents;
CREATE POLICY documents_insert_managers ON public.documents
  FOR INSERT TO authenticated
  WITH CHECK (has_any_role(auth.uid(), organization_id, ARRAY['owner','admin','manager']::app_role[]));

-- Bucket privado para PDFs
INSERT INTO storage.buckets (id, name, public)
VALUES ('documents','documents', false)
ON CONFLICT (id) DO NOTHING;

-- Storage policies (pasta = organization_id)
DROP POLICY IF EXISTS "docs_read_org_members" ON storage.objects;
CREATE POLICY "docs_read_org_members" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'documents'
    AND (storage.foldername(name))[1] = current_org()::text
  );

DROP POLICY IF EXISTS "docs_write_managers" ON storage.objects;
CREATE POLICY "docs_write_managers" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'documents'
    AND has_any_role(
      auth.uid(),
      ((storage.foldername(name))[1])::uuid,
      ARRAY['owner','admin','manager']::app_role[]
    )
  );

-- Próxima versão por (org, kind, cycle)
CREATE OR REPLACE FUNCTION public.next_document_version(_org uuid, _kind public.document_kind, _cycle uuid)
RETURNS int LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(MAX(version),0) + 1
  FROM public.documents
  WHERE organization_id = _org AND kind = _kind
    AND ((_cycle IS NULL AND cycle_id IS NULL) OR cycle_id = _cycle);
$$;
