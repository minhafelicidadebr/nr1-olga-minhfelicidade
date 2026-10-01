# PRODUCTION READINESS — App Base NR-1 (APP-C)

Estado atual: **DEMO SINTÉTICA** · Não usar com dados reais de trabalhadores.

Este documento é o gate operacional do produto. Nenhuma flag de operação real
pode ser habilitada enquanto os bloqueadores P0 abaixo não estiverem fechados e
verificados. Base: Avaliação Sistêmica 180% (18/07/2026) e Plano de Elevação.

---

## Política de lançamento (resumo)

| Oferta                           | Estado                                             |
| -------------------------------- | -------------------------------------------------- |
| Demo visual com dados sintéticos | ✅ Permitida (após relabeling e remoção de claims) |
| Discovery / UX workshop          | ✅ Permitida (sem coleta de trabalhadores)         |
| Design Partner de codesign       | ✅ Somente em ambiente sintético                   |
| Avaliação psicossocial real      | ⛔ Bloqueada                                       |
| Piloto NR-1                      | ⛔ Bloqueado                                       |
| Geração de laudo / PGR real      | ⛔ Bloqueada                                       |
| SaaS self-service                | ⛔ Bloqueado                                       |

---

## Feature flags (fail-closed)

Definidas em `src/lib/flags.ts`. Padrão de todas: **desligado**.

| Flag                | Env                                    | Libera                                   |
| ------------------- | -------------------------------------- | ---------------------------------------- |
| Campanhas reais     | `VITE_FLAG_REAL_CAMPAIGNS`             | abrir ciclos que coletam respostas reais |
| Motor de risco      | `VITE_FLAG_RISK_ENGINE`                | executar `compute_cycle_risk`            |
| Documentos oficiais | `VITE_FLAG_OFFICIAL_DOCUMENTS`         | PDFs "oficiais" (não-demo)               |
| Manager self-signup | `VITE_FLAG_PUBLIC_MANAGER_SELF_SIGNUP` | auto-atribuição de manager por código    |
| Billing             | `VITE_FLAG_BILLING`                    | cobrança SaaS                            |

No banco, `compute_cycle_risk` também exige o gate `risk_engine` habilitado em
`public.runtime_gates` (migration `20260728100000_runtime_gates_replace_guc.sql`):

```sql
UPDATE public.runtime_gates SET enabled = true WHERE key = 'risk_engine';
```

A tabela tem RLS **sem policy de escrita**, então nenhum cliente da API pode
ligar o gate — o flip exige acesso direto ao banco (SQL Editor / service_role),
que é o perfil de quem legitimamente autoriza a operação. `updated_by` e
`updated_at` registram quem ligou e quando.

> A migration `20260718120000` originalmente implementou este gate via GUC
> (`app.enable_risk_engine`). Em Postgres gerenciado, definir parâmetro
> customizado em nível de banco ou papel exige superusuário (PG 15+), o que
> tornava o gate inacionável — sem estado "ligado" alcançável. Corrigido em
> 28/07/2026.

---

## Bloqueadores P0 (Definition of Ready para operação real)

Cada item deve atingir ≥ 8/10 com verificação independente.

- [~] **Instrumento canônico governado** — Infraestrutura entregue (Onda 1):
  Instrument Registry (`src/lib/instruments` + migration
  `20260718130000_instrument_registry.sql`) com manifesto validado por schema,
  escalas, dimensões, polaridades, missing data, scoring fator a fator, licença,
  hash de release e golden tests. Gate: só versão `production_approved` coleta
  dados reais. **Pendente:** manifesto do COPSOQ real (licença + revisão
  científica). _Hoje o único manifesto é `demo_percepcao_v1` (status `demo`)._
  Ver ADR-0001.
- [~] **Scoring e polaridade corretos** — Motor de scoring determinístico com
  polaridade por dimensão e reverse por item, cobertura de golden tests.
  Renderer do respondente agora consome o manifesto (paridade UI ↔ manifesto).
  **Pendente:** validação científica independente do instrumento real.
