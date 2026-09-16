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
