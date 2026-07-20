# ADR-0001 — Instrumento canônico governado (Instrument Registry)

- Status: Aceito (Onda 0)
- Data: 2026-07-18

## Contexto

O fluxo do respondente rotulado como "COPSOQ II Médio" implementa apenas 16
dimensões-rótulo com uma escala híbrida (frequência/qualidade) e inversão de
polaridade incompleta (só conflito trabalho-família e assédio). O signup promete
versões de 41/76/119/53 itens que o runtime não diferencia. Isso caracteriza um
instrumento nominal sem instrumento real (Evidence Ledger EVD-C-003/004/005/006;
Lente 13, fraturas P0 1–3).

## Decisão

1. Nenhuma campanha real pode abrir com o instrumento atual. O fluxo é rotulado
   como **DEMO SINTÉTICA** e não afirma ser COPSOQ canônico.
2. A versão de produção do instrumento virá de um **Instrument Registry** com:
   `instrument_definitions`, `versions`, `items`, `scales`, `dimensions`,
   `scoring_rules`, `polarities`, `license_evidence`, `approvals`,
   `release_hash`.
3. Regra de bloqueio: uma versão só entra em coleta se estiver
   `PRODUCTION_APPROVED`, com golden tests 100% e paridade
   UI ↔ manifesto ↔ banco ↔ relatório.
4. O renderer conversacional deve **renderizar o manifesto**, não uma lista
   hardcoded, sem alterar wording nem misturar escalas.

## Consequências

- A UX conversacional é preservada como camada de experiência.
- O scoring atual não pode ser apresentado como resultado válido.
- Trabalho de Onda 1 (15–45 dias): portar/reconstruir engine com governança.
