# Requirements Document

## Introduction

Este documento especifica os requisitos para fechar o bloqueador P0 **"Instrumento
canônico governado"** registrado em `PRODUCTION_READINESS.md` e na decisão
`ADR-0001-instrumento-canonico.md`. A infraestrutura de governança (Instrument
Registry, schema do manifesto, motor de scoring, hash de release, espelho no
banco) já foi entregue na Onda 1. O que falta é o **manifesto real do COPSOQ II**
— itens oficiais, enunciados, escalas validadas e regras de scoring — carregado
sob licença legítima e revisado cientificamente antes de habilitar coleta real.

**Pré-requisito explícito fora do código:** a obtenção da licença legal do
COPSOQ II junto ao(s) detentor(es) dos direitos (ex.: consórcio COPSOQ
International Network) é uma atividade jurídica/institucional que ocorre fora
deste repositório. Nenhum requisito abaixo pressupõe que um agente de
engenharia de software "resolva" o licenciamento por conta própria. O papel do
software é: (a) exigir e registrar a evidência formal dessa licença antes de
aceitar conteúdo como oficial, (b) modelar fielmente apenas o conteúdo que
vier de uma fonte licenciada real, e (c) bloquear qualquer uso real do
instrumento até que a licença esteja documentada e a revisão científica
aprovada. **Nenhum item, enunciado ou escala do COPSOQ II deve ser inventado ou
presumido pelo agente de engenharia** — isso reproduziria exatamente a fratura
identificada na auditoria original (instrumento nominal sem instrumento real).

Este trabalho estende, sem substituir, os artefatos existentes:
`src/lib/instruments/types.ts` (schema), `scoring.ts` (motor), `registry.ts`
(gate `assertUsableForRealCampaign`), `demo-instrument.ts` (manifesto
sintético, permanece como está), `releaseHash.ts` (hash), a migration
`20260718130000_instrument_registry.sql` (espelho no banco), e a rota
`src/routes/respond.$token.tsx` (renderer do respondente, hoje acoplado ao
`DEMO_INSTRUMENT` via import direto).

## Glossary

- **Instrument_Registry**: módulo de resolução e gate de instrumentos
  (`src/lib/instruments/registry.ts` e seu espelho no banco,
  `instrument_definitions`/`instrument_versions`/etc.), responsável por
  validar manifestos contra o schema e decidir se uma versão pode ser usada
  em coleta real.
- **Instrument_Manifest**: estrutura de dados validada por
  `InstrumentManifestSchema` contendo escalas, dimensões, itens, regras de
  scoring, licença, aprovações e changelog de uma versão de instrumento.
- **COPSOQ_II_Manifest**: um Instrument_Manifest cujo conteúdo (itens,
  enunciados, escalas, dimensões) deriva do instrumento oficial COPSOQ II sob
  licença, distinto do `DEMO_INSTRUMENT` sintético.
- **License_Evidence**: o campo `license` do Instrument_Manifest (conforme
  `LicenseSchema`: name, holder, source, url, adaptationNotes), que documenta
  a evidência formal da licença de uso do conteúdo do instrumento.
- **Approval_Record**: item do array `approvals` do Instrument_Manifest
  (conforme `ApprovalSchema`: reviewer, role, date, notes), que registra uma
  revisão científica independente.
- **Scientific_Reviewer**: pessoa qualificada, distinta da equipe de
  engenharia, designada para avaliar a validade psicométrica e a fidelidade
  do COPSOQ_II_Manifest antes de uma transição de status.
- **Release_Hash**: hash SHA-256 determinístico do núcleo científico do
  manifesto (`computeReleaseHash`), usado para detectar mudanças de conteúdo
  que exigem nova aprovação.
- **Cycle_Instrument_Binding**: associação entre um ciclo de coleta
  (`public.cycles`) e uma versão específica de instrumento no
  Instrument_Registry, usada para resolver qual manifesto o respondente deve
  receber.
- **Respondent_Renderer**: componente de UI que apresenta as perguntas ao
  respondente e envia respostas via `submit_response`
  (`src/routes/respond.$token.tsx`).
- **Submit_Response_RPC**: função de banco de dados `public.submit_response`,
  que valida e persiste as respostas de um convite, hoje com whitelist de
  chaves por instrumento.
