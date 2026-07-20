# Implementation Plan: Instrumento Canônico Governado (COPSOQ II)

## Overview

Este plano implementa a governança executável exigida pelos requisitos
aprovados, estendendo (sem reescrever) `types.ts`, `registry.ts`,
`releaseHash.ts`, a migration `20260718130000_instrument_registry.sql`, o RPC
`submit_response`, `invitation_lookup` e o renderer `respond.$token.tsx`. O
`DEMO_INSTRUMENT` e o fluxo `Srq20Flow` não são alterados. Nenhuma tarefa cria
conteúdo científico real do COPSOQ II — os testes usam manifestos sintéticos
estruturais (gerados por `fast-check`), nunca itens/enunciados reais.

## Task Dependency Graph

```mermaid
flowchart TD
    T1[1. Governança de licença] --> T2[2. Conteúdo não-demo e changelog]
    T2 --> CP1[3. Checkpoint]
    CP1 --> T4[4. Approvals e release hash]
    T4 --> CP2[5. Checkpoint]
    CP2 --> T6[6. registry.ts: versão e gate real]
    T6 --> T7[7. Changelog de aprovação e transição de versões]
    T7 --> CP3[8. Checkpoint]
    CP3 --> T9[9. Migration binding ciclo/versão]
    T9 --> T10[10. submit_response estendido]
    T9 --> T11[11. invitation_lookup estendido]
    T10 --> CP4[12. Checkpoint]
    T11 --> CP4
    CP4 --> T13[13. deriveRendererModel]
    T13 --> T14[14. respond.$token.tsx resolve binding]
    T11 --> T14
    T14 --> CP5[15. Checkpoint final]
```

```json
{
  "waves": [
    { "wave": 1, "tasks": ["1", "2"] },
    { "wave": 2, "tasks": ["3"] },
    { "wave": 3, "tasks": ["4"] },
    { "wave": 4, "tasks": ["5"] },
    { "wave": 5, "tasks": ["6", "7"] },
    { "wave": 6, "tasks": ["8"] },
    { "wave": 7, "tasks": ["9"] },
    { "wave": 8, "tasks": ["10", "11"] },
    { "wave": 9, "tasks": ["12"] },
    { "wave": 10, "tasks": ["13"] },
    { "wave": 11, "tasks": ["14"] },
    { "wave": 12, "tasks": ["15"] }
  ]
}
```

## Tasks

- [ ] 1. Implementar módulo de governança de licença
  - [x] 1.1 Criar `src/lib/instruments/copsoqGovernance.ts` com a classe
        `GovernanceViolation`, a constante `NON_SCIENTIFIC_ROLES`, a
        constante `DEMO_LICENSE_PLACEHOLDERS` (derivada de
        `DEMO_INSTRUMENT.license`) e a função `isCopsoqIIManifest(manifest)`
    - _Requirements: 1.1_
  - [x] 1.2 Implementar `assertLicenseEvidence(manifest)` — rejeita quando
        `license.name`/`holder`/`source` estão vazios ou iguais aos
        placeholders de demo, para manifestos COPSOQ II com status != draft
    - _Requirements: 1.1, 1.2_
  - [ ]* 1.3 Adicionar `fast-check` como devDependency do projeto
    - _Requirements: 1.1_
  - [ ]* 1.4 Escrever teste de propriedade para `assertLicenseEvidence`
    - **Property 1: Evidência de licença exige campos não vazios e distintos do placeholder de demo**
    - **Validates: Requirements 1.1, 1.2**
  - [x] 1.5 Implementar verificação de transição `draft → in_review` que
        exige `license.url` ou `license.source` referenciando um
        identificador de documento (não texto descritivo genérico)
    - _Requirements: 1.4_
  - [ ]* 1.6 Escrever teste de propriedade para a verificação de transição
    - **Property 2: Transição draft → in_review exige identificador de licença, não texto genérico**
    - **Validates: Requirements 1.4**

