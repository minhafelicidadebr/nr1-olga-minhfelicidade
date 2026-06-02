## Sprint "Conformidade NR-01 Plena" — Diferenciadores Unicórnio

Com base no Manual NCOPSII, dois recursos estão marcados como ⭐ NOVO e formam o "moat" defensável da plataforma. Eles transformam o produto de "ferramenta de questionário" em "evidência jurídica auditável NR-01". Vou entregar os dois numa única sprint coesa porque compartilham a mesma camada de dados (ciclos, respostas, riscos).

### Bloco A — SRQ-20 (Self-Reporting Questionnaire / OMS)

Instrumento complementar ao COPSOQ: COPSOQ mede **exposição** (causa ambiental); SRQ-20 mede **desfecho** (impacto na saúde mental). Juntos = evidência mais robusta para PGR sob NR-01.

- Novo `cycle_instrument = 'srq20'` (já existe ciclo, só estendo o enum)
- Banco de 20 itens dicotômicos Sim/Não (PT-BR validado Mari & Williams 1986)
- Tela de resposta dedicada com termo de consentimento LGPD reforçado
- **Item 17 (ideação suicida) → tela de cuidado automática**: CVV 188, SAMU 192, CAPS, sem quebra de anonimato, sem bloqueio do envio
- Cálculo agregado: prevalência de TMC (% com ≥7 itens positivos), distribuição por gravidade, itens mais marcados
- Classificação por zonas: <25% verde · 25–35% amarelo · ≥35% vermelho (intervenção clínica)
- Atribuição obrigatória renderizada nos resultados (Harding 1980; WHO/MNH/PSF/94.8; Mari & Williams 1986)
- K-anonimato ≥5 mantido (reusa lógica existente)

### Bloco B — Controles Implantados + Alerta de Divergência

A NR-01 segue **risco bruto → controles → risco residual**. Declarar controles existentes traz três ganhos:
1. Plano de Ação para de sugerir o que já existe
2. Relatório lista controles oficialmente (evidência auditoria)
3. **Alerta de divergência**: controle declarado + dimensão correlata em vermelho ⇒ "revisar eficácia"

- Catálogo de 25+ controles em 6 categorias: Governança · Comunicação · Saúde · Liderança · Desenvolvimento · Organização
- Cada controle mapeado às dimensões COPSOQ que ele teoricamente mitiga (ex.: "Canal de denúncias" → comportamentos ofensivos, justiça)
- Controles personalizados pela organização (texto livre + dimensões cobertas)
- UI em `/_authenticated/company` com painel de gestão (checkboxes agrupados, modal de personalizados)
- Engine de divergência: para cada controle marcado, se alguma dimensão coberta estiver em zona vermelha no último ciclo fechado → emite `⚠ Alerta de Eficácia`
- Painel de alertas no Executive Dashboard + seção dedicada

### Estrutura técnica

```text
DB (1 migração):
  • ALTER TYPE cycle_instrument ADD VALUE 'srq20'
  • TABLE control_catalog (seed 25+ itens, categoria, dimensões mapeadas)
  • TABLE org_controls (org_id, control_key|custom_label, dimensions[], adopted_at)
  • RPC compute_control_divergences(org_id) → lista de alertas
  • GRANTs + RLS (org-scoped via current_org())

App:
  • src/lib/srq20.ts                  → catálogo dos 20 itens + cálculo agregado
  • src/lib/controls.ts               → catálogo seed + tipos
  • src/lib/controls.functions.ts     → serverFns: list, toggle, addCustom, divergences
  • src/routes/respond.$token.tsx     → branch SRQ-20 com tela de cuidado item-17
  • src/routes/_authenticated.controls.tsx (novo) → gestão de controles
  • src/routes/_authenticated.company.tsx → link para /controls
  • src/routes/_authenticated.executive.tsx → card de alertas de divergência
  • src/routes/_authenticated.cycles.tsx → opção "SRQ-20" ao criar ciclo
  • Componentes: SRQ20Form, CareScreenItem17, ControlCatalogPanel, DivergenceAlerts
```

### Princípios de execução (assertividade premium)

- Reuso máximo: `responses`, `invitations`, `compute_cycle_risk` já existem — apenas estendo
- Zero edge function nova: tudo via `createServerFn` + RLS existente
- Sem libs novas (sem Recharts/D3 extras) — uso tokens semânticos atuais
- 1 migração única consolidando tudo
- Sem regenerar PDFs nesta sprint (próxima sprint adiciona controles ao PDF) — foco em UI + dados consistentes

### Fora do escopo desta sprint (próximas)
- Logo upload por organização
- Comunicado Word editável
- Matriz AIHA 5×5 visual interativa
- Auto-save inline do Plano de Ação
- Periodicidade automática anual/bienal

Posso prosseguir com a migração + implementação?