- **Golden_Test_Suite**: conjunto de testes automatizados de regressão que
  fixam saídas esperadas do motor de scoring e verificam paridade entre
  manifesto, UI, banco e relatório para uma versão de instrumento.
- **Real_Campaign**: ciclo de coleta aberto com a flag `realCampaigns`
  habilitada, coletando respostas de trabalhadores reais (não sintéticas).

## Requirements

### Requirement 1: Registro de evidência de licença do COPSOQ II

**User Story:** Como responsável pela conformidade científica do produto, eu
quero registrar evidência estruturada da licença do COPSOQ II no manifesto,
para que o uso do conteúdo oficial seja legalmente documentado e auditável
antes de qualquer aprovação.

#### Acceptance Criteria

1. WHERE um Instrument_Manifest é identificado como COPSOQ_II_Manifest (por
   convenção de `code`, ex.: prefixo `copsoq_ii_`), THE Instrument_Registry
   SHALL exigir que os campos `license.name`, `license.holder` e
   `license.source` estejam preenchidos com valores não vazios distintos dos
   valores placeholder usados pelo `DEMO_INSTRUMENT` ("Autoral —
   demonstração", "Instituto Felicidade Para Todos" como holder de
   demonstração).
2. IF um COPSOQ_II_Manifest possui status diferente de `"draft"` E seu
   `license.holder` ou `license.source` corresponde ao valor placeholder de
   demonstração, THEN THE Instrument_Registry SHALL rejeitar a validação do
   manifesto.
3. THE License_Evidence de um COPSOQ_II_Manifest SHALL registrar, no mínimo,
   o nome da licença, o detentor dos direitos, a fonte/documento de origem e,
   quando aplicável, notas de adaptação para PT-BR no campo
   `adaptationNotes`.
4. WHEN um COPSOQ_II_Manifest transiciona de `"draft"` para `"in_review"`,
   THE Instrument_Registry SHALL exigir que o campo `license.url` ou
   `license.source` referencie um identificador de documento de licença
   (ex.: identificador de acordo, número de licença ou URL do termo de uso)
   distinto de texto descritivo genérico.

### Requirement 2: Modelagem fiel do manifesto do COPSOQ II (sem invenção de conteúdo)

**User Story:** Como curador do instrumento, eu quero modelar itens,
enunciados, escalas, dimensões e polaridades oficiais do COPSOQ II dentro do
`InstrumentManifestSchema` existente, para que nenhum conteúdo fabricado seja
apresentado como canônico.

#### Acceptance Criteria

1. THE COPSOQ_II_Manifest SHALL validar com sucesso contra o
   `InstrumentManifestSchema` existente (escalas, dimensões, itens, scoring,
   licença, approvals, changelog), sem exigir alteração do schema.
2. THE COPSOQ_II_Manifest SHALL NOT reutilizar as chaves de dimensão, ids de
   item ou textos de item do `DEMO_INSTRUMENT` como se fossem conteúdo
   oficial do COPSOQ II.
3. IF o texto de um item do COPSOQ_II_Manifest está vazio OU segue o padrão
   autogerado de demonstração (`"{label}: {help}"`), THEN THE
   Instrument_Registry SHALL rejeitar o manifesto por conteúdo insuficiente
   ou não sourced.
4. WHEN uma entrada é adicionada ao `changelog` de uma versão do
   COPSOQ_II_Manifest, THE Instrument_Registry SHALL exigir que a entrada
   referencie a fonte licenciada (Requirement 1) da qual o conteúdo daquela
   versão deriva.
5. THE COPSOQ_II_Manifest SHALL declarar explicitamente, para cada dimensão,
   a polaridade (`positive`/`negative`) e, para cada item, a flag
   `reverseScored`, refletindo as regras de inversão publicadas do
   instrumento oficial licenciado (não inferidas ou aproximadas pela equipe
   de engenharia).

### Requirement 3: Revisão científica independente antes da aprovação para produção

**User Story:** Como responsável pela governança científica, eu quero exigir
revisão científica independente registrada antes de promover uma versão do
COPSOQ II para `production_approved`, para garantir validade psicométrica
antes do uso com trabalhadores reais.