- [x] **Separação sinal × risco** — `compute_cycle_risk` automático desativado
      (Onda 0). Onda 3 entregou o modelo de **Contextual Risk Review** humano
      (`src/lib/risk` + migration `20260718160000`): critérios versionados, workflow
      draft→in_review→approved com guarda de aprovação (exige revisor + contexto),
      P×S humano (nunca a média do instrumento), risco residual e AEP/AET. O score
      só produz uma _sugestão_ de apoio à decisão. Ver ADR-0003.
- [~] **SRQ-20 fora do motor de risco** — motor automático desativado, então SRQ
  não alimenta mais 1–25. **Pendente:** separar formalmente o storage/rota do
  SRQ do fluxo de instrumento no data plane.
- [x] **Anti-correlação** — coluna `responses.invitation_id` removida (migration
      `20260718140000`); resposta não é mais vinculável ao convite; agregação usa
      apenas `unit_id`. `invitation_lookup` deixou de expor `invitation_id`.
      **Pendente:** threat model formal e tokens coletivos/uso-único. Ver ADR-0002.
- [x] **Validação de payload** — `submit_response` valida tipo objeto, 1..200
      itens, tamanho ≤ 16KB, e agora também **whitelist de chaves por instrumento**
      do ciclo (migration `20260719100000`): SRQ-20 só aceita `srq_1..srq_20` com
      valor 0/1; demais ciclos só aceitam as 16 chaves do manifesto de demonstração
      com valor 0..100. Reforça a separação SRQ×instrumento (EVD-C-011).
      **Pendente:** casamento completo com `instrument_version_id` quando houver
      múltiplas versões reais no Registry (Onda 1).
- [x] **Rate limit / anti-stuffing** — janela deslizante por token (30/min) +
      advisory lock em `submit_response`.
- [x] **RBAC por convite** — self-assignment de manager eliminado no banco (Onda 0).
      Migration `20260721120000_membership_invites_rbac.sql` entrega convites
      nominais com: papel pré-definido, expiração (1-30d, default 7), single-use,
      aprovação (só owner/admin cria). RPCs: `create_membership_invite`,
      `accept_membership_invite`, `list_membership_invites`. Rota `/accept-invite`
      + server functions em `src/lib/membership.functions.ts`.
- [ ] **Termos e Política de Privacidade reais** — versionados e aprovados
      juridicamente. _Hoje: páginas preliminares em `/terms` e `/privacy`._
- [x] **`.env` fora do versionamento + credenciais rotacionadas** — removido do
      controle de versão a partir do merge do PR #1 (`git rm --cached .env`,
      `.gitignore` atualizado). Chaves rotacionadas em 20/07/2026 via Lovable Cloud
      (`supabase--rotate_api_keys`); app republicado com novas chaves; antigas
      invalidadas (~1h após rotação). Histórico antigo do git ainda contém a chave
      vazada, mas ela já não funciona.
- [x] **Audit log confiável** — hash calculado no banco na mesma transação com o
      `created_at` persistido, advisory lock por org, insert direto revogado,
      `append_audit_event`/`verify_audit_chain` (migration `20260718150000`).
- [x] **Aggregate RPC** — `dashboard_response_count()` e `cycle_response_counts()`
      (migration `20260719100000`) substituem as leituras diretas de `responses`
      em `_authenticated.dashboard.tsx` e `_authenticated.cycles.tsx` que a RLS
      negava silenciosamente (EVD-C-031/032).
- [x] **Status de documento** — capa data-driven com status
      (rascunho/revisado/aprovado), responsável, versão de critérios e limitações
      (`pdf-builder.server.ts`). Vinculado à governança de risco.
- [ ] **Provenance de benchmark** — remover seeds "preliminares" sem registry.
- [x] **Testes + CI** — 138 testes unitários; typecheck/build verdes; workflow CI
      (`.github/workflows/ci.yml`) roda typecheck+lint+test+build no Node 24.
      Playwright E2E configurado (`e2e/smoke.spec.ts`, 7 smoke tests).
      `npm run pilot-gate` verifica prontidão. Lint: 0 erros, 35 warnings aceitos.
