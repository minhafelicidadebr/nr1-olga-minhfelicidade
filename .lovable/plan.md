# Plano — UX Master Plus + Inteligência & Evidência (NR-1)

Escopo aprovado:
- **UX**: Sistema de design global + aprofundamento em Dashboard (home), Executivo (heatmap) e Plano de Ação.
- **Inovações**: Pacote Inteligência & Evidência — (1) Co-piloto contextual RAG por tela, (2) Auditoria forense hash-chain, (3) Benchmark setorial anônimo por CNAE.
- **Protocolo**: mudança mínima, sem reescritas amplas, sem novas libs, sem regenerar PDFs nesta fase, separar IMPLEMENTADO/VALIDADO em cada entrega.

## Sprint 1 — Fundação de Design (sem risco funcional)

Arquivos tocados: `src/styles.css`, `src/routes/__root.tsx`, `src/routes/_authenticated.tsx`, 1 novo `src/components/ui/state.tsx` (Empty/Loading/Error padronizados).

- Tokens semânticos refinados (já existem `--brand-*`, `--gradient-primary`, `--shadow-*`): adicionar `--shadow-glow`, `--surface-1/2/3`, `--ring-focus`, escala tipográfica display/body, `--radius-*` consistente.
- AppShell: sidebar com estados ativo/hover redesenhados, breadcrumb contextual no header, atalho global ⌘K (placeholder para Sprint 3), badge de ciclo aberto sempre visível.
- Primitivos compartilhados: `<EmptyState>`, `<LoadingShimmer>`, `<ErrorPanel retry>`, `<KpiCard>`, `<SectionHeader eyebrow title subtitle action>` — substituem cópias espalhadas em 6+ rotas.
- Micro-animações: `animate-fade-in`, `hover-scale`, transições de cor 200ms — usando keyframes já presentes em `tailwind.config`.

Validação: build verde, screenshot das 9 rotas para confirmar zero quebra visual indesejada.

## Sprint 2 — Redesign Top 3

**Dashboard home (`_authenticated.dashboard.tsx`)**: hero "Status NR-1 hoje" com 4 KPIs vivos (ciclos ativos, % conformidade, alertas de divergência, próxima ação vencendo), timeline visual dos próximos 90 dias (abertura/fechamento de ciclos + ações), card "Pendências do gestor" com CTAs diretos.

**Executivo (`_authenticated.executive.tsx`)**: heatmap já existe — adicionar legenda interativa, modo "comparar ciclos" lado-a-lado, sparkline de tendência por dimensão dentro de cada cell-modal, exportação PNG do heatmap além do CSV atual.

**Plano de Ação (`_authenticated.actions.tsx`)**: kanban-light (3 colunas: A fazer / Em andamento / Concluído) com drag opcional, filtro por dimensão COPSOQ e por responsável, indicador SLA (cor da borda muda conforme prazo), auto-save inline já discutido.

Validação: navegar manualmente cada tela, capturar antes/depois, listar mudanças por arquivo.

## Sprint 3 — Co-piloto contextual RAG (Inovação #1)

Reusa 100% da infra `estrategia.functions.ts` + `kb_chunks`/pgvector já no banco.

- Novo componente `<EstrategIADrawer context={{route, data}}>` acionável por ⌘K ou botão flutuante em todas as rotas autenticadas.
- O `context` é serializado no system prompt: "usuário está em /executive vendo ciclo X, dimensão Y em vermelho" → respostas deixam de ser genéricas.
- Quick-actions contextuais: em `/actions` → "sugerir 3 ações para esta dimensão"; em `/controls` → "que controles mitigariam alerta Z"; em `/executive` → "explicar este resultado para o board".
- Sem nova migração (reusa `estrategia_messages`), sem nova tabela.

Validação: chamar serverFn com contexto stub, conferir log de saída, testar drawer em 3 rotas.

## Sprint 4 — Auditoria forense + Benchmark CNAE (Inovações #2 e #3)

**1 migração única** (consolidada, conforme princípio do plan.md existente):

- Tabela `audit_chain` (id, prev_hash, payload_hash, actor_id, action, entity, entity_id, payload jsonb, created_at). Cada INSERT em `cycles`, `actions`, `org_controls`, `responses` (status muda) emite linha via trigger. `prev_hash` encadeia → adulteração detectável. Função `verify_audit_chain(org_id)` retorna `{ok, broken_at}`.
- Tela `/audit` (apenas admin): timeline cronológica + botão "Verificar integridade" + export do hash-chain como `.jsonl` (evidência judicial NR-1).
- Tabela `sector_benchmarks` (cnae_section, dimension, mean_score, n_orgs, computed_at) — populada por job/RPC `refresh_sector_benchmarks()` que agrega resultados de ciclos fechados com k-anonimato ≥ 5 organizações.
- No Executivo: cada dimensão ganha indicador "↑ 12% acima do setor" ou "↓ 8% abaixo do setor". Anônimo, não identifica nenhuma org.
- Campo `cnae_section` em `organizations` (se não existir).

Validação: rodar trigger, inserir ação de teste, chamar `verify_audit_chain` → `ok=true`; quebrar manualmente uma linha → `ok=false, broken_at=...`; benchmark com `n_orgs<5` deve retornar null.

## Princípios mantidos em todas as sprints

- **Zero nova dependência npm**. Tudo com tokens, shadcn, lucide, recharts já instalados.
- **Zero nova edge function** — todo backend novo via `createServerFn` + RPC.
- **Sem regeneração de PDFs** — controles e benchmark entram em PDF na sprint seguinte.
- **Cada sprint termina com relatório**: arquivos alterados, comandos rodados, o que foi VALIDADO vs apenas IMPLEMENTADO, riscos remanescentes.
- **Sem declaração de "pronto" sem evidência** (build verde + screenshot + chamada de serverFn quando aplicável).

## Pergunta de bloqueio

Aprovo e começo pela **Sprint 1** (fundação de design — risco mínimo, ganho propaga em todas as telas), ou prefere começar direto pela **Sprint 3** (Co-piloto RAG — maior impacto percebido pelo usuário)?
