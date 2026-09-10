# ORC-2 Reconciliation Matrix

**Produto:** Felicidade NR-1 / NR-1 Olga  
**Base main/Lovable:** `f7adfb4962e945b1d80ed6f42c3cef9eb095da11`  
**Referência ORC-1:** `f1c6c4b4a47eab7c3dcaef972654f820822c3196`  
**Branch ORC-2:** `reconcile/orc2-operational`  
**Track S:** `fvpsqsoscxcorrtjbode`

## Decisão de convergência

`main` é a fonte de UX pública, landing, navegação/header e chat de visitantes.
ORC-1 é a fonte de verdade para ciência, privacidade, segurança, operação GRO,
auditoria e gates fail-closed. O alvo ORC-2 combina esses contratos sem reverter
a evolução pública de main.

| Domínio | Main/Lovable | ORC-1 | Decisão ORC-2 | Evidência / risco |
|---|---|---|---|---|
| Segurança | Melhorias recentes e backend ainda sem o hardening completo ORC-1 | ACL/RLS, SECURITY DEFINER, allowlist, tenant isolation, TRUNCATE/REFERENCES/TRIGGER hardening | **RESTORE_ORC1 + bridge semântico** | Não enfraquecer por compatibilidade |
| Científico | UX e instrumentos legados/demo coexistem | COPSOQ II-Br SHORT canônico, 40 itens/23 dimensões, source-lock | **RESTORE_ORC1** | Hash canônico obrigatório; licença pendente |
| Respondente | Fluxo atual existe, mas não é suficiente como contrato canônico | Consentimento, binding, 40 respostas, validação server-side e idempotência | **MERGE_SEMANTICALLY** | Preservar UX apenas onde não altera semântica |
| Scoring | Instrumentos/demo e scoring existentes | Scoring canônico por item/dimensão, sem risco ocupacional automático | **RESTORE_ORC1** | Sinal psicossocial separado de risco GRO final |
| K-anonimato | Acesso agregado da linha atual | RPCs agregadas, mínimo e anti-differencing | **RESTORE_ORC1** | Nunca expor respostas individuais |
| GRO | Componentes parciais/legados | Contexto, exposição, revisão humana versionada e aprovação | **RESTORE_ORC1** | `risk_engine=false` permanente |
| Auditoria | Correção recente de permissão | Hash-chain, viewer `/audit`, linhagem operacional | **MERGE_SEMANTICALLY** | Manter correção de permissão de main |
| Ações | UI atual parcialmente divergente | Ação aprovada, evidência, eficácia, reassessment e stale-version | **RESTORE_ORC1** | Fluxo zero-console |
| Evidência | Documentos/UX públicos atuais | Linhagem signal→review→action→evidence→effectiveness | **RESTORE_ORC1** | Hash e governança preservados |
| Efetividade | Não é contrato completo em main | Registro e verificação de eficácia/reavaliação | **RESTORE_ORC1** | Encerramento exige eficácia |
| Papéis | Navegação/header mais recente | Persona guards e limites de papel | **MERGE_SEMANTICALLY** | Main UX + guards ORC-1 |
| UX público | Landing premium, imagens, navegação e CTA atuais | Landing mais antiga/menor | **KEEP_MAIN** | Não regressar landing pública |
| Chat | Persistência de visitante, histórico, streaming, sanitização e formulário | Não é fonte equivalente | **KEEP_MAIN** | Não chamar de RAG; RAG futuro |
| Documentação | Planejamento Lovable/main | Readiness, runbooks, evidências e matriz ORC-1 | **MERGE_SEMANTICALLY** | Um conjunto ORC-2 canônico |
| Migrations | Ledger Lovable atual não comprovado para ORC-1 34–43 | 43 migrations locais validadas | **OBSOLETE_ORIGINAL_NAMES; BRIDGE_PLAN** | Não replayar nem aplicar cegamente ao público |
| Testes | CI e testes da linha main | 493 pgTAP, 286 Vitest, rehearsals e scans ORC-1 | **MERGE_ORC1 + PRESERVE_MAIN** | Reexecutar na fronteira ORC-2 |
| Scripts | `pilot-gate`/`release-check` | postflight, preflight, pgTAP, smoke e rehearsals | **MERGE_ORC1** | One-shot, sem watch |

## Conflitos deliberados

- O `vite.config.ts` e o cliente Supabase devem preservar a compatibilidade de
  publicação de main, mas o modo Track S deve permanecer fail-closed e sem
  fallback silencioso para backend histórico.
- A landing e os componentes de chat de main não serão substituídos pela linha
  ORC-1. O chat será descrito como streaming com persistência/sanitização, não
  como RAG verificável.
- As migrations ORC-1 históricas 34–43 não serão tratadas como plano de
  aplicação pública. ORC-2 produzirá bridges forward-only agrupadas por
  segurança, COPSOQ e GRO operacional, com precondições e pós-condições.
- O instrumento demo pode permanecer em fixtures explícitos, mas não pode ser
  selecionado como caminho COPSOQ operacional canônico.

## Estado inicial do gate

- `BASE_MAIN_HEAD` confirmado no HEAD Lovable informado.
- `ORC1_REFERENCE_HEAD` confirmado na feature branch remota.
- Nenhuma escrita no banco público realizada.
- `RAG_VERIFIABLE=NOT_IMPLEMENTED/FUTURE` até haver retrieval/source-grounding
  verificável.
- `LICENSE_STATUS=GOVERNANCE_PENDING`.
- `REAL_WORKER_USE=false`.
