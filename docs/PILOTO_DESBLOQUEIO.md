# HISTÓRICO — CHECKLIST DE DESBLOQUEIO DO PILOTO — Dados Reais

> Não publicar como oferta. Este documento é um gate interno; B1–B4 permanecem sem preço e sem contratação pública até liberação documentada.


**Objetivo:** virar a chave de DEMO SINTÉTICA → PILOTO CONTROLADO com dados
reais de trabalhadores, com segurança regulatória, científica e operacional.

**Regra de ouro:** nenhuma etapa pode ser pulada. A última ação (ligar as flags)
só acontece após TODAS as anteriores estarem verdes. Fail-closed.

**Estado atual:** 🔴 BLOQUEADO — flags de operação real desligadas.

---

## FASE 1 — Instrumento científico (o maior bloqueador)

Sem isso, qualquer coleta é cientificamente inválida. É o item de maior prazo.

- [ ] **1.1** Obter licença do COPSOQ II
  - Contato: COPSOQ International Network / NRCWE (Dinamarca) — copsoq@nfa.dk
  - Alternativa Brasil: versão validada PT-BR (verificar direitos de uso)
  - Documentar: número da licença, escopo (comercial/SaaS), validade
- [ ] **1.2** Transcrever o instrumento para manifesto digital
  - Arquivo: `src/lib/instruments/copsoq2-real.ts` (seguir schema de `types.ts`)
  - Itens reais, escalas, polaridades, regras de reversão e scoring
  - Ver guia: `docs/COPSOQ_ONBOARDING.md`
- [ ] **1.3** Golden tests contra gabarito oficial
  - Escrever casos fixos: entradas conhecidas → scores esperados
- [ ] **1.4** Revisão científica — Revisor 1
  - Nome, credenciais, data, hash do manifesto revisado
- [ ] **1.5** Revisão científica — Revisor 2 (distinto do 1)
  - Nome, credenciais, data, hash do manifesto revisado
- [ ] **1.6** Transição de status → `production_approved`
  - Via `assertStatusTransitionAllowed` (exige os 2 approvals)

**Saída:** manifesto real com status `production_approved` no Registry.

---

## FASE 2 — Privacidade e jurídico (LGPD)

Dados de saúde mental são dados sensíveis (LGPD art. 11).

- [ ] **2.1** DPO nomeado e ativo (ver `docs/RACI.md`)
- [ ] **2.2** Base legal definida por finalidade
  - Consentimento (art. 7º, I + art. 11, I) para coleta psicossocial
- [ ] **2.3** Termos de Uso revisados por advogado (hoje: v0.2 rascunho)
- [ ] **2.4** Política de Privacidade revisada por advogado + DPO
- [ ] **2.5** DPA (Data Processing Agreement) com o cliente-piloto
- [ ] **2.6** Fluxo de consentimento do trabalhador implementado e testado
- [ ] **2.7** Política de retenção e purge definida
- [ ] **2.8** Threat model formal de anti-correlação documentado
- [ ] **2.9** Confirmar k-anonimato ≥ 5 funcionando (célula mínima)

**Saída:** `SECURITY_PRIVACY_RECEIPT.md` assinado pelo DPO.

---

## FASE 3 — Staging comprovado

Nada vai para produção sem ter sido exercitado em staging.

- [ ] **3.1** Projeto Supabase staging separado (não usar o de produção)
- [ ] **3.2** Secrets staging isolados
- [ ] **3.3** Todas as migrations aplicadas no staging
- [ ] **3.4** RLS/JWT testado por papel (cross-tenant denial comprovado)
- [ ] **3.5** Jornada completa em staging com dados sintéticos:
  - convite → resposta → scoring → masking → dashboard → documento
- [ ] **3.6** CI verde contra staging

**Saída:** `STAGING_EVIDENCE_PACK.zip`

---

## FASE 4 — Continuidade

Provar que a operação pode falhar e se recuperar.

- [ ] **4.1** Backup automático configurado (Supabase)
- [ ] **4.2** Restore testado em ambiente separado (com cronômetro)
- [ ] **4.3** Rollback de migration testado
- [ ] **4.4** RTO e RPO definidos e medidos
- [ ] **4.5** Runbook de incidente + tabletop executado (ata)
- [ ] **4.6** Runbook de incidente de privacidade + tabletop
- [ ] **4.7** Kill switch da IA (EstratégIA) testado

