# ADR-0003 — Governança de risco (separar sinal de classificação)

- Status: Aceito (Onda 0)
- Data: 2026-07-18

## Contexto

`compute_cycle_risk` derivava a probabilidade diretamente da média das respostas
via `WIDTH_BUCKET` e a severidade por substring do nome da dimensão, multiplicando
os dois e apresentando o resultado como "risco" (migration `20260512201741`,
EVD-C-012; Lente 13, P0 4). A mesma função podia materializar respostas SRQ-20
como risco 1–25. Não há contextualização de atividade, fonte, exposição, agravos,
controles ou revisão humana.

## Decisão

1. **Onda 0:** desativar a fórmula automática — fail-closed no cliente
   (`flags.riskEngine`) e no banco (GUC `app.enable_risk_engine`, migration
   `20260718120000`). A "Matriz de risco" exibe apenas dados quando habilitada.

   > **Emenda de 28/07/2026 — mecanismo do gate.** A decisão de manter o motor
   > fail-closed no banco permanece válida e inalterada. Apenas o mecanismo
   > mudou: o GUC `app.enable_risk_engine` era inacionável em Postgres
   > gerenciado (PG 15+ exige superusuário para parâmetro customizado em nível
   > de banco/papel; falha com `42501`), o que deixava o gate sem estado
   > "ligado" alcançável — fail-permanent em vez de fail-closed. Substituído
   > pela tabela `public.runtime_gates` com RLS sem policy de escrita
   > (migration `20260728100000`). Mesma exceção `risk_engine_disabled`, mesmo
   > ERRCODE, e ganho de auditabilidade (`updated_by`, `updated_at`).
2. **Onda 3 (46–75 dias):** implementar Contextual Risk Review humano:
   score psicométrico → dado qualitativo → atividade → fonte/circunstância →
   exposição → agravo → controle → eficácia → proposta P/S → revisão responsável →
   aprovação → versão.
3. SRQ-20 nunca alimenta o motor de risco (instrumento separado).
4. Documentos mostram status (rascunho/revisado/aprovado), responsável, critérios,
   limitações, fonte, versão e "não substitui PGR consolidado" quando aplicável.

## Consequências

- Elimina laudo automático inválido.
- Requer workflow de revisão humana e critérios versionados antes de reativar.
