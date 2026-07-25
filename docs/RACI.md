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

| Capacidade             | Accountable (A) | Responsible (R) | Consulted (C) | Informed (I) |
| ---------------------- | --------------- | --------------- | ------------- | ------------ |
| Release                | Carlos Jacobino | Carlos Jacobino | —             | —            |
| Instrumento científico | Carlos Jacobino | Carlos Jacobino | —             | —            |
| Privacidade (LGPD/DPO) | Carlos Jacobino | Carlos Jacobino | —             | —            |
| Segurança              | Carlos Jacobino | Carlos Jacobino | —             | —            |
| Billing/Financeiro     | Carlos Jacobino | Carlos Jacobino | —             | —            |
| Suporte ao cliente     | Carlos Jacobino | Carlos Jacobino | —             | —            |
| Incidentes             | Carlos Jacobino | Carlos Jacobino | —             | —            |
| Staging/Infraestrutura | Carlos Jacobino | Carlos Jacobino | —             | —            |
| Customer Success       | Carlos Jacobino | Carlos Jacobino | —             | —            |
| Claims/Marketing       | Carlos Jacobino | Carlos Jacobino | —             | —            |

---

## Owners nomeados

| Papel              | Nome            | Backup                      | Contato                     |
| ------------------ | --------------- | --------------------------- | --------------------------- |
| Incident Commander | Carlos Jacobino | — (acumula até contratação) | minhafelicidadebr@gmail.com |
| Release Manager    | Carlos Jacobino | —                           | minhafelicidadebr@gmail.com |
| Security Owner     | Carlos Jacobino | —                           | minhafelicidadebr@gmail.com |
| Privacy/DPO Owner  | Carlos Jacobino | —                           | minhafelicidadebr@gmail.com |
| Engineering Lead   | Carlos Jacobino | —                           | minhafelicidadebr@gmail.com |
| CS Lead            | Carlos Jacobino | —                           | minhafelicidadebr@gmail.com |
| Support Owner      | Carlos Jacobino | —                           | minhafelicidadebr@gmail.com |
| Finance Owner      | Carlos Jacobino | —                           | minhafelicidadebr@gmail.com |
| Scientific Owner   | Carlos Jacobino | —                           | minhafelicidadebr@gmail.com |

> **Nota:** Founder acumula todos os papéis na fase de pré-lançamento.
> À medida que o time cresce, os papéis devem ser redistribuídos e este
> documento atualizado. Nenhum papel pode ficar sem owner nomeado.

---

## Escalation path

1. Owner direto (SLA: 15min para ack)
2. Backup do owner (SLA: 30min)
3. Incident Commander (SLA: 1h)
4. Founder (SLA: 2h)

---

## Canais

| Canal        | Plataforma                               | Membros         |
| ------------ | ---------------------------------------- | --------------- |
| #incidentes  | WhatsApp (grupo)                         | Carlos Jacobino |
| #privacidade | E-mail (minhafelicidadebr@gmail.com)     | Carlos Jacobino |
| #suporte     | E-mail (contato@felicidadeparatodos.org) | Carlos Jacobino |
| #release     | GitHub Issues/PRs                        | Carlos Jacobino |
| #comunicacao | E-mail + WhatsApp                        | Carlos Jacobino |

---

## Critérios de aceite (Gate G0)

- [ ] 100% dos owners preenchidos acima
- [ ] Backups definidos para cada owner
- [ ] Canais criados e testados (mensagem de teste enviada)
- [ ] Escalation path publicado
- [ ] Todos os owners confirmaram disponibilidade
- [ ] Zero P0 sem owner atribuído
