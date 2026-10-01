# Release manifest — P1 promotion readiness factory

## Identidade

- Branch: `feat/p1-promotion-readiness-factory`
- Base: `main` @ `81bf9b4` (PR #32 mergeado); branch posteriormente também
  incorporou `origin/main` @ `be6904e` (merge `b31c25c`) para convergir com
  avanços externos da plataforma Lovable em `main`.
- PR: #33
- Commit mais recente desta rodada: `8af3720` ("Fix RPC concurrency gap; add
  global quota + opportunistic cleanup")
- Estado: `PROMOTION=false`, `REAL_WORKER_USE=false`, `PILOT_ACTIVE=false`
- Esta onda inclui UMA migration (`20261001100000_ai_chat_rate_limit.sql`,
  revisada em `8af3720`), criada e exercitada EXCLUSIVAMENTE contra o banco
  local/efêmero do CI (`supabase start` + `supabase db reset --local` +
  pgTAP + smoke de concorrência real) — não aplicada a nenhum banco
  público/staging/produção. Ver `docs/P1_MIGRATION_SAFETY_CONFIRMATION.md`.

## Histórico de convergência

1. `a13d27d` — correção dos achados P0/P1 originais (rate limit em memória,
   navegação mobile, idioma pt-BR).
2. `7297b73` — release manifest inicial.
3. `1ccb6df` — primeira troca para um limitador baseado em banco
   (`ai_chat_rate_limits` + `check_and_increment_ai_rate_limit`), substituindo
   o limitador em memória de processo (não coordenava entre instâncias do
   Cloudflare Workers).
4. `4bc451b` — correção de bug real encontrado pelo próprio CI (`now()` →
   `clock_timestamp()`; a janela nunca avançava dentro de uma transação).
5. `f99523a` — alinhamento de `@lovable.dev/vite-tanstack-config` com `main`
   (resolve um `npm ci` EUSAGE causado pela ref de merge do PR).
6. `b31c25c` — merge de `origin/main` (`be6904e`) na branch de trabalho.
7. `46143f9` — normalização de lint em dois arquivos trazidos pelo merge
   (`previewAuthStorage.ts`, `types.ts`), incluindo uma correção real de
   `prefer-const` que preserva o comportamento original do timer.
8. `8af3720` (**atual**) — corrige uma lacuna real de concorrência na RPC
   (`SELECT ... FOR UPDATE` numa linha inexistente não trava nada), adiciona
   quota global de chamadas (camada adicional, verificada antes das demais),
   tetos técnicos de saída/duração da chamada de IA, limpeza oportunista de
   contadores expirados, um script de smoke que prova concorrência real via
   requisições HTTP simultâneas, e testes diretos do handler HTTP da rota
   (não apenas do helper).

## Arquivos modificados/criados nesta rodada (commit `8af3720`)

| Arquivo | Status |
|---|---|
| `.github/workflows/ci.yml` | modificado — adiciona o passo de smoke de concorrência |
| `scripts/smoke-ai-rate-limit-concurrency.mjs` | novo |
| `src/lib/ai-chat-rate-limit.server.ts` | modificado — quota global, ordem de verificação |
| `src/lib/ai-chat-rate-limit.server.test.ts` | modificado — cobertura da quota global |
| `src/routes/api/public/estrategia-chat.handlers.test.ts` | novo — testes HTTP reais do handler |
| `src/routes/api/public/estrategia-chat.ts` | modificado — handlers exportados, tetos de saída/duração |
| `supabase/migrations/20261001100000_ai_chat_rate_limit.sql` | modificado — correção de concorrência, quota global, limpeza |
| `supabase/tests/database/31_ai_chat_rate_limit.test.sql` | modificado — 26 asserções (era 22) |

Para obter os hashes SHA-256 exatos do estado publicado no PR, execute a
partir da raiz do repositório (os valores mudam a cada commit; não são
fixados aqui como texto literal por esse motivo):

```powershell
git show --stat HEAD
foreach ($f in (git show --stat HEAD | Select-String '\|' | ForEach-Object { ($_ -split '\|')[0].Trim() })) {
  (Get-FileHash -Algorithm SHA256 -Path $f).Hash + "  " + $f
}
```

## Evidência de verificação — distinção explícita

### Executado localmente nesta sessão (confirmado, resultado observado diretamente)

| Verificação | Resultado |
|---|---|
| `npm run typecheck` | ✅ pass |
| `npm run lint` (arquivos alterados/novos) | ✅ 0 erros |
| `npx vitest run` (suíte completa) | ✅ 338/338 (313 originais + 16 testes do helper do limitador + 9 testes HTTP reais do handler da rota) |
| `npm run build` | ✅ pass |

### Executado via CI remoto (confirmado nesta sessão, run anterior ao commit `8af3720`)

| Verificação | Resultado |
|---|---|
| `database` job (pgTAP completo + smoke funcional) no commit `f99523a` | ✅ `files=32 plan=790 ran=790 not_ok=0` `RESULT=PASS`; smoke `RESULT=PASS` |
| `verify` job (typecheck/lint/test/build) no commit `f99523a` | ✅ pass |

### Pendente de confirmação no CI remoto (não observado ainda nesta sessão)

- O `database` job no commit `8af3720` (que inclui a correção de concorrência,
  a quota global, a limpeza oportunista, e o novo script de smoke de
  concorrência) — deve crescer para `plan=794 ran=794` (790 + 4 novas
  asserções pgTAP) e incluir a saída do novo passo "Smoke de concorrência
  real (rate limit do chat de IA)" com `RESULT=PASS`.
- O `verify` job no commit `8af3720`.
- Estes resultados devem ser confirmados lendo a execução real do GitHub
  Actions para este commit antes de qualquer decisão de merge — não foram
  presumidos neste documento.

## Comparação contra `main` @ `81bf9b4` / `be6904e`

- **Uma migration**, aditiva: tabela `ai_chat_rate_limits` (RLS habilitada,
  sem policy — deny-by-default; sem GRANT a anon/authenticated) e função
  `check_and_increment_ai_rate_limit` (`SECURITY DEFINER`, `service_role`-only).
  Nenhuma tabela/função/policy/grant pré-existente foi alterada.
- Nenhuma rota nova de escrita pública adicionada. O endpoint de chat
  continua no mesmo caminho (`/api/public/estrategia-chat`); a mudança é a
  adição de três camadas de verificação (quota global, por visitante, por
  IP) e de tetos de saída/duração antes da chamada ao gateway de IA.
- Navegação mobile e correções de idioma (commit `a13d27d`) permanecem
  inalteradas nesta rodada.
- Dois arquivos trazidos pelo merge de `main` (`previewAuthStorage.ts`,
  `types.ts`) foram normalizados por lint (commit `46143f9`) sem alteração
  de comportamento — ver esse commit para a justificativa linha a linha.

## Itens explicitamente fora desta onda

- Nenhum rationale metodológico, decisão de licença, ou aprovação científica
  foi registrado.
- Nenhuma promoção de instrumento, ativação de piloto real, ou
  `real_worker_use` foi executada ou habilitada.
- Nenhuma migration foi aplicada em banco público/staging/produção — a
  migration desta onda só foi exercitada no banco local/efêmero do CI.
- Nenhum deploy foi realizado; nenhum binding de Cloudflare foi provisionado
  ou configurado em qualquer conta real.