- [x] **Claims corrigidos** — removidos "execução completa", "prova conformidade",
      "nunca alucina", "100% anônimo", "aceito pelo MTE" e badges de validade.
      Guarda anti-regressão parcial via banner + status de documento.

---

## Onda 4 — Fundação SaaS (P1)

- [~] **Control plane** — catálogo de planos, `subscriptions`, `subscription_events`
  e provisionamento entregues (`src/lib/saas` + migration `20260718170000`).
- [x] **Entitlements fail-closed** — `resolveEntitlements` (TS) e
      `current_entitlements()` (DB) travam recursos fora de trial/active.
- [~] **Provisioning** — `provision_subscription` cria assinatura trial (owner/admin),
  registra evento `workspace_provisioned`.
- [ ] **Billing** — checkout/webhook/gateway/state machine/dunning: NÃO implementado,
      atrás de `VITE_FLAG_BILLING` (fail-closed). Trabalho da Onda 6.
- [ ] **Contratos** — MSA/DPA/SLA/subprocessors: pendente (jurídico).

---

## Triagem do scanner de segurança (Lovable, 20/07/2026)

Basic Security Scan apontou 6 avisos após o merge do PR #1. Triagem:

| Aviso                                                        | Diagnóstico                                                                                                                                       | Ação                                                                                    |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Survey responses cannot be read even by legitimate org members | Intencional — `responses_no_select` (`USING (false)`), anti-correlação/k-anonimato da Onda 2. Agregação só via RPC (`compute_cycle_risk`, `dashboard_response_count`, `cycle_response_counts`). | Nenhuma                                                                                    |
| Knowledge base / control catalog readable by any authenticated user | Intencional — `kb_documents`/`kb_chunks`/`control_catalog` são conteúdo de referência normativo (NR-1, ISO 45003) e catálogo padrão de controles, não dados de organização. | Nenhuma                                                                                    |
| No controlled update/delete policies for stored documents    | RLS ativo sem policy de UPDATE/DELETE já bloqueia por padrão (fail-closed) — não é vulnerabilidade ativa, mas a ausência de policy explícita dificulta auditoria. | Corrigido — migration `20260720100000` adiciona `documents_update_managers`/`documents_delete_managers`. |
| Public / Signed-in users can execute SECURITY DEFINER function | Intencional — refere-se a `invitation_lookup`/`submit_response`, únicos pontos de entrada públicos do fluxo do respondente (GRANT para `anon, authenticated` necessário). | Nenhuma                                                                                    |
| Function Search Path Mutable                                  | Real — `touch_updated_at`, `crr_compute_levels`, `crr_guard_approval` não tinham `SET search_path` fixo (risco de search path hijacking).            | Corrigido — migration `20260720100000` fixa `search_path = public` nas três.              |

Scanner também reporta **58 packages · 14 known vulnerabilities** em
dependências — não triado nesta rodada; recomenda-se `npm audit` dedicado.

---

## Critérios de saída da Onda 0

- Nenhuma rota real acessível sem flag; nenhuma campanha abre.
- Nenhum PDF parece oficial (marca de RASCUNHO/limitações visível).
- Demos usam dados sintéticos.
- Claims de auditoria 100% corrigidos.
- Segurança aprova o baseline.
- Testes básicos verdes no CI.

---

## Como rodar verificações

```bash
npm run typecheck    # checagem de tipos (tsc --noEmit)
npm run lint         # eslint
npm run test         # vitest (unit) — 60 testes
npm run build        # build de produção
npm run pilot-gate   # verificação executável de prontidão para piloto (Onda 5)
```

Onda 5 (piloto) e Onda 6 (escala/billing live) exigem, além do código,
decisões operacionais e integrações externas — ver `docs/PILOT_GATE.md` e
`docs/RUNBOOK.md`. O billing real está atrás de `VITE_FLAG_BILLING` (fail-closed);
o scaffolding provider-agnóstico está em `src/lib/saas/billing.ts`.


## O-XL operational boundary (2026-09)