**Saída:** `CONTINUITY_EVIDENCE_PACK.zip`

---

## FASE 5 — Conselho de Release (Gate G7)

- [ ] **5.1** `npm run release:check` verde (hoje 13/14)
- [ ] **5.2** `npm run test` verde (138+ testes)
- [ ] **5.3** `npm run pilot-gate` verde
- [ ] **5.4** Zero P0 abertos
- [ ] **5.5** Owners atribuídos (RACI 100%)
- [ ] **5.6** Instrumento aprovado (Fase 1 completa)
- [ ] **5.7** Contrato do piloto assinado
- [ ] **5.8** Go/No-Go assinado pelo Release Manager

**Saída:** `RELEASE_DECISION.md`

---

## FASE 6 — Virar a chave (só após 1-5 verdes)

⚠️ Executar APENAS quando todas as fases acima estiverem completas.

- [ ] **6.1** Vincular o ciclo do piloto ao `instrument_version_id` real
      (não ao DEMO_INSTRUMENT)
- [ ] **6.2** Nos Secrets do Lovable Cloud (ou ambiente de produção):
  ```
  VITE_PRODUCT_STAGE = piloto
  VITE_FLAG_REAL_CAMPAIGNS = true
  ```
- [ ] **6.3** No banco (SQL Editor), habilitar o motor de risco:
  ```sql
  UPDATE public.runtime_gates SET enabled = true WHERE key = 'risk_engine';
  ```
  O gate vive em `public.runtime_gates` (migration `20260728100000`). A tabela
  tem RLS sem policy de escrita, então o flip só é possível por acesso direto ao
  banco — nenhum cliente da API consegue ligar, mesmo sendo owner.
  Para desligar: `UPDATE public.runtime_gates SET enabled = false WHERE key = 'risk_engine';`

  > Histórico: a migration `20260718120000` implementou este gate via GUC
  > (`ALTER DATABASE ... SET app.enable_risk_engine`). Em Postgres gerenciado
  > isso exige superusuário e falha com `42501`, deixando o gate sem estado
  > "ligado" alcançável. Substituído em 28/07/2026.
- [ ] **6.4** Republicar o app
- [ ] **6.5** Verificar que o banner mudou de "DEMO SINTÉTICA" para "PILOTO"
- [ ] **6.6** Abrir 1 ciclo real controlado (escopo limitado, 1 unidade)
- [ ] **6.7** Monitorar: primeira resposta real, scoring, k-anonimato

**Saída:** piloto controlado ativo com 1 cliente, escopo restrito.

---

## Ordem de prazo estimada

| Fase             | Prazo típico | Depende de                |
| ---------------- | ------------ | ------------------------- |
| 1 — Instrumento  | 4-12 semanas | Licença externa (gargalo) |
| 2 — Privacidade  | 2-4 semanas  | Advogado + DPO            |
| 3 — Staging      | 1 semana     | Engenharia                |
| 4 — Continuidade | 1 semana     | Engenharia                |
| 5 — Release      | 2-3 dias     | Todas anteriores          |
| 6 — Virar chave  | 1 dia        | Fase 5 verde              |

**Gargalo crítico:** Fase 1 (licença COPSOQ). Comece por ela HOJE, em paralelo
com a venda dos serviços da Pista A que não precisam de dados reais.

---

## O que permanece no escopo comercial sem coleta real

Enquanto as fases condicionadas permanecem bloqueadas, a superfície `/services` pode registrar interesse nas opções A1–A3 derivadas do catálogo:

- A1 — Compreender, como entrada recomendada;
- A2 — Preparar, somente após A1 ou evidência equivalente validada em qualificação assistida;
- A3 — Comprovar, complemento opcional para procurement, jurídico e compliance.

Os valores de referência são exibidos apenas como “a partir” no catálogo. Este checklist não autoriza contratação, não cria preço, não libera B1–B4 e não substitui qualquer registro documental exigido pelos gates.