- [ ] 2. Implementar validação de conteúdo não-demo e changelog
  - [x] 2.1 Implementar `assertNotDemoContent(manifest)` — rejeita quando
        ids de item, chaves de dimensão ou textos de item colidem com os do
        `DEMO_INSTRUMENT`
    - _Requirements: 2.2_
  - [ ]* 2.2 Escrever teste de propriedade para `assertNotDemoContent`
    - **Property 3: Rejeição de reuso de conteúdo do instrumento de demonstração**
    - **Validates: Requirements 2.2**
  - [~] 2.3 Implementar verificação de texto de item vazio ou no padrão
        autogerado `"{label}: {help}"` da dimensão correspondente
    - _Requirements: 2.3_
  - [ ]* 2.4 Escrever teste de propriedade para a verificação de texto de item
    - **Property 4: Rejeição de texto de item vazio ou no padrão autogerado de demo**
    - **Validates: Requirements 2.3**
  - [~] 2.5 Implementar `assertChangelogReferencesLicense(manifest, newEntry)`
    - _Requirements: 2.4_
  - [ ]* 2.6 Escrever teste de propriedade para `assertChangelogReferencesLicense`
    - **Property 5: Entrada de changelog deve referenciar a fonte licenciada**
    - **Validates: Requirements 2.4**

- [x] 3. Checkpoint — Ensure all tests pass, ask the user if questions arise.

- [ ] 4. Implementar gate de approvals científicos e invalidação por release hash
  - [x] 4.1 Implementar `assertApprovalsSufficient(manifest)` — exige ao
        menos 2 `Approval_Records` com `reviewer` distintos e `role` fora de
        `NON_SCIENTIFIC_ROLES` para permitir `"production_approved"`
    - _Requirements: 3.1, 3.3, 3.5_
  - [ ]* 4.2 Escrever teste de propriedade para `assertApprovalsSufficient`
    - **Property 6: Suficiência de approvals científicos distintos para production_approved**
    - **Validates: Requirements 3.1, 3.3, 3.5**
  - [x] 4.3 Implementar `assertApprovalsMatchCurrentHash(manifest)` usando a
        convenção de changelog `"<version> — release_hash:<hash> — ..."` e
        `computeReleaseHash` para invalidar approvals anteriores à entrada do
        hash vigente
    - _Requirements: 3.4_
  - [ ]* 4.4 Escrever teste de propriedade para `assertApprovalsMatchCurrentHash`
    - **Property 7: Mudança de release hash invalida approvals anteriores**
    - **Validates: Requirements 3.4**
  - [x] 4.5 Implementar `assertStatusTransitionAllowed(manifest, from, to)`
        compondo as verificações das tasks 1, 2 e 4 conforme a transição
        solicitada
    - _Requirements: 1.1, 1.2, 1.4, 2.2, 2.3, 2.4, 3.1, 3.3, 3.4, 3.5_
  - [ ]* 4.6 Escrever testes unitários de `assertStatusTransitionAllowed`
        cobrindo cada transição (`draft→in_review`, `in_review→production_approved`)
        com exemplos concretos de sucesso e falha
    - _Requirements: 1.4, 3.1_

- [x] 5. Checkpoint — Ensure all tests pass, ask the user if questions arise.

- [ ] 6. Estender `registry.ts` com resolução por versão e gate de campanha real
  - [x] 6.1 Tornar `MANIFESTS` mutável via `registerInstrument(manifest)` e
        implementar `getInstrumentByVersionId(versionId)` retornando
        `undefined` quando não encontrado (sem alterar a assinatura de
        `assertUsableForRealCampaign`)
    - _Requirements: 5.2_
  - [ ]* 6.2 Escrever teste de propriedade para `getInstrumentByVersionId`
    - **Property 9: Resolução por instrument_version_id nunca retorna fallback silencioso**
    - **Validates: Requirements 5.2**
  - [x] 6.3 Implementar `assertVersionUsableForRealCampaign(versionId)`
        reutilizando a lógica de gate existente (status +
        `flags.realCampaigns`)
    - _Requirements: 5.5, 7.1, 7.2_
  - [ ]* 6.4 Escrever teste de propriedade para `assertVersionUsableForRealCampaign`
    - **Property 10: Gate de campanha real é function de status e da flag, para qualquer versão**
    - **Validates: Requirements 5.5, 7.1, 7.2**
  - [ ]* 6.5 Escrever teste de regressão dedicado: `DEMO_INSTRUMENT`
        permanece inelegível para `assertUsableForRealCampaign` e
        `assertVersionUsableForRealCampaign` independentemente da flag
    - _Requirements: 7.5_