O-XL remains **DEMO SINTÉTICA**. `risk_engine=false`, `LICENSE_STATUS=GOVERNANCE_PENDING`, and `synthetic_only` remain mandatory. The canonical COPSOQ II-Br SHORT produces immutable cycle-level signals only; it never supplies probability, severity, classification, legal conclusion, diagnosis, or an automatic GRO risk. Qualified human review and explicit context are required before an approved decision can originate an action.

### Operational error taxonomy and retry policy

Application-facing errors are normalized by `src/lib/observability/error-taxonomy.ts` into stable codes such as `VALIDATION_FAILED`, `CONSENT_REQUIRED`, `K_ANONYMITY_NOT_MET`, `STALE_VERSION`, `FORBIDDEN`, `TIMEOUT`, and `DEPENDENCY_UNAVAILABLE`. User-facing messages contain the code only; tokens, emails, answers, tenant payloads, and database details are not emitted. Retry is allowed only for `TIMEOUT`, `DEPENDENCY_UNAVAILABLE`, and `RATE_LIMITED`, with bounded exponential backoff and the original idempotency key. Validation, consent, authorization, tenant, closed-cycle, k-anonymity, and stale-version failures are not retried automatically.

### Backup verification and restore rehearsal

Before any authorized environment promotion, an operator records the managed Postgres backup identifier, timestamp, retention window, and checksum/export receipt in the release evidence. A quarterly restore rehearsal uses an isolated database, restores the latest synthetic backup, runs all migrations and the complete pgTAP suite from zero, verifies `risk_engine=false`, RLS/ACL invariants, the canonical source lock, and zero real-worker rows, then destroys the isolated database. No production or real-worker data is used in this gate.

### Incident response

1. Stop the affected synthetic workflow and keep all real-worker/production flags disabled.
2. Preserve request correlation IDs, sanitized error codes, migration version, and audit-chain verification output; never copy request bodies, answers, tokens, emails, or tenant identifiers into tickets.
3. Classify the event as availability, authorization/tenant isolation, privacy, data integrity, or governance breach.
4. For isolation/privacy/integrity incidents, revoke affected access, freeze exports, and require independent review before rollback or re-enable.
5. Record containment, evidence, corrective migration or code change, regression results, and explicit reopening approval.

### Retention, deletion, and tenant lifecycle

Raw responses remain inaccessible to client roles and are never used for client-side differencing. Frozen signals are cycle-level, k-anonymous, immutable evidence tied to a synthetic closed cycle. Deletion requests and tenant teardown are operator-reviewed operations: revoke invitations, remove storage artifacts, preserve only the minimum audit evidence required by the approved retention policy, and verify cascade results without exposing individual responses. Real-worker retention/deletion policy is **not approved** and therefore cannot be activated.

### Rollback and release gate

Database changes are forward-only; historical migrations are immutable. Rollback means disabling the feature path, keeping `risk_engine=false`, and applying a tested corrective forward migration, not remote reset or migration repair. A release candidate must pass full local replay, pgTAP, unit/integration checks, typecheck, lint, build, secret scan, `git diff --check`, Track S read-only postflight, and synthetic API rehearsal. The real-worker/public/commercial gate remains closed.

### Current automated release-gate dependency result (2026-09-03)

`npm audit --omit=dev` now reports **0 vulnerabilities** after moving build-only packages to `devDependencies` and applying the four exact patch-level overrides documented in `docs/ORC-1_DEPENDENCY_RISK_MATRIX.md` (`browserslist`, `js-yaml`, `nanoid`, and `postcss`). The full development graph still reports six high findings in Cloudflare/emulation, image/HTTP tooling, and lint/type-analysis transitive paths (`@cloudflare/vite-plugin`, `brace-expansion`, `miniflare`, `sharp`, `undici`, and `wrangler`). They are marked `dev: true`, are not bundled into the current runtime artifact, and remain a maintenance requirement before any real-worker gate—not a production-reachable vulnerability waiver.

No `npm audit fix --force` or major dependency upgrade was applied. Any future dev-tool remediation must preserve the synthetic boundary and rerun typecheck, lint, unit tests, production/Track S builds, local O-XL rehearsal, and release check.