#### Acceptance Criteria

1. THE Instrument_Registry SHALL impedir a transição de status de um
   Instrument_Manifest para `"production_approved"` a menos que existam pelo
   menos 2 (dois) Approval_Records de Scientific_Reviewers distintos
   (`reviewer` diferente) associados àquela versão.
2. WHEN um Instrument_Manifest transiciona para `"production_approved"`, THE
   Instrument_Registry SHALL registrar, para cada Approval_Record, o nome do
   revisor, seu papel (`role`) e a data da revisão, conforme
   `ApprovalSchema`.
3. IF um Instrument_Manifest está em status `"in_review"` e possui zero
   Approval_Records, THEN THE Instrument_Registry SHALL manter o manifesto
   inelegível para a transição a `"production_approved"`.
4. WHEN o Release_Hash de um Instrument_Manifest muda após um ou mais
   Approval_Records já terem sido registrados, THE Instrument_Registry SHALL
   invalidar os Approval_Records anteriores para fins de aprovação, exigindo
   nova revisão científica antes de qualquer transição futura a
   `"production_approved"`.
5. THE Instrument_Registry SHALL rejeitar Approval_Records cujo campo `role`
   não identifique uma função de revisão científica reconhecida (ex.:
   distinta de papéis operacionais como "admin" ou "manager" do sistema de
   organizações).

### Requirement 4: Golden tests e paridade UI ↔ manifesto ↔ banco ↔ relatório

**User Story:** Como desenvolvedor responsável pela integridade do
instrumento, eu quero um conjunto de golden tests que comprove paridade entre
o manifesto do COPSOQ II, o motor de scoring, o banco de dados e o relatório
gerado, para que a versão real seja verificada de ponta a ponta antes da
aprovação.

#### Acceptance Criteria

1. THE Golden_Test_Suite SHALL verificar que `scoreResponses` produz scores
   determinísticos e previamente registrados para um COPSOQ_II_Manifest fixo
   e um conjunto fixo de respostas, estendendo os testes existentes em
   `scoring.test.ts`.
2. WHEN o núcleo científico de um COPSOQ_II_Manifest muda (refletido por um
   Release_Hash diferente), THE Golden_Test_Suite SHALL falhar caso os
   valores esperados de golden test não tenham sido atualizados
   intencionalmente.
3. THE Golden_Test_Suite SHALL verificar que o número de itens, dimensões e
   pontos de escala renderizados pelo Respondent_Renderer para o
   COPSOQ_II_Manifest é idêntico ao número definido no manifesto (paridade
   UI ↔ manifesto).
4. THE Golden_Test_Suite SHALL verificar que a whitelist de chaves de item
   aplicada pelo Submit_Response_RPC para o ciclo vinculado ao
   COPSOQ_II_Manifest corresponde exatamente ao conjunto de ids de item
   definidos naquela versão do manifesto (paridade manifesto ↔ banco).
5. THE Golden_Test_Suite SHALL verificar que os rótulos de dimensão e os
   scores exibidos no relatório gerado a partir de um conjunto de respostas
   correspondem às chaves de dimensão e aos scores calculados por
   `scoreResponses` para o mesmo COPSOQ_II_Manifest (paridade manifesto ↔
   relatório).
6. THE Instrument_Registry SHALL exigir 100% de aprovação do
   Golden_Test_Suite associado a uma versão antes de permitir sua transição
   para `"production_approved"`, conforme ADR-0001.

### Requirement 5: Renderer do respondente resolve o instrumento a partir do ciclo

**User Story:** Como respondente, eu quero que o formulário apresentado
corresponda exatamente ao instrumento vinculado ao ciclo do meu convite, para
que minhas respostas sejam coletadas com o instrumento correto e não com um
instrumento de demonstração hardcoded.

#### Acceptance Criteria

1. WHEN um respondente abre um link de convite válido, THE
   Respondent_Renderer SHALL resolver o Instrument_Manifest a renderizar a
   partir do Cycle_Instrument_Binding do ciclo daquele convite, em vez de
   importar `DEMO_INSTRUMENT` diretamente.