- [ ] 7. Implementar builder de changelog de aprovação e transição de versões
  - [x] 7.1 Implementar `buildApprovalChangelogEntry(version, date, releaseHash)`
    - _Requirements: 6.1_
  - [ ]* 7.2 Escrever teste de propriedade para `buildApprovalChangelogEntry`
    - **Property 11: Entrada de changelog de aprovação contém versão, data e release hash**
    - **Validates: Requirements 6.1**
  - [x] 7.3 Implementar função de transição de versões que, ao promover uma
        nova versão a `"production_approved"`, marca toda versão anterior da
        mesma definição que estivesse em `"production_approved"` como
        `"retired"` sem remover nenhuma versão do histórico
    - _Requirements: 6.3_
  - [ ]* 7.4 Escrever teste de propriedade para a função de transição de versões
    - **Property 12: Retirada de versão anterior nunca remove histórico**
    - **Validates: Requirements 6.3**

- [x] 8. Checkpoint — Ensure all tests pass, ask the user if questions arise.

- [ ] 9. Criar migration aditiva de binding ciclo↔versão
  - [x] 9.1 Criar migration `supabase/migrations/<timestamp>_cycle_instrument_version_binding.sql`
        adicionando `cycles.instrument_version_id uuid` (nullable, FK para
        `instrument_versions(id)` com `ON DELETE SET NULL`) e o índice
        `idx_cycles_instrument_version`
    - _Requirements: 5.4_
  - [x] 9.2 Na mesma migration, criar a função
        `public.instrument_version_item_ids(_version_id uuid) RETURNS text[]`
        lendo `instrument_items.item_id` para a versão informada
    - _Requirements: 4.4_
  - [x] 9.3 Na mesma migration, criar a função
        `public.instrument_version_status(_version_id uuid) RETURNS instrument_status`
    - _Requirements: 7.4_
  - [ ]* 9.4 Escrever teste de integração comparando o resultado de
        `instrument_version_item_ids` com `manifest.items.map(i => i.id)`
        para uma versão de instrumento sintética inserida via fixture de
        teste
    - _Requirements: 4.4_

- [ ] 10. Estender `submit_response` com resolução de whitelist governada e fallback legado
  - [x] 10.1 Modificar a função `public.submit_response` para, quando
        `cycles.instrument_version_id IS NOT NULL`, resolver `allowed_keys` a
        partir de `instrument_version_item_ids`, validar que
        `instrument_version_status` é `"production_approved"` e rejeitar a
        submissão com `instrument_not_approved` caso contrário; quando
        `instrument_version_id IS NULL`, preservar exatamente o
        comportamento legado (enum `cycle_instrument` + whitelist hardcoded)
    - _Requirements: 7.3, 7.4_
  - [ ]* 10.2 Escrever testes de integração para `submit_response`: (a)
        payload com chaves pertencentes à whitelist governada é aceito, (b)
        payload com chave fora da whitelist é rejeitado, (c) submissão após
        o status da versão vinculada mudar para `"retired"` é rejeitada, (d)
        ciclos legados (`instrument_version_id NULL`) continuam aceitos
        exatamente como hoje
    - _Requirements: 7.3, 7.4_

