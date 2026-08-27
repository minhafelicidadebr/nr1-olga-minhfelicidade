-- ============================================================================
-- WAVE A.1 — CONVERGÊNCIA DE PROMOÇÃO (forward-only, idempotente)
-- ============================================================================
-- Contexto: três linhagens precisavam convergir antes de qualquer promoção —
-- `origin/main` (49b7fe8), a linha local aprovada da Wave A (ff2e219) e o
-- commit interno do Security Agent do Lovable (182a4fca, 12/08/2026).
--
-- O SHA 182a4fca NÃO está disponível neste repositório (não é alcançável por
-- fetch), portanto a reconciliação foi feita por EQUIVALÊNCIA SEMÂNTICA contra
-- o preflight remoto read-only de 26/08/2026, e não por cópia de diff.
--
-- Esta migration corrige os dois achados materiais que NÃO estavam cobertos
-- pela Wave A. Ambos são reproduzíveis num rebuild limpo local — não são
-- exclusivos do remoto.
--
--   A.1.1  Trigger duplicado em `organizations`
--   A.1.2  `risk_engine` precisa ser fail-closed no estado entregue
--
-- Nada aqui reescreve migration histórica. Nada aqui é destrutivo de dado.
-- ============================================================================


-- ════════════════════════════════════════════════════════════════════════════
-- A.1.1 — TRIGGER DUPLICADO EM organizations
-- ════════════════════════════════════════════════════════════════════════════
-- ACHADO (preflight remoto): `organizations` tinha DOIS triggers BEFORE INSERT
-- executando `generate_invite_code()`:
--     organizations_invite_code
--     trg_org_invite_code
--
-- CAUSA-RAIZ LOCALIZADA NA LINHAGEM LOCAL (não é só drift remoto):
--   `20260513012824` criou `trg_org_invite_code`.
--   `20260516160113` corrigiu a função (passou a usar
--   `extensions.gen_random_bytes`) e criou `organizations_invite_code`, mas o
--   `DROP TRIGGER IF EXISTS` dessa migration citava apenas o nome NOVO — o
--   trigger antigo nunca foi removido. Logo, um replay limpo desta linhagem
--   produz os dois triggers. O remoto não estava divergente por acidente: ele
--   reproduz fielmente o defeito da linhagem.
--
-- IMPACTO REAL: hoje é benigno. Ambos chamam a mesma função e a função é
-- idempotente (`IF NEW.invite_code IS NULL`), então o segundo trigger a
-- executar não faz nada. O problema é de manutenção e auditoria: dois pontos
-- de entrada para a mesma regra podem divergir em qualquer alteração futura, e
-- um inventário de triggers não bate com a intenção do projeto.
--
-- CANÔNICO: `organizations_invite_code` — criado pela migration mais recente,
-- é o nome que acompanha a versão corrigida da função.
DROP TRIGGER IF EXISTS trg_org_invite_code ON public.organizations;

-- Garantia de que o canônico existe (idempotente). Se um backend estiver com
-- APENAS o trigger antigo, o DROP acima o removeria e esta recriação repõe a
-- regra — nunca se fica sem geração de invite_code.
DROP TRIGGER IF EXISTS organizations_invite_code ON public.organizations;
CREATE TRIGGER organizations_invite_code
  BEFORE INSERT ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.generate_invite_code();