The deterministic local O-XL rehearsal is available as `npm run rehearsal:oxl:local`. It is local-only, refuses existing fixture IDs and remote URLs, uses real PostgREST/RPC paths, and must pass before any authorized Track S promotion. The real-worker/public/commercial gate remains closed.


## P1 — Promotion readiness factory (macro-onda, base main `81bf9b4`)

Auditoria completa de rotas, RPCs, migrations, roles e serviços com o objetivo
de consolidar o dashboard para avançar a staging e, depois, a um piloto real
controlado. Esta onda não promove o instrumento, não ativa piloto real, não
ativa `real_worker_use`, não registra rationale/licença/aprovação científica,
e não aplica nenhuma migration em banco público — apenas código de aplicação
(frontend/route handlers) foi alterado.

### Corrigido nesta onda

- **[P0] Endpoint público de IA sem rate limit** — `src/routes/api/public/estrategia-chat.ts`
  (chat "Sra. EstratégIA" na landing page) aceitava qualquer volume de
  requisições de qualquer visitante não autenticado antes de chamar o gateway
  de IA pago, sem nenhum limite por token/IP/janela de tempo.

  **Primeira correção (revisada e substituída na mesma onda):** um limitador
  de janela deslizante em memória de processo (`src/lib/rate-limit.server.ts`).
  A revisão do PR identificou corretamente que o alvo de deploy real é
  Cloudflare Workers (`@cloudflare/vite-plugin`, `wrangler.jsonc`), onde
  múltiplas instâncias/isolates não compartilham memória — o limitador em
  processo não limitava, de fato, o tráfego agregado em produção, e seu teto
  `MAX_BUCKETS` não era um limite rígido de memória.

  **Correção final:** limitador distribuído e transacional, baseado em banco
  (`src/lib/ai-chat-rate-limit.server.ts` + migration
  `20261001100000_ai_chat_rate_limit.sql`, tabela `ai_chat_rate_limits` + RPC
  `check_and_increment_ai_rate_limit`, `service_role`-only, `SECURITY
  DEFINER`). Decisão documentada na própria migration: um binding de Rate
  Limiting da Cloudflare foi avaliado e rejeitado para esta onda porque
  exigiria provisionamento no nível da conta Cloudflare (fora deste
  repositório) antes de existir — a abordagem transacional em Postgres é
  inteiramente testável contra o mesmo banco local/efêmero que o CI já usa
  (pgTAP + smoke de concorrência real), sem nenhum provisionamento externo.

  **Três camadas de limite, nesta ordem:** (1) **quota global** — um único
  contador de plataforma (`scope='global'`, chave fixa), 500 requisições/hora
  por padrão, verificado e reservado atomicamente antes de qualquer outra
  checagem ou chamada paga; não é contornável trocando `visitorToken` e/ou
  IP, porque não depende de nenhum dos dois. É expressa como **quota de
  chamadas**, não como teto monetário — este código não tem preço verificável
  do gateway de IA upstream (`gatewayError()` na rota só repassa os erros
  402/429 do próprio gateway; não computa custo), então afirmar um valor em
  R$/US$ exato seria uma alegação não verificável. (2) **por `visitorToken`**
  (12 req/min). (3) **por IP do cliente** (30 req/min; 10 req/min no bucket
  compartilhado "sem IP confiável", quando a origem não é confiável — ver
  abaixo).

  **Concorrência real corrigida:** a primeira versão desta RPC tinha uma
  lacuna real de concorrência — `SELECT ... FOR UPDATE` numa linha que ainda
  não existe não trava nada, então duas primeiras requisições simultâneas
  para a mesma chave nova podiam ambas tentar `INSERT` e a segunda falhar com
  um `23505` bruto e não tratado. Corrigido com `INSERT ... ON CONFLICT DO
  NOTHING` (semeadura idempotente) antes de travar a linha. Provado por:
  (a) `supabase/tests/database/31_ai_chat_rate_limit.test.sql` (lógica
  sequencial, 26 asserções) e (b) `scripts/smoke-ai-rate-limit-concurrency.mjs`
  (**concorrência real** — requisições HTTP simultâneas via `Promise.all`
  contra o PostgREST local, cada uma abrindo sua própria conexão/transação —
  prova que duas primeiras requisições simultâneas nunca geram `23505`, e que
  25 requisições simultâneas contra um limite de 10 admitem exatamente 10,
  nunca mais).

  **Limpeza sem cron:** não existe `pg_cron` neste projeto. Limpeza é
  oportunista (1% de chance por chamada bem-sucedida), e só remove linhas
  cuja janela terminou há mais de uma hora completa — muito além de qualquer
  `_window_seconds` real configurado — então um contador que ainda pode ser
  "a janela atual" de alguma requisição em curso nunca é removido (provado
  por teste dedicado).

  **Tetos técnicos de entrada/saída/duração da chamada:** `sanitizeMessages`
  já limitava a entrada (20 mensagens, 4000 caracteres cada). Adicionados
  `maxOutputTokens` (800) e um timeout de 30s via `AbortController` na
  chamada ao `streamText`, para que uma chamada que já passou pelo portão de
  limite/quota ainda não possa produzir saída ou duração ilimitadas.

  **Extração de IP não falsificável:** `getTrustedClientIp` usa
  exclusivamente o cabeçalho `cf-connecting-ip` (definido pela borda da
  Cloudflare, sobrescrevendo qualquer valor que o visitante tente enviar com
  esse mesmo nome) — `x-forwarded-for` NUNCA é usado como fallback, porque é
  um cabeçalho comum, controlável pelo cliente em caminhos que não passam
  pela borda da Cloudflare (ex.: dev local), e confiar nele permitiria
  falsificar IP e burlar o limite por IP. Quando não há IP confiável, a
  requisição cai em um bucket compartilhado "sem IP confiável" em vez de
  pular a verificação por IP silenciosamente.

  **Falha fechada:** se a chamada ao RPC do limitador (qualquer uma das três
  camadas) falhar por qualquer motivo (banco indisponível, erro de rede), a
  rota nega a requisição com 503 — não existe caminho de código que permita
  uma chamada paga ao gateway de IA quando o mecanismo de limite não pode ser
  consultado. Verificado por: inspeção direta do fluxo de controle da rota
  (os dois ramos de erro do limitador retornam antes de qualquer
  `createOpenAI`/`streamText`); teste unitário do helper
  (`src/lib/ai-chat-rate-limit.server.test.ts`, 16 testes); e **teste HTTP
  real do handler da rota**
  (`src/routes/api/public/estrategia-chat.handlers.test.ts`, 9 testes, com o
  provedor de IA mockado) — prova diretamente que a resposta é 429 com
  `Retry-After`, 503 quando o limitador está indisponível, e que o gateway de
  IA (`streamText`) nunca é chamado em nenhum caminho bloqueado, incluindo
  pela quota global com `visitorToken`/IP inéditos.

  **Limite residual conhecido:** a troca de `visitorToken` por si só não
  escapa do bucket por IP (coberto por teste), mas um atacante que também
  controla IPs rotativos (ex.: uma rede de proxies) ainda pode, em teoria,
  consumir uma fração maior da quota global antes de ser bloqueado por ela —
  nenhum rate limit por usuário anônimo é 100% imune a um adversário com IPs
  suficientes, mas a quota global agora limita o dano agregado mesmo nesse
  cenário. Isso é uma limitação aceita, não um defeito desta implementação;
  mitigação adicional (ex.: desafio CAPTCHA, allowlist geográfica) é uma
  decisão de produto fora do escopo desta onda.
