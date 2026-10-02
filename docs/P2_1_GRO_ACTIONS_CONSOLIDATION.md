# P2.1 — Ações GRO como fonte operacional única

## Contrato de leitura

Todas as superfícies que exibem ações leem a view `public.gro_action_overview`
(migration `20261003100000`) pelo módulo `src/lib/gro/actions.ts`:

| Superfície           | Leitura                                         | Escopo                                                                                 |
| -------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------- |
| `/actions`           | `fetchGroActions(supabase, { cycleId })`        | org do usuário (RLS), filtro opcional por ciclo                                        |
| Dashboard            | `fetchGroActions` + `summarizeGroActions`       | org, todos os ciclos                                                                   |
| Sino de notificações | `fetchGroActions` + `actionNotices`             | org, todos os ciclos                                                                   |
| Cockpit / executivo  | `fetchGroActions` + `summarizeGroActions`       | org, todos os ciclos                                                                   |
| `generateDocument`   | `loadDocumentActions(supabase, orgId, cycleId)` | org explícita; só o ciclo do documento (ou a org inteira se o documento não tem ciclo) |
| `generateBundle`     | `loadDocumentActions(supabase, orgId, cycleId)` | org explícita; só o ciclo do pacote                                                    |

- **Ciclo e dimensão** são resolvidos, não armazenados: `gro_actions.approved_review_id → gro_review_versions → psychosocial_signals`. A view só aceita a cadeia se organização e ciclo forem consistentes entre os três registros. Uma ação cuja cadeia aponte para outra org ou outro ciclo fica fora da view (pgTAP 33).
- **Permissões:** a view é `security_invoker`, então valem as políticas RLS existentes (`executive_read`/`signal_read`: owner, admin, manager e viewer; respondent não). `anon` não tem acesso e `authenticated` só tem SELECT. Nenhuma permissão nova foi criada.
- **Erro × vazio:** `fetchGroActions` lança `GroActionsReadError` quando a consulta falha. Cada superfície trata assim:
  - **UI:** mostra "não foi possível consultar".
  - **Sino:** mostra um alerta não dispensável e nunca "Tudo em dia".
  - **Documentos:** abortam em vez de imprimir "nenhuma ação". Um documento com ciclo de outra org (ou inexistente) falha com "Ciclo não encontrado" em vez de virar documento da org inteira.
- **Atualização:** todas as chaves de consulta derivadas de ações ficam sob a raiz `["gro-actions"]`. Criar, transicionar, registrar evidência ou eficácia, e aprovar ou substituir revisão chamam `invalidateGroActionQueries`, que atualiza a lista, o dashboard, o sino, o cockpit e as evidências.

## Estados, fases e vencimento

Os estados canônicos (`transition_gro_action`) são agrupados em fases distintas:

| Status                              | Fase                                  | Prazo vigente                       |
| ----------------------------------- | ------------------------------------- | ----------------------------------- |
| `planned`, `in_progress`, `blocked` | Em execução                           | `due_date` (prazo de implementação) |
| `implemented`                       | Aguardando avaliação de eficácia      | `review_date` (revisão de eficácia) |
| `effectiveness_reviewed`            | Eficácia avaliada (resultado exibido) | —                                   |
| `closed`                            | Encerrada (resultado eficaz)          | —                                   |

- **Vencida:** a data do prazo vigente é anterior a hoje. **A vencer:** hoje até 7 dias.
- **"Hoje":** calculado em `America/Sao_Paulo`. As datas são comparadas como dia de calendário, o que corrige o deslocamento UTC anterior, que fazia uma ação vencer às 21h do dia anterior.
- **Maturidade (dashboard):** "concluída" passa a significar `closed`, não apenas `implemented`.
- **Transições na UI:** a UI espelha a tabela do banco. Encerrar só é oferecido quando o último resultado é eficaz; caso contrário, oferece o laço corretivo (voltar para `in_progress`).
- **Rótulos:** em pt-BR e únicos (`ACTION_STATUS_LABEL`, `CONTROL_HIERARCHY_LABEL`, `EFFECTIVENESS_RESULT_LABEL`), usados nas telas e nos PDFs, incluindo os documentos de demonstração.

## Dados legados (`action_items`)

- **Preservados:** sem DELETE, sem DROP e sem mudança de permissão. A migration só adiciona `COMMENT ON TABLE` marcando a tabela como LEGACY.
- **Não convertidos:** uma ação GRO exige uma revisão humana aprovada de um sinal congelado. Converter um item legado exigiria inventar esse vínculo e essa aprovação, o que seria evidência falsa.
- **Fora das superfícies operacionais:** nenhuma tela ou documento lê mais `action_items`, e nenhum fluxo escreve nela.
- **Achado:** no stack definido pelas migrations, `authenticated` não tem SELECT em `action_items` (pgTAP 33). Antes da P2.1, dashboard, sino e documentos falhavam nessa leitura e exibiam "sem ações" ou "tudo no prazo".
- **Pendência humana (antes do apply em staging):** inventariar, via SQL no ambiente remoto, se existem linhas legadas. Se existirem, decidir se serão re-registradas pelo fluxo governado (a partir de uma revisão aprovada real) ou mantidas apenas como histórico.

## Evidência

- **pgTAP `33_gro_action_overview`** (31 asserções), cobrindo:
  - estrutura, `security_invoker` e grants
  - resolução de ciclo e dimensão
  - exclusão de cadeias inconsistentes entre orgs ou ciclos
  - ausência de fan-out
  - última eficácia
  - isolamento entre orgs
  - filtro por ciclo
  - visibilidade por papel (owner, manager, viewer sim; respondent não)
  - preservação do legado
- **`scripts/smoke-gro-actions-journey.mjs`** (CI, APIs locais, usuários sintéticos com RLS real):
  - monta cadeias governadas em 2 ciclos da Aurora e 1 da Horizonte;
  - cria ações por `create_gro_action`;
  - percorre todos os estados (incluindo bloqueio, os dois laços de eficácia e as rejeições do banco);
  - a cada passo, relê com as mesmas funções das superfícies e verifica lista, indicadores, notificações e conteúdo dos documentos por ciclo e por org.
- **`src/lib/gro/actions.test.ts`:** cobre contrato, datas e fuso, prazos por fase, indicadores, avisos, transições, rótulos e invalidação.
