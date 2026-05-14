
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS public.kb_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_key text UNIQUE NOT NULL,
  title text NOT NULL,
  url text NOT NULL,
  version text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kb_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.kb_documents(id) ON DELETE CASCADE,
  ord int NOT NULL,
  heading text,
  content text NOT NULL,
  tokens int NOT NULL DEFAULT 0,
  embedding vector(1536),
  tsv tsvector GENERATED ALWAYS AS (to_tsvector('portuguese', coalesce(heading,'') || ' ' || content)) STORED,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS kb_chunks_tsv_idx ON public.kb_chunks USING GIN(tsv);
CREATE INDEX IF NOT EXISTS kb_chunks_doc_ord_idx ON public.kb_chunks(document_id, ord);

ALTER TABLE public.kb_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kb_chunks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS kb_docs_read ON public.kb_documents;
CREATE POLICY kb_docs_read ON public.kb_documents FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS kb_chunks_read ON public.kb_chunks;
CREATE POLICY kb_chunks_read ON public.kb_chunks FOR SELECT TO authenticated USING (true);

-- Busca semântica top-K
CREATE OR REPLACE FUNCTION public.match_kb_chunks(
  query_embedding vector(1536),
  match_count int DEFAULT 5
) RETURNS TABLE (
  chunk_id uuid, document_id uuid, heading text, content text,
  source_title text, source_url text, similarity float
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c.id, c.document_id, c.heading, c.content,
         d.title, d.url,
         1 - (c.embedding <=> query_embedding) AS similarity
  FROM public.kb_chunks c
  JOIN public.kb_documents d ON d.id = c.document_id
  WHERE c.embedding IS NOT NULL
  ORDER BY c.embedding <=> query_embedding
  LIMIT match_count;
$$;

-- Fallback BM25-like via tsvector
CREATE OR REPLACE FUNCTION public.search_kb_chunks_text(
  q text, match_count int DEFAULT 5
) RETURNS TABLE (
  chunk_id uuid, document_id uuid, heading text, content text,
  source_title text, source_url text, similarity float
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c.id, c.document_id, c.heading, c.content,
         d.title, d.url,
         ts_rank(c.tsv, plainto_tsquery('portuguese', q))::float AS similarity
  FROM public.kb_chunks c
  JOIN public.kb_documents d ON d.id = c.document_id
  WHERE c.tsv @@ plainto_tsquery('portuguese', q)
  ORDER BY similarity DESC
  LIMIT match_count;
$$;

CREATE OR REPLACE FUNCTION public.kb_chunks_pending_embeddings()
RETURNS int LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(*)::int FROM public.kb_chunks WHERE embedding IS NULL;
$$;

-- Seed corpus
INSERT INTO public.kb_documents (source_key, title, url, version) VALUES
  ('nr-1',     'NR-1 — Disposições Gerais e Gerenciamento de Riscos Ocupacionais', 'https://www.gov.br/trabalho-e-emprego/pt-br/assuntos/inspecao-do-trabalho/seguranca-e-saude-no-trabalho/normas-regulamentadoras/nr-01-atualizada-2024.pdf', 'Portaria MTE 1.419/2024'),
  ('iso-45003','ISO 45003:2021 — Psychological health and safety at work',          'https://www.iso.org/standard/64283.html', '2021'),
  ('mte-2026', 'Guia MTE 2026 — Avaliação e Gestão de Riscos Psicossociais',        'https://www.gov.br/trabalho-e-emprego', '2026'),
  ('copsoq-pt','COPSOQ II — Manual Português',                                       'https://copsoq.pt', '2013')
ON CONFLICT (source_key) DO NOTHING;

INSERT INTO public.kb_chunks (document_id, ord, heading, content) VALUES
  ((SELECT id FROM public.kb_documents WHERE source_key='nr-1'), 1, 'Item 1.5.3.2 — Identificação de perigos psicossociais',
   'A organização deve identificar os perigos e avaliar os riscos ocupacionais, incluindo os fatores de risco psicossocial relacionados ao trabalho, considerando a natureza, a probabilidade de ocorrência e a severidade das possíveis consequências à saúde do trabalhador.'),
  ((SELECT id FROM public.kb_documents WHERE source_key='nr-1'), 2, 'Item 1.5.4 — PGR e atualização anual',
   'O Programa de Gerenciamento de Riscos (PGR) deve ser documentado, com inventário de riscos e plano de ação, e revisado pelo menos a cada dois anos, ou sempre que houver mudança relevante. Riscos psicossociais identificados devem integrar este inventário.'),
  ((SELECT id FROM public.kb_documents WHERE source_key='nr-1'), 3, 'Item 1.5.5 — Medidas de prevenção e hierarquia de controle',
   'As medidas de prevenção devem seguir a hierarquia: eliminação do risco, redução por substituição, controles de engenharia, controles administrativos e EPI. Para riscos psicossociais, prioriza-se redesenho de tarefas, gestão de demandas, suporte de liderança e canais de denúncia confiáveis.'),
  ((SELECT id FROM public.kb_documents WHERE source_key='nr-1'), 4, 'Item 1.5.7 — Capacitação e informação',
   'Os trabalhadores devem ser capacitados sobre os riscos psicossociais a que estão expostos e sobre as medidas de prevenção, e informados sobre os resultados da avaliação, respeitada a confidencialidade dos dados individuais.'),

  ((SELECT id FROM public.kb_documents WHERE source_key='iso-45003'), 1, 'Cláusula 6.1.2.1 — Identificação de perigos psicossociais',
   'A organização deve estabelecer processos para identificar perigos psicossociais ligados a como o trabalho é organizado, fatores sociais no trabalho e aspectos do ambiente, equipamentos e tarefas perigosas. Exemplos incluem carga excessiva, falta de controle, baixo reconhecimento, conflito de papel e assédio.'),
  ((SELECT id FROM public.kb_documents WHERE source_key='iso-45003'), 2, 'Cláusula 8.1.2 — Hierarquia de controles psicossociais',
   'A eficácia dos controles segue a ordem: eliminar (ex.: remover excesso crônico de horas), substituir (ex.: redesenhar tarefa repetitiva), controles de engenharia (ex.: ergonomia cognitiva), administrativos (ex.: políticas de pausa, rotatividade) e EPI/comportamental (ex.: treinamento). Controles administrativos isolados raramente são suficientes para riscos altos.'),
  ((SELECT id FROM public.kb_documents WHERE source_key='iso-45003'), 3, 'Cláusula 9.1 — Monitoramento e medição',
   'A organização deve monitorar indicadores adiantados (clima, demandas-controle, suporte percebido) e atrasados (afastamentos por LER/saúde mental, rotatividade, acidentes). Métricas devem permitir comparação intertemporal preservando privacidade individual.'),
  ((SELECT id FROM public.kb_documents WHERE source_key='iso-45003'), 4, 'Cláusula 5.4 — Consulta e participação dos trabalhadores',
   'Trabalhadores e seus representantes devem ser consultados na identificação e avaliação dos riscos psicossociais e na definição de controles. A participação reforça eficácia e legitimidade das ações.'),

  ((SELECT id FROM public.kb_documents WHERE source_key='mte-2026'), 1, 'Capítulo 2 — Escopo da gestão psicossocial',
   'A gestão de riscos psicossociais aplica-se a todos os empregadores regidos pela CLT a partir de maio de 2026. Empresas com até 50 trabalhadores podem usar instrumentos simplificados, mantendo a obrigação de plano de ação proporcional ao risco.'),
  ((SELECT id FROM public.kb_documents WHERE source_key='mte-2026'), 2, 'Capítulo 4 — Métodos aceitos de avaliação',
   'O guia reconhece como aceitos: COPSOQ II/III, JCQ, ERI, HSE Indicator Tool e instrumentos validados localmente, desde que tenham confiabilidade publicada e permitam estratificação por unidade. Resultados devem ser analisados com técnica que preserve k-anonimato (n>=5 por célula).'),
  ((SELECT id FROM public.kb_documents WHERE source_key='mte-2026'), 3, 'Capítulo 6 — Documentação auditável',
   'O PGR deve conter Diagnóstico de Riscos Psicossociais (DRPS), Plano de Ação com responsáveis e prazos, e Relatório de Análise (RA-NR1). Recomenda-se selo digital de integridade (ex.: hash criptográfico) e versionamento dos documentos.'),
  ((SELECT id FROM public.kb_documents WHERE source_key='mte-2026'), 4, 'Capítulo 7 — Confidencialidade e LGPD',
   'Dados psicossociais individuais são sensíveis (LGPD art. 5º, II) e não podem ser tratados de forma identificável sem base legal específica. Coleta deve ser anônima por padrão, com finalidade clara e retenção limitada.'),

  ((SELECT id FROM public.kb_documents WHERE source_key='copsoq-pt'), 1, 'Demandas quantitativas e ritmo',
   'Pontuações médias acima de 60 (escala 0-100) indicam pressão temporal elevada. Recomenda-se redesenho de fluxos, redistribuição de carga e revisão de metas antes de medidas individuais.'),
  ((SELECT id FROM public.kb_documents WHERE source_key='copsoq-pt'), 2, 'Demandas emocionais',
   'Profissões de cuidado (saúde, ensino, atendimento) tendem a apresentar pontuações elevadas. Controles eficazes incluem supervisão clínica, debriefing pós-evento e limites de exposição contínua.'),
  ((SELECT id FROM public.kb_documents WHERE source_key='copsoq-pt'), 3, 'Suporte social e qualidade da liderança',
   'Pontuações abaixo de 50 sinalizam necessidade de capacitação de gestores em escuta ativa, feedback, justiça organizacional e prevenção de assédio.'),
  ((SELECT id FROM public.kb_documents WHERE source_key='copsoq-pt'), 4, 'Significado do trabalho e reconhecimento',
   'Médias abaixo de 50 estão associadas a maior intenção de saída e absenteísmo. Ações: clareza de propósito, conexão entre tarefa e impacto, e programas formais de reconhecimento.')
ON CONFLICT DO NOTHING;

UPDATE public.kb_chunks SET tokens = GREATEST(1, length(content)/4);