- **[P1] Navegação mobile ausente** — `src/routes/_authenticated.tsx`: a
  sidebar era `hidden ... lg:flex` sem qualquer alternativa abaixo de 1024px;
  um usuário autenticado em tablet/celular não conseguia navegar entre seções
  do dashboard. Corrigido com uma barra superior fixa (`MobileTopBar`) visível
  só abaixo de `lg`, com um menu em gaveta (`Sheet`, componente já existente
  no design system) reaproveitando exatamente a mesma lista de navegação e a
  mesma lógica de permissão por persona já usada pela sidebar desktop (extraí-
  do para `NavLinks`/`AccountFooter` compartilhados — nenhuma regra de acesso
  foi duplicada ou alterada).
- **[P1] `<html lang="en">` e páginas 404/erro em inglês** — `src/routes/__root.tsx`:
  o atributo de idioma do documento estava `en` apesar do app ser 100% pt-BR;
  o `NotFoundComponent` (404) e o `ErrorComponent` (error boundary global)
  estavam inteiramente em inglês. Corrigidos para `pt-BR` e traduzidos.

### Identificado, não corrigido nesta onda (decisão humana necessária)

- **[P1] Modelo de token do respondente é mais fraco que o do revisor científico** —
  `invitations.token` (migration `20260512201741`) é armazenado em texto
  plano, reutilizável até 500 vezes, com expiração opcional. O padrão mais
  novo `scientific_review_invites` (migrations `20260929110000`/`120000`) usa
  hash SHA-256, uso único, revogável, expiração obrigatória (1-30 dias) e
  token bruto devolvido apenas uma vez. Portar o modelo de convite de
  resposta para esse padrão mais forte é uma mudança de esquema em uma tabela
  com dados reais de convites já existentes — fora do escopo seguro desta
  onda (que evita qualquer migration). Recomendação: tratar como item de
  design/segurança dedicado antes de um piloto real com volume relevante de
  convites.
