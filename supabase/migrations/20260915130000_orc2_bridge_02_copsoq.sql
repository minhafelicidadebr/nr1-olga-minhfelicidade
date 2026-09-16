-- ============================================================================
-- ORC2_BRIDGE_02_COPSOQ — canonical COPSOQ II-Br SHORT pipeline (synthetic-only)
-- ============================================================================
-- Purpose: bring the current Lovable Cloud public project up to the ORC-1/
-- ORC-2 scientific-contract target. This is the ONE gap PROVEN absent by live
-- read-only probing (docs/ORC2_PUBLIC_SCHEMA_FINGERPRINT.md): both
-- `canonical_response_submissions` and `instrument_sections` returned
-- PGRST205 "table not found" against the public project.
--
-- Forward-only, additive. Does NOT enable risk_engine, does NOT write
-- risk_scores, does NOT approve real-worker use. The instrument version
-- created here is inserted with status='in_review' and
-- usage_scope='synthetic_only' — identical governance state to the local
-- ORC-1 target. No data is marked production_approved by this migration.
--
-- Depends on ORC2_BRIDGE_01_SECURITY having run first in this project
-- (uses public.current_org(), public.has_any_role(), public.append_audit_event()
-- which that bridge (re-)grants to authenticated).
-- ============================================================================

BEGIN;

-- ── PRECONDITION ─────────────────────────────────────────────────────────────
DO $$
BEGIN
  IF to_regclass('public.instrument_versions') IS NULL THEN
    RAISE EXCEPTION 'orc2_bridge_02_precondition_failed: public.instrument_versions does not exist. Apply the instrument registry baseline (20260718130000-equivalent) first.';
  END IF;
  IF to_regclass('public.invitations') IS NULL THEN
    RAISE EXCEPTION 'orc2_bridge_02_precondition_failed: public.invitations does not exist.';
  END IF;
  IF to_regclass('public.responses') IS NULL THEN
    RAISE EXCEPTION 'orc2_bridge_02_precondition_failed: public.responses does not exist.';
  END IF;
  IF to_regprocedure('public.current_org()') IS NULL THEN
    RAISE EXCEPTION 'orc2_bridge_02_precondition_failed: public.current_org() does not exist.';
  END IF;
END $$;

-- ── Schema extensions (additive, IF NOT EXISTS throughout) ──────────────────
ALTER TABLE public.instrument_versions
  ADD COLUMN IF NOT EXISTS variant text,
  ADD COLUMN IF NOT EXISTS locale text,
  ADD COLUMN IF NOT EXISTS usage_scope text NOT NULL DEFAULT 'real_worker_blocked'
    CHECK (usage_scope IN ('synthetic_only', 'real_worker_blocked', 'real_worker_approved'));

ALTER TABLE public.instrument_scales
  ADD COLUMN IF NOT EXISTS value_role text NOT NULL DEFAULT 'score'
    CHECK (value_role IN ('score', 'category_identifier_only'));

ALTER TABLE public.instrument_dimensions
  ADD COLUMN IF NOT EXISTS position integer,
  ADD COLUMN IF NOT EXISTS score_min numeric,
  ADD COLUMN IF NOT EXISTS score_max numeric,
  ADD COLUMN IF NOT EXISTS interpretation_bands jsonb,
  ADD COLUMN IF NOT EXISTS special_handling jsonb;

ALTER TABLE public.instrument_items
  ADD COLUMN IF NOT EXISTS position integer,
  ADD COLUMN IF NOT EXISTS section_key text,
  ADD COLUMN IF NOT EXISTS required boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS score_role text NOT NULL DEFAULT 'dimension_sum'
    CHECK (score_role IN ('dimension_sum', 'occurrence_only'));

CREATE TABLE IF NOT EXISTS public.instrument_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id uuid NOT NULL REFERENCES public.instrument_versions(id) ON DELETE CASCADE,
  section_key text NOT NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  position integer NOT NULL CHECK (position > 0),
  UNIQUE (version_id, section_key),
  UNIQUE (version_id, position)
);
ALTER TABLE public.instrument_sections ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS instrument_sections_read ON public.instrument_sections;
CREATE POLICY instrument_sections_read ON public.instrument_sections
  FOR SELECT TO authenticated USING (true);

ALTER TABLE public.cycles
  ADD COLUMN IF NOT EXISTS data_classification text NOT NULL DEFAULT 'unclassified'
    CHECK (data_classification IN ('unclassified', 'synthetic', 'real_worker'));

