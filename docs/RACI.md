# MATRIZ RACI — PulsoLab NR-1

**Status:** Rascunho · Preencher no War Room (Dias 1-3)
**Última atualização:** [DATA]

---

## Legenda

- **R** = Responsible (executa)
- **A** = Accountable (responde pelo resultado)
- **C** = Consulted (opinião consultada antes da decisão)
- **I** = Informed (notificado após a decisão)

---

## Matriz

| Capacidade | Accountable (A) | Responsible (R) | Consulted (C) | Informed (I) |
|---|---|---|---|---|
| Release | [Founder/Product] | [Release Manager] | Security, Legal, Eng | Comercial |
| Instrumento científico | [Scientific Owner] | [Evidence Steward] | Jurídico, SST | CS |
| Privacidade (LGPD/DPO) | [DPO/Legal] | [Privacy Owner] | Security, Eng | Comercial |
| Segurança | [Security Owner] | [Engineering] | Privacy | CS |
| Billing/Financeiro | [Finance Owner] | [Engineering] | Legal | CS |
| Suporte ao cliente | [CS Lead] | [Support Owner] | Engineering | Cliente |
| Incidentes | [Incident Commander] | [On-call Eng] | Legal, Security | Cliente |
| Staging/Infraestrutura | [Engineering Lead] | [DevOps] | Security | Produto |
| Customer Success | [CS Lead] | [CSM] | Produto | Comercial |
| Claims/Marketing | [Product/Legal] | [Marketing] | Scientific Owner | Vendas |

---

## Owners nomeados

| Papel | Nome | Backup | Contato |
|---|---|---|---|
| Incident Commander | [PREENCHER] | [PREENCHER] | [PREENCHER] |
| Release Manager | [PREENCHER] | [PREENCHER] | [PREENCHER] |
| Security Owner | [PREENCHER] | [PREENCHER] | [PREENCHER] |
| Privacy/DPO Owner | [PREENCHER] | [PREENCHER] | [PREENCHER] |
| Engineering Lead | [PREENCHER] | [PREENCHER] | [PREENCHER] |
| CS Lead | [PREENCHER] | [PREENCHER] | [PREENCHER] |
| Support Owner | [PREENCHER] | [PREENCHER] | [PREENCHER] |
| Finance Owner | [PREENCHER] | [PREENCHER] | [PREENCHER] |
| Scientific Owner | [PREENCHER] | [PREENCHER] | [PREENCHER] |

---

## Escalation path

1. Owner direto (SLA: 15min para ack)
2. Backup do owner (SLA: 30min)
3. Incident Commander (SLA: 1h)
4. Founder (SLA: 2h)

---

## Canais

| Canal | Plataforma | Membros |
|---|---|---|
| #incidentes | [PREENCHER] | IC, Security, Eng, Legal |
| #privacidade | [PREENCHER] | DPO, Legal, Security |
| #suporte | [PREENCHER] | CS, Support, Eng |
| #release | [PREENCHER] | RM, Eng, Product, Security |
| #comunicacao | [PREENCHER] | CS, Marketing, Founder |

---

## Critérios de aceite (Gate G0)

- [ ] 100% dos owners preenchidos acima
- [ ] Backups definidos para cada owner
- [ ] Canais criados e testados (mensagem de teste enviada)
- [ ] Escalation path publicado
- [ ] Todos os owners confirmaram disponibilidade
- [ ] Zero P0 sem owner atribuído
