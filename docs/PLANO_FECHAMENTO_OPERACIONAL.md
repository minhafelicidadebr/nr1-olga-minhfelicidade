# HISTÓRICO — PLANO DE FECHAMENTO OPERACIONAL — PulsoLab NR-1

> Não publicar como catálogo comercial. A proposta vigente é a Jornada de Prontidão e Governança NR-1 em `/services`; ofertas, datas, valores e hipóteses deste documento não são fonte pública.


**Data:** 23/07/2026
**Método:** Tree of Thoughts · Evidence-First · Release Fail-Closed
**Decisão:** Hipótese 4 (SaaS Assistido em ambiente controlado, precedido por
serviços de prontidão) — selecionada.

---

## Duas pistas paralelas

### Pista A — Receita segura imediata (AGORA)

Serviços que NÃO dependem de dados reais de trabalhadores:

1. Diagnóstico Executivo de Prontidão NR-1
2. Sprint de Governança e Implantação
3. Buyer Trust & Procurement Pack
4. Workshop de Arquitetura NR-1
5. Design Partner Sintético
6. Preparação de Piloto Controlado
7. Treinamento de Administradores (ambiente demo)

### Pista B — Fechamento do SaaS real (21 dias)

1. Staging comprovado
2. Continuidade (backup/restore/rollback)
3. Purchase-to-Activation
4. Operação assistida
5. Piloto controlado
6. Dados reais
7. Claims públicos
8. Escala

---

## Claims permitidos agora

- "plataforma em pré-lançamento operacional controlado"
- "ambiente demonstrativo com dados sintéticos"
- "apoia a estruturação da gestão"
- "jornada assistida de prontidão e governança"
- "módulos em validação operacional"
- "pilotos condicionados a gates"

## Claims proibidos agora

- "conformidade garantida"
- "PGR automático"
- "laudo automático"
- "100% anônimo"
- "SLA enterprise"
- "produção validada"
- "pronto para qualquer empresa"
- "elimina risco"
- "IA sem erro"

---

## Princípios inegociáveis

1. Release check é autoridade
2. Evidência > declaração
3. Staging antes de produção
4. Contrato técnico ≠ operação
5. Owner obrigatório
6. Fail-closed
7. Dados sintéticos por padrão
8. Sem overclaim
9. SaaS Assistido primeiro
10. Auditoria contínua

---

## Sequência comercial

1. Discovery → 2. Diagnóstico → 3. Sprint de Governança → 4. Design Partner →
2. Preparação de Piloto → 6. Conselho de Release → 7. Piloto Controlado →
3. SaaS Assistido → 9. Contrato anual → 10. Expansão

---

## Mínimo Produto Comercializável

### MSS (Minimum Sellable Service) — pode vender AGORA

- Proposta clara + contrato + dados sintéticos + entregáveis + owner + prazo +
  limitações + sem coleta de trabalhador + sem claim de conformidade.

### MS-SaaS (Minimum Sellable SaaS) — após gates

- Release check verde + staging + billing + entitlement + provisioning +
  onboarding + suporte + incident response + privacy + instrumento +
  Customer Success + exportação + renovação + evidência.

---

## Referências implementadas no código

| Artefato                        | Status                                   |
| ------------------------------- | ---------------------------------------- |
| Feature flags fail-closed       | ✅ `src/lib/flags.ts`                    |
| Billing state machine + Stripe  | ✅ `src/lib/saas/billing*.ts`            |
| Entitlements fail-closed        | ✅ `src/lib/saas/entitlements.ts`        |
| RBAC por convite                | ✅ migration `20260721120000`            |
| Platform admin (backoffice)     | ✅ migration `20260721110000`            |
| Captação de leads               | ✅ migration `20260721100000`            |
| Webhook endpoint                | ✅ `src/api/billing-webhook.ts`          |
| Checkout server fn              | ✅ `src/lib/saas/billing.functions.ts`   |
| Claims corrigidos (SEO/landing) | ✅ `src/routes/index.tsx`                |
| Termos/Privacidade v0.2         | ✅ `/terms`, `/privacy`                  |
| COPSOQ Onboarding guide         | ✅ `docs/COPSOQ_ONBOARDING.md`           |
| Pilot gate script               | ✅ `scripts/pilot-gate.mjs`              |
| Runbook                         | ✅ `docs/RUNBOOK.md`                     |
| CI (typecheck+lint+test+build)  | ✅ `.github/workflows/ci.yml`            |
| E2E setup (Playwright)          | ✅ `playwright.config.ts`                |
| Release check script            | 🆕 `scripts/release-check.mjs` (este PR) |
| Gates checklist executável      | 🆕 `docs/GATES_CHECKLIST.md` (este PR)   |