ALTER TABLE public.responses
  ADD COLUMN IF NOT EXISTS instrument_version_id uuid
    REFERENCES public.instrument_versions(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS consent_version text,
  ADD COLUMN IF NOT EXISTS consented_at timestamptz,
  ADD COLUMN IF NOT EXISTS privacy_notice_version text,
  ADD COLUMN IF NOT EXISTS collection_context text;

ALTER TABLE public.responses DROP CONSTRAINT IF EXISTS responses_canonical_metadata_all_or_none;
ALTER TABLE public.responses ADD CONSTRAINT responses_canonical_metadata_all_or_none CHECK (
  (instrument_version_id IS NULL AND consent_version IS NULL AND consented_at IS NULL
    AND privacy_notice_version IS NULL AND collection_context IS NULL)
  OR
  (instrument_version_id IS NOT NULL AND consent_version IS NOT NULL AND consented_at IS NOT NULL
    AND privacy_notice_version IS NOT NULL AND collection_context IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_responses_cycle_instrument
  ON public.responses(cycle_id, instrument_version_id);

CREATE TABLE IF NOT EXISTS public.canonical_response_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invitation_id uuid NOT NULL REFERENCES public.invitations(id) ON DELETE CASCADE,
  idempotency_key uuid NOT NULL,
  response_id uuid NOT NULL UNIQUE REFERENCES public.responses(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (invitation_id, idempotency_key)
);
ALTER TABLE public.canonical_response_submissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.canonical_response_submissions FROM PUBLIC, anon, authenticated;
COMMENT ON TABLE public.canonical_response_submissions IS
  'Mapa sensivel de idempotencia, sem acesso de cliente. Mantido separado de responses para preservar a superficie anti-correlacao.';

REVOKE SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON TABLE public.responses FROM anon, authenticated;

-- ── Governed registry seed: in_review + synthetic_only; never production_approved
INSERT INTO public.instrument_definitions (id, code, name, description)
VALUES (
  'b2000000-0000-4000-8000-000000000001',
  'copsoq2_br_short',
  'COPSOQ II-Br — versao curta',
  'Versao brasileira curta, 40 itens e 23 dimensoes; uso sintetico enquanto governanca estiver pendente.'
)
ON CONFLICT (id) DO UPDATE SET
  code = EXCLUDED.code, name = EXCLUDED.name, description = EXCLUDED.description;

INSERT INTO public.instrument_versions (
  id, definition_id, version, status, release_hash, license, scoring, manifest,
  variant, locale, usage_scope
)
VALUES (
  'b2000000-0000-4000-8000-000000000002',
  'b2000000-0000-4000-8000-000000000001',
  '1.0.0', 'in_review',
  '6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97',
  '{"status":"GOVERNANCE_PENDING","sourcesLicense":"CC BY 4.0","commercialUseApproved":false}'::jsonb,
  '{"method":"sum_by_dimension","missingData":{"policy":"require_complete","policyStatus":"PRODUCT_POLICY_PENDING_EXTERNAL_SCIENTIFIC_CONFIRMATION"},"finalGroRisk":false}'::jsonb,
  '{"code":"copsoq2_br_short_v1","variant":"short","locale":"pt-BR","itemCount":40,"dimensionCount":23,"sourceLock":{"wordingSha256":"6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97"},"governance":{"licenseStatus":"GOVERNANCE_PENDING","productPolicy":"PRODUCT_POLICY_PENDING_EXTERNAL_SCIENTIFIC_CONFIRMATION","usageScope":"synthetic_only","privacyNoticeVersion":"copsoq2-br-short-privacy-v1","consentVersion":"copsoq2-br-short-synthetic-consent-v1","normativeBenchmark":"none_brazil_national","automaticGroConversion":false}}'::jsonb,
  'short', 'pt-BR', 'synthetic_only'
)
ON CONFLICT (id) DO UPDATE SET
  status = EXCLUDED.status,
  release_hash = EXCLUDED.release_hash,
  license = EXCLUDED.license,
  scoring = EXCLUDED.scoring,
  manifest = EXCLUDED.manifest,
  variant = EXCLUDED.variant,
  locale = EXCLUDED.locale,
  usage_scope = EXCLUDED.usage_scope;

INSERT INTO public.instrument_sections
  (version_id, section_key, title, description, position)
VALUES
  ('b2000000-0000-4000-8000-000000000002','demandas','Demandas no trabalho','Demandas quantitativas, ritmo e demandas emocionais.',1),
  ('b2000000-0000-4000-8000-000000000002','organizacao','Organizacao e conteudo do trabalho','Influencia, desenvolvimento, significado e comprometimento.',2),
  ('b2000000-0000-4000-8000-000000000002','relacoes','Relacoes interpessoais e lideranca','Previsibilidade, reconhecimento, papel, lideranca e suporte.',3),
  ('b2000000-0000-4000-8000-000000000002','interface','Interface trabalho-individuo','Satisfacao e conflito entre trabalho e familia.',4),
  ('b2000000-0000-4000-8000-000000000002','capital_social','Capital social','Confianca na gestao e justica.',5),
  ('b2000000-0000-4000-8000-000000000002','saude','Saude e bem-estar','Saude geral, burnout e estresse.',6),
  ('b2000000-0000-4000-8000-000000000002','ofensivos','Comportamentos ofensivos','Ocorrencias sem score; qualquer ocorrencia requer suporte e canal seguro.',7)
ON CONFLICT (version_id, section_key) DO UPDATE SET
  title = EXCLUDED.title, description = EXCLUDED.description, position = EXCLUDED.position;

INSERT INTO public.instrument_scales
  (version_id, scale_id, name, type, points, value_role)
VALUES
  ('b2000000-0000-4000-8000-000000000002','br_freq_risk_4_0','Frequencia — maior valor indica maior exposicao','ordinal','[{"value":4,"label":"Sempre"},{"value":3,"label":"Frequentemente"},{"value":2,"label":"As vezes"},{"value":1,"label":"Raramente"},{"value":0,"label":"Nunca"}]','score'),
  ('b2000000-0000-4000-8000-000000000002','br_freq_reverse_0_4','Frequencia — item 1B com codificacao reversa publicada','ordinal','[{"value":0,"label":"Sempre"},{"value":1,"label":"Frequentemente"},{"value":2,"label":"As vezes"},{"value":3,"label":"Raramente"},{"value":4,"label":"Nunca"}]','score'),
  ('b2000000-0000-4000-8000-000000000002','br_freq_protective_4_0','Frequencia — maior valor indica condicao mais favoravel','ordinal','[{"value":4,"label":"Sempre"},{"value":3,"label":"Frequentemente"},{"value":2,"label":"As vezes"},{"value":1,"label":"Raramente"},{"value":0,"label":"Nunca"}]','score'),
  ('b2000000-0000-4000-8000-000000000002','br_extent_protective_4_0','Extensao — maior valor indica condicao mais favoravel','ordinal','[{"value":4,"label":"Em grande parte"},{"value":3,"label":"Em boa parte"},{"value":2,"label":"De certa forma"},{"value":1,"label":"Pouco"},{"value":0,"label":"Muito pouco"}]','score'),
  ('b2000000-0000-4000-8000-000000000002','br_satisfaction_3_0','Satisfacao no trabalho','ordinal','[{"value":3,"label":"Muito satisfeito"},{"value":2,"label":"Satisfeito"},{"value":1,"label":"Insatisfeito"},{"value":0,"label":"Muito insatisfeito"}]','score'),
  ('b2000000-0000-4000-8000-000000000002','br_conflict_3_0','Conflito trabalho-familia','ordinal','[{"value":3,"label":"Sim, com certeza"},{"value":2,"label":"Sim, ate certo ponto"},{"value":1,"label":"Sim, mas muito pouco"},{"value":0,"label":"Nao, realmente nao"}]','score'),
  ('b2000000-0000-4000-8000-000000000002','br_health_4_0','Saude geral','ordinal','[{"value":4,"label":"Excelente"},{"value":3,"label":"Muito boa"},{"value":2,"label":"Boa"},{"value":1,"label":"Razoavel"},{"value":0,"label":"Ruim"}]','score'),
  ('b2000000-0000-4000-8000-000000000002','br_offensive_category','Ocorrencia nos ultimos 12 meses','ordinal','[{"value":4,"label":"Sim, diariamente"},{"value":3,"label":"Sim, semanalmente"},{"value":2,"label":"Sim, mensalmente"},{"value":1,"label":"Sim, poucas vezes"},{"value":0,"label":"Nao"}]','category_identifier_only')
ON CONFLICT (version_id, scale_id) DO UPDATE SET
  name = EXCLUDED.name, type = EXCLUDED.type, points = EXCLUDED.points, value_role = EXCLUDED.value_role;

INSERT INTO public.instrument_dimensions
  (version_id, key, label, help, polarity, position, score_min, score_max, interpretation_bands, special_handling)
VALUES
  ('b2000000-0000-4000-8000-000000000002','demandas_quantitativas','Demandas quantitativas','','negative',1,0,8,'[{"classification":"seguro","min":0,"max":3},{"classification":"atencao","min":4,"max":4},{"classification":"risco","min":5,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','ritmo_de_trabalho','Ritmo de trabalho','','negative',2,0,8,'[{"classification":"seguro","min":0,"max":3},{"classification":"atencao","min":4,"max":5},{"classification":"risco","min":6,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','demandas_emocionais','Demandas emocionais','','negative',3,0,8,'[{"classification":"seguro","min":0,"max":3},{"classification":"atencao","min":4,"max":4},{"classification":"risco","min":5,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','influencia_no_trabalho','Influencia no trabalho','','positive',4,0,8,'[{"classification":"risco","min":0,"max":3},{"classification":"atencao","min":4,"max":4},{"classification":"seguro","min":5,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','possibilidade_de_desenvolvimento','Possibilidade de desenvolvimento','','positive',5,0,8,'[{"classification":"risco","min":0,"max":3},{"classification":"atencao","min":4,"max":4},{"classification":"seguro","min":5,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','significado_do_trabalho','Significado do trabalho','','positive',6,0,8,'[{"classification":"risco","min":0,"max":4},{"classification":"atencao","min":5,"max":5},{"classification":"seguro","min":6,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','comprometimento_com_o_trabalho','Comprometimento com o trabalho','','positive',7,0,8,'[{"classification":"risco","min":0,"max":3},{"classification":"atencao","min":4,"max":4},{"classification":"seguro","min":5,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','previsibilidade','Previsibilidade','','positive',8,0,8,'[{"classification":"risco","min":0,"max":3},{"classification":"atencao","min":4,"max":4},{"classification":"seguro","min":5,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','reconhecimento','Reconhecimento','','positive',9,0,8,'[{"classification":"risco","min":0,"max":3},{"classification":"atencao","min":4,"max":4},{"classification":"seguro","min":5,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','clareza_do_papel','Clareza do papel','','positive',10,0,8,'[{"classification":"risco","min":0,"max":3},{"classification":"atencao","min":4,"max":5},{"classification":"seguro","min":6,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','qualidade_da_lideranca','Qualidade da lideranca','','positive',11,0,8,'[{"classification":"risco","min":0,"max":3},{"classification":"atencao","min":4,"max":4},{"classification":"seguro","min":5,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','suporte_social','Suporte social','','positive',12,0,8,'[{"classification":"risco","min":0,"max":3},{"classification":"atencao","min":4,"max":5},{"classification":"seguro","min":6,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','satisfacao_no_trabalho','Satisfacao no trabalho','','positive',13,0,3,'[{"classification":"risco","min":0,"max":1},{"classification":"seguro","min":2,"max":3}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','conflitos_trabalho_e_familia','Conflitos trabalho e familia','','negative',14,0,6,'[{"classification":"seguro","min":0,"max":2},{"classification":"atencao","min":3,"max":3},{"classification":"risco","min":4,"max":6}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','confianca_na_gestao','Confianca na gestao','','positive',15,0,8,'[{"classification":"risco","min":0,"max":3},{"classification":"atencao","min":4,"max":4},{"classification":"seguro","min":5,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','justica','Justica','','positive',16,0,8,'[{"classification":"risco","min":0,"max":3},{"classification":"atencao","min":4,"max":4},{"classification":"seguro","min":5,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','saude_geral','Saude geral','','positive',17,0,4,'[{"classification":"risco","min":0,"max":1},{"classification":"atencao","min":2,"max":2},{"classification":"seguro","min":3,"max":4}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','sintomas_de_burnout','Sintomas de burnout','','negative',18,0,8,'[{"classification":"seguro","min":0,"max":2},{"classification":"atencao","min":3,"max":3},{"classification":"risco","min":4,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','sintomas_de_estresse','Sintomas de estresse','','negative',19,0,8,'[{"classification":"seguro","min":0,"max":2},{"classification":"atencao","min":3,"max":3},{"classification":"risco","min":4,"max":8}]',NULL),
  ('b2000000-0000-4000-8000-000000000002','atencao_sexual_indesejada','Atencao sexual indesejada','','negative',20,NULL,NULL,NULL,'{"kind":"offensive_occurrence","noOccurrenceValue":0}'),
  ('b2000000-0000-4000-8000-000000000002','ameacas_de_violencia','Ameacas de violencia','','negative',21,NULL,NULL,NULL,'{"kind":"offensive_occurrence","noOccurrenceValue":0}'),
  ('b2000000-0000-4000-8000-000000000002','violencia_fisica','Violencia fisica','','negative',22,NULL,NULL,NULL,'{"kind":"offensive_occurrence","noOccurrenceValue":0}'),
  ('b2000000-0000-4000-8000-000000000002','bullying','Bullying','','negative',23,NULL,NULL,NULL,'{"kind":"offensive_occurrence","noOccurrenceValue":0}')
ON CONFLICT (version_id, key) DO UPDATE SET
  label = EXCLUDED.label, help = EXCLUDED.help, polarity = EXCLUDED.polarity,
  position = EXCLUDED.position, score_min = EXCLUDED.score_min, score_max = EXCLUDED.score_max,
  interpretation_bands = EXCLUDED.interpretation_bands, special_handling = EXCLUDED.special_handling;

INSERT INTO public.instrument_items
  (version_id, item_id, dimension_key, text, scale_id, reverse_scored, position, section_key, required, score_role)
VALUES
  ('b2000000-0000-4000-8000-000000000002','1A','demandas_quantitativas','Voce atrasa a entrega do seu trabalho?','br_freq_risk_4_0',false,1,'demandas',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','1B','demandas_quantitativas','O tempo para realizar as suas tarefas no trabalho e suficiente?','br_freq_reverse_0_4',true,2,'demandas',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','2A','ritmo_de_trabalho','E necessario manter um ritmo acelerado no trabalho?','br_freq_risk_4_0',false,3,'demandas',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','2B','ritmo_de_trabalho','Voce trabalha em ritmo acelerado ao longo de toda jornada?','br_freq_risk_4_0',false,4,'demandas',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','3A','demandas_emocionais','Seu trabalho coloca voce em situacoes emocionalmente desgastantes?','br_freq_risk_4_0',false,5,'demandas',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','3B','demandas_emocionais','Voce tem que lidar com os problemas pessoais de outras pessoas como parte do seu trabalho?','br_freq_risk_4_0',false,6,'demandas',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','4A','influencia_no_trabalho','Voce tem um alto grau de influencia nas decisoes sobre o seu trabalho?','br_freq_protective_4_0',false,7,'organizacao',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','4B','influencia_no_trabalho','Voce pode interferir na quantidade de trabalho atribuida a voce?','br_freq_protective_4_0',false,8,'organizacao',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','5A','possibilidade_de_desenvolvimento','Voce tem a possibilidade de aprender coisas novas atraves do seu trabalho?','br_extent_protective_4_0',false,9,'organizacao',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','5B','possibilidade_de_desenvolvimento','O seu trabalho exige que voce tome iniciativas?','br_extent_protective_4_0',false,10,'organizacao',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','6A','significado_do_trabalho','O seu trabalho e significativo?','br_extent_protective_4_0',false,11,'organizacao',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','6B','significado_do_trabalho','Voce sente que o trabalho que voce faz e importante?','br_extent_protective_4_0',false,12,'organizacao',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','7A','comprometimento_com_o_trabalho','Voce sente que o seu local de trabalho e muito importante para voce?','br_extent_protective_4_0',false,13,'organizacao',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','7B','comprometimento_com_o_trabalho','Voce recomendaria a um amigo que se candidatasse a uma vaga no seu local de trabalho?','br_extent_protective_4_0',false,14,'organizacao',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','8A','previsibilidade','No seu local de trabalho, voce e informado antecipadamente sobre decisoes importantes, mudancas ou planos para o futuro?','br_extent_protective_4_0',false,15,'relacoes',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','8B','previsibilidade','Voce recebe toda a informacao necessaria para fazer bem o seu trabalho?','br_extent_protective_4_0',false,16,'relacoes',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','9A','reconhecimento','O seu trabalho e reconhecido e valorizado pelos seus superiores?','br_extent_protective_4_0',false,17,'relacoes',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','9B','reconhecimento','Voce e tratado de forma justa no seu local de trabalho?','br_extent_protective_4_0',false,18,'relacoes',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','10A','clareza_do_papel','O seu trabalho tem objetivos/metas claros(as)?','br_extent_protective_4_0',false,19,'relacoes',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','10B','clareza_do_papel','Voce sabe exatamente o que se espera de voce no trabalho?','br_extent_protective_4_0',false,20,'relacoes',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','11A','qualidade_da_lideranca','Voce diria que o seu superior imediato da alta prioridade para a satisfacao com trabalho?','br_extent_protective_4_0',false,21,'relacoes',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','11B','qualidade_da_lideranca','Voce diria que o seu superior imediato e bom no planejamento do trabalho?','br_extent_protective_4_0',false,22,'relacoes',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','12A','suporte_social','Com que frequencia o seu superior imediato esta disposto a ouvir os seus problemas no trabalho?','br_freq_protective_4_0',false,23,'relacoes',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','12B','suporte_social','Com que frequencia voce recebe ajuda e suporte do seu superior imediato?','br_freq_protective_4_0',false,24,'relacoes',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','13','satisfacao_no_trabalho','Qual o seu nivel de satisfacao com o seu trabalho como um todo, considerando todos os aspectos?','br_satisfaction_3_0',false,25,'interface',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','14A','conflitos_trabalho_e_familia','Voce sente que o seu trabalho consome tanto sua energia que ele tem um efeito negativo na sua vida particular?','br_conflict_3_0',false,26,'interface',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','14B','conflitos_trabalho_e_familia','Voce sente que o seu trabalho ocupa tanto tempo que ele tem um efeito negativo na sua vida particular?','br_conflict_3_0',false,27,'interface',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','15A','confianca_na_gestao','Voce pode confiar nas informacoes que vem dos seus superiores?','br_extent_protective_4_0',false,28,'capital_social',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','15B','confianca_na_gestao','Os seus superiores confiam que os funcionarios farao bem seu trabalho?','br_extent_protective_4_0',false,29,'capital_social',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','16A','justica','Os conflitos sao resolvidos de forma justa?','br_extent_protective_4_0',false,30,'capital_social',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','16B','justica','O trabalho e distribuido de forma justa?','br_extent_protective_4_0',false,31,'capital_social',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','17','saude_geral','Em geral, voce diria que a sua saude e:','br_health_4_0',false,32,'saude',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','18A','sintomas_de_burnout','Com que frequencia voce tem se sentido fisicamente esgotado?','br_freq_risk_4_0',false,33,'saude',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','18B','sintomas_de_burnout','Com que frequencia voce tem se sentido emocionalmente esgotado?','br_freq_risk_4_0',false,34,'saude',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','19A','sintomas_de_estresse','Com que frequencia voce tem se sentido estressado?','br_freq_risk_4_0',false,35,'saude',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','19B','sintomas_de_estresse','Com que frequencia voce tem se sentido irritado?','br_freq_risk_4_0',false,36,'saude',true,'dimension_sum'),
  ('b2000000-0000-4000-8000-000000000002','20','atencao_sexual_indesejada','Voce foi exposto a atencao sexual indesejada no seu local de trabalho durante os ultimos 12 meses?','br_offensive_category',false,37,'ofensivos',true,'occurrence_only'),
  ('b2000000-0000-4000-8000-000000000002','21','ameacas_de_violencia','Voce foi exposto a ameacas de violencia no seu local de trabalho nos ultimos 12 meses?','br_offensive_category',false,38,'ofensivos',true,'occurrence_only'),
  ('b2000000-0000-4000-8000-000000000002','22','violencia_fisica','Voce foi exposto a violencia fisica em seu local de trabalho durante os ultimos 12 meses?','br_offensive_category',false,39,'ofensivos',true,'occurrence_only'),
  ('b2000000-0000-4000-8000-000000000002','23','bullying','Voce foi exposto a bullying no seu local de trabalho nos ultimos 12 meses?','br_offensive_category',false,40,'ofensivos',true,'occurrence_only')
ON CONFLICT (version_id, item_id) DO UPDATE SET
  dimension_key = EXCLUDED.dimension_key, text = EXCLUDED.text, scale_id = EXCLUDED.scale_id,
  reverse_scored = EXCLUDED.reverse_scored, position = EXCLUDED.position,
  section_key = EXCLUDED.section_key, required = EXCLUDED.required, score_role = EXCLUDED.score_role;

CREATE OR REPLACE FUNCTION public.submit_canonical_response(
  _token text,
  _answers jsonb,
  _consent_granted boolean,
  _consent_version text,
  _consented_at timestamptz,
  _privacy_notice_version text,
  _idempotency_key uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inv public.invitations%ROWTYPE;
  cyc record;
  ver record;
  existing_response uuid;
  new_response uuid;
  kv record;
  submitted_count integer;
  allowed_count integer;
  value_allowed boolean;
  expected_consent text;
  expected_privacy text;
  rl_limit constant integer := 30;
  rl_window constant interval := '1 minute';
BEGIN
  IF _token IS NULL OR _idempotency_key IS NULL THEN RAISE EXCEPTION 'invalid_request'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext(_token));

  SELECT * INTO inv FROM public.invitations WHERE token = _token FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'invalid_token'; END IF;

  SELECT response_id INTO existing_response
  FROM public.canonical_response_submissions
  WHERE invitation_id = inv.id AND idempotency_key = _idempotency_key;
  IF existing_response IS NOT NULL THEN RETURN existing_response; END IF;

  IF inv.expires_at IS NOT NULL AND inv.expires_at < now() THEN RAISE EXCEPTION 'expired'; END IF;
  IF inv.uses >= inv.max_uses THEN RAISE EXCEPTION 'exhausted'; END IF;

  SELECT c.id, c.organization_id, c.instrument_version_id, c.status, c.data_classification
  INTO cyc FROM public.cycles c WHERE c.id = inv.cycle_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'cycle_not_found'; END IF;
  IF cyc.organization_id IS DISTINCT FROM inv.organization_id THEN RAISE EXCEPTION 'tenant_mismatch'; END IF;
  IF cyc.status::text <> 'open' THEN RAISE EXCEPTION 'cycle_not_open'; END IF;
  IF cyc.data_classification <> 'synthetic' THEN RAISE EXCEPTION 'real_worker_collection_blocked'; END IF;
  IF cyc.instrument_version_id IS NULL THEN RAISE EXCEPTION 'instrument_version_required'; END IF;

  SELECT v.status::text AS status, v.usage_scope, v.manifest, d.code
  INTO ver
  FROM public.instrument_versions v
  JOIN public.instrument_definitions d ON d.id = v.definition_id
  WHERE v.id = cyc.instrument_version_id;
  IF NOT FOUND OR ver.code <> 'copsoq2_br_short' THEN RAISE EXCEPTION 'canonical_instrument_required'; END IF;
  IF ver.status <> 'in_review' OR ver.usage_scope <> 'synthetic_only' THEN
    RAISE EXCEPTION 'instrument_governance_blocked';
  END IF;
  IF ver.manifest #>> '{governance,licenseStatus}' <> 'GOVERNANCE_PENDING'
     OR ver.manifest #>> '{governance,productPolicy}' <> 'PRODUCT_POLICY_PENDING_EXTERNAL_SCIENTIFIC_CONFIRMATION'
     OR coalesce((ver.manifest #>> '{governance,automaticGroConversion}')::boolean, true) THEN
    RAISE EXCEPTION 'instrument_governance_mismatch';
  END IF;

  expected_consent := ver.manifest #>> '{governance,consentVersion}';
  expected_privacy := ver.manifest #>> '{governance,privacyNoticeVersion}';
  IF _consent_granted IS DISTINCT FROM true
     OR _consent_version IS DISTINCT FROM expected_consent
     OR _privacy_notice_version IS DISTINCT FROM expected_privacy
     OR _consented_at IS NULL
     OR _consented_at > now() + interval '5 minutes'
     OR _consented_at < now() - interval '24 hours' THEN
    RAISE EXCEPTION 'invalid_consent';
  END IF;

  IF _answers IS NULL OR jsonb_typeof(_answers) <> 'object' THEN
    RAISE EXCEPTION 'invalid_payload';
  END IF;
  IF pg_column_size(_answers) > 16384 THEN RAISE EXCEPTION 'invalid_payload_size'; END IF;
  SELECT count(*) INTO submitted_count FROM jsonb_object_keys(_answers);
  SELECT count(*) INTO allowed_count
  FROM public.instrument_items
  WHERE version_id = cyc.instrument_version_id AND required;
  IF allowed_count <> 40 OR submitted_count <> allowed_count THEN
    RAISE EXCEPTION 'incomplete_answers';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.instrument_items i
    WHERE i.version_id = cyc.instrument_version_id AND i.required AND NOT (_answers ? i.item_id)
  ) THEN RAISE EXCEPTION 'incomplete_answers'; END IF;

  FOR kv IN SELECT key, value FROM jsonb_each(_answers) LOOP
    IF jsonb_typeof(kv.value) <> 'number' THEN RAISE EXCEPTION 'invalid_scale_value: %', kv.key; END IF;
    SELECT EXISTS (
      SELECT 1
      FROM public.instrument_items i
      JOIN public.instrument_scales s
        ON s.version_id = i.version_id AND s.scale_id = i.scale_id
      CROSS JOIN LATERAL jsonb_array_elements(s.points) point
      WHERE i.version_id = cyc.instrument_version_id
        AND i.item_id = kv.key
        AND (point ->> 'value')::numeric = (kv.value)::numeric
    ) INTO value_allowed;
    IF NOT value_allowed THEN RAISE EXCEPTION 'invalid_scale_value: %', kv.key; END IF;
  END LOOP;

  IF inv.rl_window_start IS NULL OR inv.rl_window_start < now() - rl_window THEN
    UPDATE public.invitations SET rl_window_start = now(), rl_count = 1 WHERE id = inv.id;
  ELSIF inv.rl_count >= rl_limit THEN
    RAISE EXCEPTION 'rate_limited';
  ELSE
    UPDATE public.invitations SET rl_count = rl_count + 1 WHERE id = inv.id;
  END IF;

  INSERT INTO public.responses (
    cycle_id, unit_id, answers, instrument_version_id, consent_version,
    consented_at, privacy_notice_version, collection_context
  ) VALUES (
    inv.cycle_id, inv.unit_id, _answers, cyc.instrument_version_id, _consent_version,
    _consented_at, _privacy_notice_version, 'synthetic'
  ) RETURNING id INTO new_response;

  INSERT INTO public.canonical_response_submissions (invitation_id, idempotency_key, response_id)
  VALUES (inv.id, _idempotency_key, new_response);
  UPDATE public.invitations SET uses = uses + 1 WHERE id = inv.id;
  RETURN new_response;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_canonical_response(text,jsonb,boolean,text,timestamptz,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_canonical_response(text,jsonb,boolean,text,timestamptz,text,uuid)
  TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.copsoq_br_short_cycle_aggregate(_cycle_id uuid)
RETURNS TABLE (
  dimension_position integer,
  dimension_key text,
  dimension_label text,
  signal_kind text,
  mean_score numeric,
  source_min numeric,
  source_max numeric,
  interpretation text,
  occurrence_present boolean,
  guidance text,
  n_responses integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_version_id uuid;
  response_count integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'forbidden_or_not_found'; END IF;
  SELECT c.instrument_version_id INTO v_version_id
  FROM public.cycles c
  WHERE c.id = _cycle_id
    AND c.organization_id = public.current_org()
    AND c.data_classification = 'synthetic';
  IF v_version_id IS NULL THEN RAISE EXCEPTION 'forbidden_or_not_found'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.instrument_versions v
    JOIN public.instrument_definitions d ON d.id = v.definition_id
    WHERE v.id = v_version_id AND d.code = 'copsoq2_br_short'
  ) THEN RAISE EXCEPTION 'canonical_instrument_required'; END IF;

  SELECT count(*)::integer INTO response_count
  FROM public.responses r
  WHERE r.cycle_id = _cycle_id AND r.instrument_version_id = v_version_id;
  IF response_count < 5 THEN RETURN; END IF;

  RETURN QUERY
  WITH per_response AS (
    SELECT
      d.position,
      d.key,
      d.label,
      d.score_min,
      d.score_max,
      r.id AS response_id,
      sum((r.answers ->> i.item_id)::numeric) AS raw_score
    FROM public.responses r
    JOIN public.instrument_dimensions d ON d.version_id = v_version_id
    JOIN public.instrument_items i
      ON i.version_id = d.version_id
     AND i.dimension_key = d.key
     AND i.score_role = 'dimension_sum'
    WHERE r.cycle_id = _cycle_id
      AND r.instrument_version_id = v_version_id
    GROUP BY d.position, d.key, d.label, d.score_min, d.score_max, r.id
  ), signals AS (
    SELECT
      p.position,
      p.key,
      p.label,
      'dimension_sum_mean'::text AS kind,
      round(avg(p.raw_score), 2) AS aggregate_score,
      p.score_min,
      p.score_max,
      NULL::boolean AS occurred,
      'Sinal agregado COPSOQ; nao e risco GRO e os cortes publicados se aplicam ao score individual.'::text AS guidance
    FROM per_response p
    GROUP BY p.position, p.key, p.label, p.score_min, p.score_max
    UNION ALL
    SELECT
      d.position,
      d.key,
      d.label,
      'offensive_occurrence'::text,
      NULL::numeric,
      NULL::numeric,
      NULL::numeric,
      bool_or((r.answers ->> i.item_id)::numeric <> 0),
      'Qualquer ocorrencia e inaceitavel; ofereca suporte e canais seguros e nao retaliatorios de relato.'::text
    FROM public.responses r
    JOIN public.instrument_dimensions d
      ON d.version_id = v_version_id AND d.special_handling ->> 'kind' = 'offensive_occurrence'
    JOIN public.instrument_items i
      ON i.version_id = d.version_id AND i.dimension_key = d.key AND i.score_role = 'occurrence_only'
    WHERE r.cycle_id = _cycle_id AND r.instrument_version_id = v_version_id
    GROUP BY d.position, d.key, d.label
  )
  SELECT
    s.position, s.key, s.label, s.kind, s.aggregate_score, s.score_min, s.score_max,
    NULL::text, s.occurred, s.guidance, response_count
  FROM signals s
  ORDER BY s.position;
END;
$$;

REVOKE ALL ON FUNCTION public.copsoq_br_short_cycle_aggregate(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.copsoq_br_short_cycle_aggregate(uuid) TO authenticated;

-- Converge sensitive ACL after adding the idempotency surface.
REVOKE SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON TABLE public.responses, public.canonical_response_submissions
  FROM anon, authenticated;

REVOKE SELECT, INSERT, UPDATE, DELETE
  ON TABLE public.organizations, public.profiles, public.units, public.cycles,
    public.gro_responsibilities, public.preliminary_risks, public.participation_plans
  FROM anon;

REVOKE INSERT, DELETE ON TABLE public.organizations, public.profiles FROM authenticated;
REVOKE DELETE ON TABLE public.gro_responsibilities, public.preliminary_risks FROM authenticated;

REVOKE ALL PRIVILEGES ON TABLE public.instrument_sections FROM anon, authenticated;
GRANT SELECT ON TABLE public.instrument_sections TO authenticated;
REVOKE ALL PRIVILEGES ON TABLE public.canonical_response_submissions FROM anon, authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL PRIVILEGES ON TABLES FROM anon, authenticated;

DO $$
BEGIN
  EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public '
       || 'REVOKE ALL PRIVILEGES ON TABLES FROM anon, authenticated';
EXCEPTION WHEN insufficient_privilege OR undefined_object THEN
  RAISE NOTICE 'Nao foi possivel convergir default ACL de supabase_admin; default ACL de postgres permanece fail-closed.';
END $$;

-- ── POSTCONDITION CHECKS ─────────────────────────────────────────────────────
DO $$
DECLARE
  v_item_count integer;
  v_dimension_count integer;
BEGIN
  IF to_regclass('public.canonical_response_submissions') IS NULL THEN
    RAISE EXCEPTION 'orc2_bridge_02_postcondition_failed: canonical_response_submissions still missing';
  END IF;
  IF to_regclass('public.instrument_sections') IS NULL THEN
    RAISE EXCEPTION 'orc2_bridge_02_postcondition_failed: instrument_sections still missing';
  END IF;

  SELECT count(*) INTO v_item_count FROM public.instrument_items
    WHERE version_id = 'b2000000-0000-4000-8000-000000000002';
  IF v_item_count <> 40 THEN
    RAISE EXCEPTION 'orc2_bridge_02_postcondition_failed: expected 40 canonical items, found %', v_item_count;
  END IF;

  SELECT count(*) INTO v_dimension_count FROM public.instrument_dimensions
    WHERE version_id = 'b2000000-0000-4000-8000-000000000002';
  IF v_dimension_count <> 23 THEN
    RAISE EXCEPTION 'orc2_bridge_02_postcondition_failed: expected 23 canonical dimensions, found %', v_dimension_count;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.instrument_versions
    WHERE id = 'b2000000-0000-4000-8000-000000000002' AND status = 'production_approved'
  ) THEN
    RAISE EXCEPTION 'orc2_bridge_02_postcondition_failed: canonical instrument must never be production_approved by this bridge';
  END IF;

  IF has_table_privilege('anon', 'public.canonical_response_submissions', 'SELECT') THEN
    RAISE EXCEPTION 'orc2_bridge_02_postcondition_failed: anon can read canonical_response_submissions';
  END IF;
END $$;

COMMIT;