- **[P2] Sem APM/rastreamento de erro de terceiros** — apenas logging
  estruturado com redação de PII (`src/lib/observability/logger.ts`) e
  taxonomia fechada de erros (`error-taxonomy.ts`); nenhum Sentry/Datadog/
  equivalente integrado. Aceitável para o estágio atual; recomendado antes de
  operação real em escala.
- **[P2] Bundle da landing page** — `PublicEstrategIAChat` (montado em
  `src/routes/index.tsx`) é carregado no bundle principal sem `React.lazy`;
  nenhum código do app usa `import()` dinâmico em lugar nenhum. Não é um
  bloqueador de promoção (a build e os testes passam, o app funciona), mas é
  uma otimização de carregamento mobile recomendada para uma iteração futura.
- **[P0 baixo-risco, não fixável sem migration] `invitation_lookup` sem rate
  limit próprio** — só o 144-bit de entropia do token protege contra
  enumeração; `submit_response` já tem limite de taxa, mas o lookup em si não.
  Mesma classe de decisão do item de token acima — requer mudança de RPC/
  esquema, fora do escopo desta onda.

### Confirmações de segurança/operação (sem alteração de código)

- **Migrations nunca são aplicadas automaticamente em produção** — confirmado
  e documentado em detalhe em `docs/P1_MIGRATION_SAFETY_CONFIRMATION.md`. CI
  só usa `supabase start` + `supabase db reset --local` (efêmero); nenhum
  `supabase db push`/`link` existe em código de automação deste repositório.
- **Cadeia de auditoria** (`append_audit_event`/`verify_audit_chain`) já tinha
  um bug de ordenação real corrigido em `20260926100000_fix_audit_chain_ordering_race.sql`
  (coluna `seq` identity substituindo `ORDER BY created_at DESC, id DESC`) —
  versão atual está correta, nenhuma ação adicional necessária nesta onda.
- **`app_role`** tem 6 valores no enum (`owner, admin, dpo, manager, viewer,
  respondent`); `respondent` nunca é atribuído em nenhuma migration lida —
  valor de enum morto, risco baixo, não removido nesta onda (remover um valor
  de enum é uma operação de esquema, fora do escopo sem-migration desta onda).

### Matriz de cobertura funcional por perfil

Ver artefato produzido nesta sessão (`Matriz de cobertura funcional por perfil`)
para o mapeamento completo de fluxos × perfis (anon, respondent-token,
reviewer-token, viewer, manager, sst, platform_admin).