-- ════════════════════════════════════════════════════════════════════════════
-- A.1.2 — risk_engine FAIL-CLOSED NO ESTADO ENTREGUE
-- ════════════════════════════════════════════════════════════════════════════
-- ACHADO (preflight remoto, 26/08/2026): `runtime_gates.risk_engine = true` no
-- backend persistente. Com o gate ligado, `compute_cycle_risk()` executa a
-- lógica legada que a arquitetura aprovada rejeita:
--
--     score COPSOQ → WIDTH_BUCKET → probabilidade
--                  → severidade por heurística de substring
--                  → P × S → risk_level "final"
--
-- A cadeia correta (Master Execution Document, ADR-0003) é:
--
--     COPSOQ → sinal psicossocial → revisão contextual humana/GRO
--            → decisão de risco
--
-- Não foi encontrada evidência de dano: o remoto tem `cycles = 0` e
-- `responses = 0`, logo nenhum `risk_score` pôde ter sido produzido.
--
-- POR QUE A MIGRATION 20260728100000 NÃO RESOLVE ISSO:
--   ela insere a linha do gate com `ON CONFLICT (key) DO NOTHING`. Num backend
--   onde a linha já existe com `enabled = true`, o replay das migrations NÃO
--   desliga o gate. O estado seguro precisa ser afirmado explicitamente.
--
-- DECISÃO: o estado ENTREGUE do gate é `false`. Isto é convergência de
-- segurança, não preferência de configuração — o motor legado não deve poder
-- produzir classificação final de risco até a Wave C substituí-lo.
--
-- `compute_cycle_risk()` NÃO é removida: preservar a função mantém
-- compatibilidade histórica e mantém o contrato de erro (`risk_engine_disabled`,
-- ERRCODE P0001) que `src/routes/_authenticated.risk.tsx` e a flag de cliente
-- `flags.riskEngine` já tratam.
--
-- CONSEQUÊNCIA OPERACIONAL ACEITA E DOCUMENTADA: se um operador ligar o gate
-- manualmente, um replay desta migration o desliga de novo. Isso é deliberado
-- até a Wave C. Religar exige decisão explícita registrada, não configuração
-- silenciosa.
INSERT INTO public.runtime_gates (key, description)
VALUES (
  'risk_engine',
  'Habilita compute_cycle_risk. Exige decisao explicita: a formula automatica nao substitui Contextual Risk Review (ADR-0003).'
)
ON CONFLICT (key) DO NOTHING;

UPDATE public.runtime_gates
   SET enabled = false
 WHERE key = 'risk_engine'
   AND enabled IS DISTINCT FROM false;


-- ════════════════════════════════════════════════════════════════════════════
-- A.1.3 — DIVERGÊNCIAS DELIBERADAMENTE NÃO CONVERGIDAS
-- ════════════════════════════════════════════════════════════════════════════
-- Registradas aqui porque "não fizemos" é uma decisão, e decisão sem registro
-- reaparece como bug.
--
-- (a) STORAGE: policies de UPDATE/DELETE em `storage.objects` para o bucket
--     `documents`.
--     O delta do Lovable as introduz. A linhagem local tem apenas SELECT
--     (`docs_read_org_members`) e INSERT (`docs_write_managers`). Com RLS
--     habilitado e SEM policy, UPDATE e DELETE são NEGADOS — ou seja, o estado
--     local é ESTRITAMENTE MAIS RESTRITIVO que o do Lovable.
--     Adicionar essas policies AMPLIARIA privilégio. Convergir para o modelo
--     mais permissivo seria redução de proteção sem call site que a exija:
--     nenhum código deste repositório sobrescreve ou apaga objeto do bucket
--     `documents` (a fábrica de documentos versiona via
--     `next_document_version`, criando novo objeto em vez de mutar o anterior).
--     DECISÃO: manter deny-by-default. Se substituição/exclusão de documento
--     virar requisito de produto, entra com policy própria e teste próprio.
--
-- (b) `documents.organization_id` sem FOREIGN KEY para `organizations`.
--     Permanece dívida aberta. O trigger `document_stamp_classification`
--     (migration 20260824130000) já rejeita documento cuja organização não
--     resolve, o que cobre o caso prático de integridade. Adicionar a FK exige
--     verificar linhas órfãs no backend persistente — trabalho de preflight
--     remoto, não de migration cega.
--
-- (c) Privilégios de `service_role`.
--     Preservados exatamente como estão (decisão D1 da Wave A). Reduzir exige
--     inventário completo dos call sites server-side.
--
-- (d) ACL table-level ampla observada no remoto para anon/authenticated.
--     É justamente o que as migrations 20260805120000 / 20260805130000 /
--     20260824120000 / 20260824130000 corrigem. Não há convergência a fazer
--     aqui: a linha local já é a mais restritiva. O que falta é APLICAR, e
--     aplicar é decisão de promoção, fora do escopo desta migration.