- [ ] 11. Estender `invitation_lookup` para expor o binding de instrumento
  - [x] 11.1 Modificar a função `public.invitation_lookup` para incluir a
        coluna `instrument_version_id uuid` no `RETURNS TABLE`, sem remover
        nenhum campo existente
    - _Requirements: 5.1_
  - [ ]* 11.2 Escrever teste de integração confirmando que
        `invitation_lookup` retorna `instrument_version_id` (nulo para
        ciclos legados, preenchido para ciclos vinculados) mantendo todos os
        campos já retornados hoje
    - _Requirements: 5.1_

- [ ] 12. Checkpoint — Ensure all tests pass, ask the user if questions arise.

- [x] 13. Extrair função pura de derivação do modelo de renderização
  - [x] 13.1 Criar `deriveRendererModel(manifest)` (novo módulo ou função
        exportada junto a `respond.$token.tsx`) extraindo a lógica hoje
        inline (`DIMENSIONS`, `INVERTED_KEYS`, `SCALE`) para que produza
        contagens de dimensões/itens/pontos de escala derivadas diretamente
        do manifesto recebido
    - _Requirements: 4.3, 5.3_
  - [x] 13.2 Escrever teste de exemplo (unitário, não property-based — fast-check
        não foi adotado neste projeto) para `deriveRendererModel`, cobrindo a
        paridade de contagem dimensões/escala com DEMO_INSTRUMENT e com
        manifestos sintéticos variando tamanho
    - **Property 8: Paridade de estrutura entre manifesto e dados derivados para a UI**
    - **Validates: Requirements 4.3, 5.3**

- [x] 14. Atualizar `respond.$token.tsx` para resolver o manifesto a partir do binding do ciclo
  - [x] 14.1 Modificar `RespondPage` para ler `lookup.instrument_version_id`
        e aplicar a regra de resolução: `null` → usa `DEMO_INSTRUMENT`
        (comportamento atual preservado); presente e resolvido via
        `getInstrumentByVersionId` → usa o manifesto resolvido; presente e
        não resolvido → renderiza tela de erro sem fallback para
        `DEMO_INSTRUMENT` ou qualquer outro manifesto
    - _Requirements: 5.1, 5.2_
  - [x] 14.2 Modificar `CopsoqFlow` para receber `manifest: InstrumentManifest`
        como prop e derivar `DIMENSIONS`/`INVERTED_KEYS`/`SCALE` via
        `deriveRendererModel(manifest)` em vez de importar `DEMO_INSTRUMENT`
        diretamente no topo do módulo
    - _Requirements: 5.1, 5.3_
  - [x] 14.3 Escrever teste de exemplo confirmando que o fluxo COPSOQ com
        `instrument_version_id = null` produz exatamente as mesmas
        dimensões/escala/comportamento de hoje (não-regressão do
        `DEMO_INSTRUMENT`)
    - _Requirements: 5.1_
  - [x] 14.4 Escrever teste de exemplo confirmando que, com
        `instrument_version_id` presente mas não resolvido no Registry, o
        componente exibe a tela de erro e não renderiza `CopsoqFlow` com
        nenhum manifesto
    - _Requirements: 5.2_

- [x] 15. Checkpoint final — Ensure all tests pass, ask the user if questions arise.

## Notes

- Tarefas marcadas com `*` são de teste (propriedade, unitário ou
  integração) e são opcionais/puladas para um MVP mais rápido; as demais
  tarefas de implementação são obrigatórias.
- Nenhuma tarefa cria ou infere conteúdo oficial do COPSOQ II — os testes de
  propriedade usam manifestos estruturais sintéticos gerados por
  `fast-check`, e o `DEMO_INSTRUMENT` permanece intocado.
- As tasks 9–11 (migrations e RPCs) preservam 100% do comportamento atual
  para ciclos com `instrument_version_id NULL` (todos os ciclos existentes).
- Os itens classificados como `INTEGRATION` no design (paridade banco↔manifesto,
  whitelist do `submit_response`, persistência do espelho) usam 1–4 exemplos
  fixos, não testes de propriedade, conforme a Testing Strategy do design.
