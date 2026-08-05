# RELEASE AUTHORIZATION — Promoção Controlada A1–A3

**Produto:** Felicidade NR-1  
**Instituição:** Instituto Felicidade para Todos  
**Representante legal:** João Paulo Barboza  
**Escopo:** Teste controlado de promoção, captação de leads e contratação assistida dos serviços A1, A2 e A3  
**PR:** #15 (SHA `2d10ee5`)  
**Gate técnico:** PASS  
**Deploy:** merge em `main` = deploy automático no Lovable Cloud  
**Data de criação:** 2026-08-04  
**Última atualização:** 2026-08-05T00:24:35Z  

---

## 1. Release Scope

| Campo | Valor |
|---|---|
| Promotion mode | **controlled** |
| Pilot duration | **14 dias** |
| Worker data enabled | **false** |
| COPSOQ real collection enabled | **false** |
| Billing live enabled | **false** |
| Paid media enabled | **false** |

### Serviços habilitados

| Código | Serviço | Autorizado |
|---|---|---|
| A1 | Diagnóstico Executivo de Prontidão | ✅ |
| A2 | Sprint de Governança e Implantação | ✅ |
| A3 | Buyer Trust & Procurement Pack | ✅ |

### Limitações operacionais

- `lead_capture_only` — somente captação de leads profissionais
- `assisted_contracting_only` — contratação assistida (não self-service)
- `no_worker_data` — nenhum dado de trabalhador coletado
- `no_real_copsoq_collection` — nenhuma campanha COPSOQ real

### Proibições ativas

- Coleta de dados de trabalhadores
- Coleta COPSOQ II real
- SRQ-20
- Scoring psicossocial produtivo
- Geração automática de risco ocupacional
- Emissão de certificado de conformidade
- Billing live
- Serviços B1–B4

---

## 2. Legal

| Campo | Valor |
|---|---|
| Termos de Uso — versão | v0.2 |
| Termos — status | **approved_by_legal_representative_for_controlled_promotion** |
| Política de Privacidade — versão | v0.2 |
| Privacidade — status | **approved_by_legal_representative_for_controlled_promotion** |
| Revisão jurídica externa | pending (não bloqueia piloto controlado) |
| Aprovado por | **João Paulo Barboza** |
| Função | Representante legal do Instituto Felicidade para Todos |
| Aprovado em | **2026-08-05T00:24:35Z** |
| Revisão devida em | **2026-08-18** |
| Risk acceptance | **true** |

### Escopo da aprovação jurídica

A aprovação é limitada a:

- Captação de leads profissionais
- Contato comercial
- Qualificação
- Reuniões
- Propostas
- Contratação assistida
- Execução dos serviços A1, A2 e A3

---

## 3. Operação Comercial

| Campo | Valor |
|---|---|
| Owner comercial | **João Paulo Barboza** |
| Backup comercial | none (aceito para piloto controlado — 1 cliente ativo) |
| Owner resposta ao lead | **João Paulo Barboza** |
| SLA de resposta ao lead | **1 dia útil** |
| Horário comercial | **dias úteis, 09h00–18h00 BRT** |
| Canal de contato | **canais institucionais oficiais do Instituto Felicidade para Todos** |

---

## 4. Operação de Entrega

| Campo | Valor |
|---|---|
| Owner de entrega | **João Paulo Barboza** |
| Backup de entrega | none (aceito para piloto controlado) |
| Revisor de entrega | **João Paulo Barboza** |
| Método de entrega | **assistido** |
| Máximo de clientes ativos simultâneos | **1** |
| Máximo de leads qualificados | **20** |
| Máximo de propostas em paralelo | **3** |
| Duração do piloto | **14 dias** |

> O acúmulo temporário das funções de entrega e revisão é aceito somente para os serviços A1–A3 e para esta primeira operação controlada.

---

## 5. Governança do Release

| Campo | Valor |
|---|---|
| Release owner | **João Paulo Barboza** |
| Incident owner | **João Paulo Barboza** |
| Rollback authority | **João Paulo Barboza** |
| Release window | **dia útil, 09h00–11h00 BRT, monitoramento mínimo de 2h** |

### Procedimento de rollback

1. Registrar o SHA de `main` imediatamente anterior ao merge.
2. Executar smoke test após o deploy.
3. Diante de falha crítica, incidente de privacidade, perda de leads ou claim indevido → interromper a promoção.
4. Reverter o merge do PR #15 (`git revert` + push para `main`).
5. Confirmar o redeploy automático da versão anterior.
6. Executar novamente o smoke test.
7. Registrar o incidente e o receipt de rollback.

---

## 6. Autorização Final

| Campo | Valor |
|---|---|
| Status | **approved_for_controlled_promotion** |
| Autorizado por | **João Paulo Barboza** |
| Função | Representante legal do Instituto Felicidade para Todos |
| Autorizado em | **2026-08-05T00:24:35Z** |
| Merge allowed | **true** |
| Production deploy allowed | **true** |

### Condições para execução do merge

- [x] Atualização exclusivamente documental do arquivo de autorização
- [x] Atualização do receipt
- [ ] Commit e push no PR #15
- [ ] CI remota verde no novo SHA
- [ ] Worktree limpa
- [x] Nenhum campo obrigatório em PENDING
- [x] Limites e proibições permanecem ativos

### Pós-deploy obrigatório

Após o merge, executar smoke test público e entregar:

- Novo SHA de `main`
- Status do deploy
- Teste do formulário
- Teste do consentimento
- Teste da atribuição UTM
- Confirmação de recebimento do lead
- Verificação das páginas de Termos e Privacidade
- Verificação de que B1–B4, billing live e coleta real permanecem bloqueados
- Receipt final

---

*Autorização concedida por João Paulo Barboza, representante legal do Instituto Felicidade para Todos, exclusivamente para o teste controlado A1–A3. Qualquer ampliação de escopo requer nova autorização.*
