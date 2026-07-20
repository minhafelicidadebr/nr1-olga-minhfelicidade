# Plano — Maturidade NR-1 + SaaS Premium (Avaliações & Controles)

## Ato 1 — Diagnóstico ToT de Maturidade NR-1 (sem código)

Comitê interdisciplinar avalia 6 eixos do Guia MTE 2026 vs. o que já existe no app (rotas `_authenticated.*`, `estrategia.functions.ts`, `controls.ts`, `audit_chain` planejada). Entrego matriz de maturidade 1–5 por eixo:

| Eixo NR-1 (Guia MTE 2026)                | Hoje | Alvo | Gap principal                                                      |
| ---------------------------------------- | ---- | ---- | ------------------------------------------------------------------ |
| GRO — Inventário de riscos psicossociais | 3    | 5    | Falta trilha auditável (Sprint 4)                                  |
| Participação/consulta (CIPA, canais)     | 2    | 4    | Controles marcam existência, não uso                               |
| Ergonomia AEP/AET integrada              | 1    | 3    | Não coberto — só COPSOQ                                            |
| Plano de ação com hierarquia de controle | 3    | 5    | Kanban existe; falta classificar (eliminar/substituir/EPC/EPI/adm) |
| Monitoramento e melhoria contínua        | 2    | 4    | Falta comparar ciclos (Sprint 2 já cobre em parte)                 |
| Evidência documental / retenção          | 2    | 5    | Sprint 4 (audit_chain + benchmark) resolve                         |

Entrego como card no Dashboard: **"Índice de Maturidade NR-1"** (média ponderada 0–100) + radar 6 eixos, calculado por serverFn puro sobre dados já existentes. Sem migração.

## Ato 2 — Redesign "Avaliações" (referência: print 1)

Rota alvo: `_authenticated.cycles.tsx` (renomeio visual para "Avaliações" mantendo path). Aplicar padrão dos prints:

- **Header premium**: título + subtítulo + 3 CTAs (`Resumo Consolidado`, `Importar Planilha`, `+ Nova Avaliação`) usando `<SectionHeader action>` já criado na Sprint 1.
- **Faixa de alerta amarela** ("N avaliações paradas — sem resposta há +7d") calculada de `cycles.updated_at` + `action_items` sem resposta.
- **Filtros em pílulas**: busca, empresa, ordenação, STATUS (Ativas/Arquivadas/Todas), COLETA (Todas/Com respostas/Sem respostas) — estado local, zero backend novo.
- **Card por avaliação** com chips coloridos idênticos ao print: `N respostas`, `Link Geral`, `Setores`, `Comunicado`, `Texto PGR`, `Controles (N)`, `QR Geral`, `Logo`, `Ver Resultados`. Cada chip é `<Link>` para rota existente ou abre modal.
- **Progresso mínimo** (ex.: "9/20 (45%) — mínimo 12 (60%) · faltam 3") derivado de `action_items` já contados.
- **Ações rodapé**: arquivar (ícone laranja) + excluir (ícone vermelho) — já suportado no schema.

Sem nova tabela. Só reorganização visual + queries que já existem em `cycles.tsx`.

## Ato 3 — Redesign "Controles Implantados" (referência: print 3)

Rota alvo: `_authenticated.controls.tsx`. Substituo layout atual por **modal/página em seções colapsáveis** exatamente como o print:

- Banner verde topo com "Como funciona" (3 bullets) — texto já vem de `CONTROL_CATEGORIES`.
- 6 seções (Governança, Comunicação, Saúde, Liderança, Desenvolvimento, Organização) — dados já em `control_catalog` + `CONTROL_CATEGORIES`.
- Cada item = checkbox grande + título negrito + descrição em cinza (schema já tem `description`).
- Bloco final **"Controles Personalizados"** com input + botão `Adicionar` → grava em `org_controls` com `control_key=null, custom_label=...` (schema já suporta).
- Rodapé fixo: `Cancelar` / `Salvar (N)` com contador vivo.

Zero migração. Reusa RPCs existentes de `org_controls`.

## Ato 4 — Amarração no SaaS premium

- **Novo Dashboard KPI**: "Maturidade NR-1" (calculado no Ato 1) — cartão adicional em `_authenticated.dashboard.tsx`.
- **Co-piloto EstratégIA (já feito)** ganha quick-action nas 2 rotas redesenhadas: "Explicar minha maturidade NR-1" / "Sugerir 3 controles faltantes por eixo".
- **Sem regenerar PDF** nesta fase — só a UI e o índice de maturidade.

## Escopo técnico (para o time)

Arquivos tocados (estimativa):

- `src/routes/_authenticated.cycles.tsx` — redesign visual (Ato 2)
- `src/routes/_authenticated.controls.tsx` — redesign visual (Ato 3)
- `src/routes/_authenticated.dashboard.tsx` — +1 KpiCard + radar (Ato 4)
- `src/lib/maturity.functions.ts` (novo) — serverFn `getMaturityScore(orgId)` puro, 6 eixos ponderados
- `src/components/estrategia/EstrategIADrawer.tsx` — +2 quick-actions contextuais

Zero nova dependência. Zero migração. Zero edge function.

## Validação prometida

Por Ato: build verde + screenshot antes/depois + chamada real de serverFn com log. Relatório final separa **IMPLEMENTADO** vs **VALIDADO** vs **PENDENTE**, seguindo o protocolo Verified Coding Agent.

## Pergunta de bloqueio

Aprova começar pelo **Ato 2 (Avaliações)** — maior impacto visual e casa direto com o print 1 — ou prefere o **Ato 1 (Índice de Maturidade NR-1)** primeiro para já mostrar o "grau" que você pediu no Dashboard?
