
-- 1) Extend cycle_instrument enum to include SRQ-20
ALTER TYPE cycle_instrument ADD VALUE IF NOT EXISTS 'srq20';

-- 2) Control catalog (global, read-only seed for all authenticated users)
CREATE TABLE IF NOT EXISTS public.control_catalog (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  category text NOT NULL,
  title text NOT NULL,
  description text,
  dimensions text[] NOT NULL DEFAULT ARRAY[]::text[],
  control_level text NOT NULL DEFAULT 'administrative',
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.control_catalog TO authenticated;
GRANT ALL ON public.control_catalog TO service_role;

ALTER TABLE public.control_catalog ENABLE ROW LEVEL SECURITY;

CREATE POLICY "catalog_read_all_auth" ON public.control_catalog
  FOR SELECT TO authenticated USING (true);

-- 3) Organization-declared controls
CREATE TABLE IF NOT EXISTS public.org_controls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  control_key text,                           -- references control_catalog.key when standard
  custom_label text,                          -- when custom (control_key NULL)
  custom_dimensions text[] NOT NULL DEFAULT ARRAY[]::text[],
  notes text,
  adopted_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  CONSTRAINT org_controls_kind_chk
    CHECK ((control_key IS NOT NULL) <> (custom_label IS NOT NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS org_controls_org_key_uidx
  ON public.org_controls(organization_id, control_key) WHERE control_key IS NOT NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.org_controls TO authenticated;
GRANT ALL ON public.org_controls TO service_role;

ALTER TABLE public.org_controls ENABLE ROW LEVEL SECURITY;

CREATE POLICY "org_controls_select_org" ON public.org_controls
  FOR SELECT TO authenticated USING (organization_id = current_org());

CREATE POLICY "org_controls_write_managers" ON public.org_controls
  FOR ALL TO authenticated
  USING (has_any_role(auth.uid(), organization_id, ARRAY['owner','admin','manager']::app_role[]))
  WITH CHECK (has_any_role(auth.uid(), organization_id, ARRAY['owner','admin','manager']::app_role[]));

-- 4) Seed the 27 standard controls (6 categories)
INSERT INTO public.control_catalog (key, category, title, description, dimensions, control_level, sort_order) VALUES
  -- Governança
  ('gov_psicossocial_policy','governanca','Política de gestão de riscos psicossociais','Política formal aprovada com escopo NR-01.',ARRAY['justica','previsibilidade'],'administrative',10),
  ('gov_comite_sst','governanca','Comitê de SST com pauta psicossocial','Reuniões periódicas com pauta dedicada.',ARRAY['influencia','previsibilidade'],'administrative',20),
  ('gov_codigo_conduta','governanca','Código de conduta formalizado','Documento assinado por todos os colaboradores.',ARRAY['comportamentos_ofensivos','justica'],'administrative',30),
  ('gov_canal_denuncias','governanca','Canal de denúncias / ouvidoria','Canal anônimo independente para relatos.',ARRAY['comportamentos_ofensivos','justica','confianca_vertical'],'administrative',40),
  ('gov_lgpd','governanca','Programa LGPD ativo','Tratamento de dados pessoais conforme LGPD.',ARRAY['previsibilidade','confianca_vertical'],'administrative',50),
  -- Comunicação
  ('com_endomarketing','comunicacao','Plano de endomarketing','Comunicação interna estruturada.',ARRAY['previsibilidade','significado'],'administrative',60),
  ('com_feedback_360','comunicacao','Feedback 360º contínuo','Ciclos formais de feedback.',ARRAY['reconhecimento','qualidade_lideranca'],'administrative',70),
  ('com_reunioes_one_on_one','comunicacao','One-on-one regular líder-liderado','Cadência mínima quinzenal.',ARRAY['qualidade_lideranca','apoio_social_supervisor'],'administrative',80),
  ('com_pesquisa_clima','comunicacao','Pesquisa de clima anual','Pesquisa interna com plano de ação publicado.',ARRAY['confianca_vertical','justica'],'administrative',90),
  -- Saúde
  ('sau_eap','saude','EAP — Programa de Apoio ao Empregado','Atendimento psicológico confidencial.',ARRAY['burnout','sintomas_estresse','exigencias_emocionais'],'administrative',100),
  ('sau_ginastica','saude','Ginástica laboral / ergonomia ativa','Programa estruturado.',ARRAY['sintomas_estresse','exigencias_fisicas'],'engineering',110),
  ('sau_telemedicina','saude','Telemedicina / convênio saúde mental','Cobertura ativa para saúde mental.',ARRAY['burnout','sintomas_estresse'],'administrative',120),
  ('sau_pcmso','saude','PCMSO com avaliação psicossocial','Exames ocupacionais integrados.',ARRAY['burnout','sintomas_estresse'],'administrative',130),
  ('sau_pausas','saude','Política de pausas obrigatórias','Pausas regulares em postos críticos.',ARRAY['ritmo_trabalho','exigencias_quantitativas'],'engineering',140),
  -- Liderança
  ('lid_treinamento_liderancas','lideranca','Treinamento contínuo de lideranças','Capacitação anual em gestão de pessoas.',ARRAY['qualidade_lideranca','apoio_social_supervisor'],'administrative',150),
  ('lid_avaliacao_liderancas','lideranca','Avaliação 360º das lideranças','Avaliação formal dos gestores.',ARRAY['qualidade_lideranca','justica'],'administrative',160),
  ('lid_mentoring','lideranca','Programa de mentoria','Mentoria estruturada interna ou externa.',ARRAY['apoio_social_colegas','possibilidades_desenvolvimento'],'administrative',170),
  -- Desenvolvimento
  ('dev_pdi','desenvolvimento','PDI individual estruturado','Plano de desenvolvimento documentado por colaborador.',ARRAY['possibilidades_desenvolvimento','significado'],'administrative',180),
  ('dev_universidade_corporativa','desenvolvimento','Universidade corporativa / LMS','Trilhas de aprendizagem ativas.',ARRAY['possibilidades_desenvolvimento'],'administrative',190),
  ('dev_carreira_y','desenvolvimento','Plano de carreira em Y','Carreira técnica e gerencial paralelas.',ARRAY['possibilidades_desenvolvimento','reconhecimento'],'administrative',200),
  ('dev_bolsas_estudo','desenvolvimento','Auxílio educação / bolsas','Subsídio formal para qualificação.',ARRAY['possibilidades_desenvolvimento','reconhecimento'],'administrative',210),
  -- Organização
  ('org_horario_flexivel','organizacao','Horário flexível / banco de horas','Política formal de flexibilidade.',ARRAY['conflito_trabalho_familia','influencia'],'administrative',220),
  ('org_home_office_hibrido','organizacao','Home-office ou modelo híbrido','Política formal.',ARRAY['conflito_trabalho_familia','influencia'],'administrative',230),
  ('org_dimensionamento','organizacao','Estudo de dimensionamento de equipe','Revisão periódica de carga por posto.',ARRAY['exigencias_quantitativas','ritmo_trabalho'],'engineering',240),
  ('org_metas_smart','organizacao','Metas SMART e revisão trimestral','Gestão por objetivos transparente.',ARRAY['previsibilidade','exigencias_quantitativas'],'administrative',250),
  ('org_rotacao_funcoes','organizacao','Rotação de funções em postos críticos','Reduz exposição contínua.',ARRAY['exigencias_emocionais','sintomas_estresse'],'administrative',260),
  ('org_planejamento_jornada','organizacao','Planejamento de jornada com folga psicológica','Bloqueios obrigatórios na agenda.',ARRAY['exigencias_quantitativas','burnout'],'administrative',270)
ON CONFLICT (key) DO NOTHING;

-- 5) Divergence computation function
CREATE OR REPLACE FUNCTION public.compute_control_divergences(_org uuid DEFAULT NULL)
RETURNS TABLE(
  control_label text,
  category text,
  dimension text,
  cycle_id uuid,
  cycle_name text,
  mean_score numeric,
  risk_level int,
  severity_msg text
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  WITH org AS (
    SELECT COALESCE(_org, current_org()) AS id
  ),
  last_cycle AS (
    SELECT id, name FROM public.cycles
    WHERE organization_id = (SELECT id FROM org)
      AND status = 'closed'
    ORDER BY updated_at DESC LIMIT 1
  ),
  declared AS (
    SELECT
      COALESCE(cc.title, oc.custom_label)         AS label,
      COALESCE(cc.category, 'personalizado')      AS category,
      COALESCE(cc.dimensions, oc.custom_dimensions) AS dims
    FROM public.org_controls oc
    LEFT JOIN public.control_catalog cc ON cc.key = oc.control_key
    WHERE oc.organization_id = (SELECT id FROM org)
  )
  SELECT
    d.label,
    d.category,
    rs.dimension,
    lc.id,
    lc.name,
    rs.mean_score,
    rs.risk_level,
    'Controle declarado mas dimensão em risco crítico — revisar eficácia e adesão.'::text
  FROM declared d
  JOIN last_cycle lc ON true
  JOIN public.risk_scores rs
    ON rs.cycle_id = lc.id
   AND rs.dimension = ANY(d.dims)
   AND rs.risk_level >= 15  -- prob×sev alto (≥ 15 ⇒ zona vermelha AIHA)
  ORDER BY rs.risk_level DESC, d.label;
$$;

GRANT EXECUTE ON FUNCTION public.compute_control_divergences(uuid) TO authenticated;