2. IF a versão de instrumento vinculada ao ciclo não é encontrada no
   Instrument_Registry, THEN THE Respondent_Renderer SHALL exibir uma
   mensagem de erro e SHALL NOT renderizar um instrumento alternativo como
   fallback silencioso.
3. WHERE um ciclo está vinculado a um COPSOQ_II_Manifest, THE
   Respondent_Renderer SHALL renderizar as dimensões, itens e pontos de
   escala exatamente como definidos naquele manifesto, sem substituição de
   enunciado ou de escala.
4. THE Cycle_Instrument_Binding SHALL associar cada ciclo a um identificador
   de versão de instrumento específico (`instrument_version_id`), permitindo
   coexistência de múltiplas versões aprovadas, em vez de depender apenas do
   rótulo de enum `cycle_instrument` (`copsoq_short`/`copsoq_medium`/
   `copsoq_long`).
5. WHEN um ciclo é aberto como Real_Campaign, THE Instrument_Registry SHALL
   invocar `assertUsableForRealCampaign` usando o `instrument_version_id`
   vinculado ao ciclo antes de permitir a abertura da coleta.

### Requirement 6: Documentação e histórico rastreável na promoção para produção

**User Story:** Como mantenedor da governança do produto, eu quero que a
promoção de uma versão do COPSOQ II para `production_approved` gere
documentação e histórico rastreável, para que mudanças de instrumento sejam
comunicadas e auditáveis.

#### Acceptance Criteria

1. WHEN um COPSOQ_II_Manifest transiciona para `"production_approved"`, THE
   Instrument_Registry SHALL adicionar uma entrada ao `changelog` da versão
   registrando o número de versão, a data de aprovação e o Release_Hash
   correspondente.
2. THE Instrument_Registry SHALL persistir o manifesto espelhado (definição,
   versão, escalas, dimensões, itens, aprovações) nas tabelas
   `instrument_definitions`/`instrument_versions`/`instrument_scales`/
   `instrument_dimensions`/`instrument_items`/`instrument_approvals`
   definidas na migration `20260718130000_instrument_registry.sql` para toda
   versão que atingir `"production_approved"`.
3. WHEN uma nova versão `production_approved` do COPSOQ II substitui uma
   versão anterior, THE Instrument_Registry SHALL preservar o status da
   versão anterior como `"retired"` em vez de removê-la, mantendo o vínculo
   histórico com respostas já coletadas sob aquela versão.
4. WHEN um COPSOQ_II_Manifest atinge o status `"production_approved"` pela
   primeira vez, THE project documentation (`PRODUCTION_READINESS.md`) SHALL
   ser atualizada para refletir o fechamento do bloqueador "Instrumento
   canônico governado", removendo a marcação de pendência do manifesto real.

### Requirement 7: Gate de bloqueio de campanha real (ADR-0001, não-negociável)

**User Story:** Como responsável por conformidade e proteção dos
trabalhadores, eu quero garantir que nenhuma campanha real colete dados com
um instrumento não aprovado, para cumprir a decisão registrada no ADR-0001.

#### Acceptance Criteria

1. THE Instrument_Registry SHALL negar, via `assertUsableForRealCampaign`,
   qualquer tentativa de uso de uma versão de instrumento cujo status seja
   diferente de `"production_approved"` para uma Real_Campaign.
2. IF a feature flag `realCampaigns` está desabilitada, THEN THE
   Instrument_Registry SHALL negar o uso de qualquer versão de instrumento
   para coleta real de dados, independentemente do seu status.
3. THE Submit_Response_RPC SHALL rejeitar payloads de resposta cujas chaves
   não correspondam à whitelist de ids de item pertencentes ao
   `instrument_version_id` vinculado ao ciclo do convite.
4. IF o status da versão de instrumento vinculada a um ciclo já aberto muda
   para um valor diferente de `"production_approved"` (ex.: `"retired"`)
   após a abertura da coleta, THEN THE Instrument_Registry SHALL impedir o
   aceite de novas submissões reais para aquele ciclo através do
   Submit_Response_RPC.
5. THE Instrument_Registry SHALL manter o `DEMO_INSTRUMENT` com status
   `"demo"` permanentemente inelegível para `assertUsableForRealCampaign`,
   independentemente de mudanças futuras nas flags de ambiente.
