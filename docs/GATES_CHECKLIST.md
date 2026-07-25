# CHECKLIST DE GATES — PulsoLab NR-1

Use esta lista no War Room diário. Cada gate produz um Evidence Pack.
Gate verde = pode avançar; gate vermelho = bloqueado (fail-closed).

---

## G0 — Responsabilidade

- [ ] Incident Commander nomeado
- [ ] Owner de Segurança nomeado
- [ ] Owner de Privacidade/Jurídico nomeado
- [ ] Owner de Engenharia nomeado
- [ ] Owner de Customer Success nomeado
- [ ] Owner de Suporte nomeado
- [ ] Owner Financeiro/Billing nomeado
- [ ] Release Manager nomeado
- [ ] Substitutos definidos para cada owner
- [ ] Matriz RACI publicada

**Saída:** `ACCOUNTABILITY_RECEIPT.md`

---

## G1 — Staging

- [ ] Projeto Supabase staging criado (separado de produção)
- [ ] Domínio staging separado
- [ ] Secrets staging separados (não compartilham com prod)
- [ ] Migrations 100% aplicadas no staging
- [ ] Edge Functions publicadas no staging
- [ ] Gateway de pagamento em sandbox (Stripe test mode)
- [ ] CRM/e-sign/help desk em sandbox
- [ ] Dataset sintético carregado (seed versionado)
- [ ] Logs e tracing configurados
- [ ] CI verde contra staging
- [ ] Banco verde (zero migrations pendentes)

**Saída:** `STAGING_EVIDENCE_PACK.zip`
**Script:** `npm run release:check` (verifica subset automatizável)

---

## G2 — Segurança e Privacidade

- [ ] Testes RLS/JWT por papel (owner/admin/manager/viewer/respondent)
- [ ] Cross-tenant denial comprovado (org A não vê org B)
- [ ] Platform operator review (platform_admins não vaza dados)
- [ ] Token security (convites expiram, single-use, email match)
- [ ] Célula mínima (k-anonimato ≥ 5) verificada
- [ ] Legal acceptance (termos aprovados pelo jurídico)
- [ ] Política de retenção definida e implementada
- [ ] Purge funcional (exclusão de conta/dados)
- [ ] DPO review assinado
- [ ] Threat model documentado
- [ ] Access review (quem tem acesso ao quê)

**Saída:** `SECURITY_PRIVACY_RECEIPT.md`

---

## G3 — Continuidade

- [ ] Backup executado e verificado
- [ ] Restore testado em ambiente separado (com cronômetro)
- [ ] Rollback de migration testado
- [ ] RTO definido e medido
- [ ] RPO definido e medido
- [ ] Capacity envelope definido (máx. pilotos simultâneos)
- [ ] Incident tabletop executado (ata produzida)
- [ ] Privacy incident tabletop executado
- [ ] Kill switch de IA testado (EstratégIA desligável)
- [ ] Customer communication drill testado

**Saída:** `CONTINUITY_EVIDENCE_PACK.zip`

---

## G4 — Purchase-to-Activation

- [ ] Proposta versionada criada
- [ ] Contrato assinado (e-sign sandbox)
- [ ] Checkout iniciado e concluído (Stripe test mode)
- [ ] Webhook recebido e verificado (HMAC)
- [ ] Reconciliação de evento (subscription criada)
- [ ] Entitlement resolvido server-side (resolveEntitlements)
- [ ] Workspace provisionado (provision_subscription)
- [ ] Onboarding executado (retomável)
- [ ] Readiness gate passado
- [ ] Campanha sintética criada no workspace
- [ ] Idempotência de webhook verificada

**Saída:** `PURCHASE_TO_ACTIVATION_TRACE.json`

---

## G5 — Jornada NR-1

- [ ] Manifesto de instrumento carregado (hash verificável)
- [ ] Release hash calculado e registrado
- [ ] Itens renderizados corretamente no respondente
- [ ] Respostas submetidas (submit_response com whitelist)
- [ ] Scoring calculado (motor determinístico)
- [ ] Masking / k-anonimato verificado
- [ ] Cockpit / dashboard exibe agregados
- [ ] Inventário de riscos criável
- [ ] Plano de ação com owner e prazo
- [ ] Evidência anexável e auditável
- [ ] QBR snapshot gerado
- [ ] Relatório com status (rascunho/revisado/aprovado)

**Saída:** `NR1_JOURNEY_DOSSIER.zip`

---

## G6 — Customer Success

- [ ] Success Plan criado para conta piloto
- [ ] Milestones definidos
- [ ] Health Score calculável
- [ ] Ticket de suporte criado e respondido
- [ ] CES medido
- [ ] CSAT medido
- [ ] NPS medido
- [ ] Closed loop (feedback → ação → comunicação)
- [ ] QBR executado
- [ ] Renewal simulation executada

**Saída:** `CUSTOMER_SUCCESS_RECEIPT.md`

---

## G7 — Release

- [ ] `npm run release:check` verde
- [ ] `npm run test` verde (138+ testes)
- [ ] `npm run typecheck` verde
- [ ] `npm run lint` 0 erros
- [ ] `npm run build` verde
- [ ] DB contracts verificados (migrations aplicáveis)
- [ ] Dependency audit 0 vulnerabilidades (`npm audit`)
- [ ] Zero P0 abertos
- [ ] Exceções documentadas e aceitas
- [ ] Go/No-Go assinado pelo Release Manager
- [ ] Rollback point definido
- [ ] Release notes publicadas

**Saída:** `RELEASE_DECISION.md`

---

## Critérios de GO/NO-GO

### GO — Serviços de prontidão (Pista A)

Sem dados reais + contrato claro + claims prudentes + owner + entrega definida.

### GO — Piloto controlado

Release check verde + todos os gates G0–G5 verdes.

### GO — SaaS Assistido

Piloto bem-sucedido + G6 verde + billing live.

### NO-GO (qualquer um bloqueia)

Owner ausente | restore não testado | contrato incompleto | instrumento não
aprovado | RLS sem prova | overclaim | dados reais em demo | release check
vermelho.
