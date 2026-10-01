# Release manifest — P1 promotion readiness factory

## Identidade

- Branch: `feat/p1-promotion-readiness-factory`
- Base: `main` @ `81bf9b4` (PR #32 mergeado)
- PR: #33
- Estado: `PROMOTION=false`, `REAL_WORKER_USE=false`, `PILOT_ACTIVE=false`
- Esta onda inclui UMA migration nova (`20261001100000_ai_chat_rate_limit.sql`),
  criada e exercitada EXCLUSIVAMENTE contra o banco local/efêmero do CI
  (`supabase start` + `supabase db reset --local` + pgTAP) — não aplicada a
  nenhum banco público/staging/produção. Ver
  `docs/P1_MIGRATION_SAFETY_CONFIRMATION.md` para a confirmação de que nenhum
  caminho de automação deste repositório poderia aplicá-la em produção.

## Histórico de convergência

1. **Commit `a13d27d`** — primeira correção dos achados P0/P1 (rate limit em
   memória de processo, navegação mobile, idioma pt-BR).
2. **Commit `7297b73`** — adição do release manifest inicial.
3. **Revisão do PR #33** identificou que o rate limiter em memória não
   coordena entre instâncias do Cloudflare Workers (alvo de deploy real) e
   que o teto `MAX_BUCKETS` não era um limite rígido.
4. **Esta convergência** — substitui o limitador em memória por um controle
   distribuído e transacional baseado em banco (`ai_chat_rate_limits` +
   `check_and_increment_ai_rate_limit`), com extração de IP não-falsificável
   (`cf-connecting-ip` apenas) e comportamento explícito de falha fechada.

## Arquivos modificados/criados nesta convergência (SHA-256)

| Arquivo | SHA-256 |
|---|---|
| `PRODUCTION_READINESS.md` | ver comando de verificação abaixo |
| `docs/P1_FUNCTIONAL_COVERAGE_MATRIX.md` | ver comando de verificação abaixo |
| `docs/P1_RELEASE_MANIFEST.md` | este arquivo — hash não autorreferenciável |
| `src/lib/ai-chat-rate-limit.server.ts` | ver comando de verificação abaixo |
| `src/lib/ai-chat-rate-limit.server.test.ts` | ver comando de verificação abaixo |
| `src/routes/api/public/estrategia-chat.ts` | ver comando de verificação abaixo |
| `supabase/migrations/20261001100000_ai_chat_rate_limit.sql` | ver comando de verificação abaixo |
| `supabase/tests/database/31_ai_chat_rate_limit.test.sql` | ver comando de verificação abaixo |

**Removidos nesta convergência** (substituídos pelo controle acima):
`src/lib/rate-limit.server.ts`, `src/lib/rate-limit.server.test.ts`.

Para reproduzir os hashes exatos do commit publicado, execute a partir da
raiz do repositório:

```powershell
git show --stat HEAD
foreach ($f in (git show --stat HEAD | Select-String '\|' | ForEach-Object { ($_ -split '\|')[0].Trim() })) {
  (Get-FileHash -Algorithm SHA256 -Path $f).Hash + "  " + $f
}
```

(Os hashes não são fixados como texto literal neste documento porque mudam a
cada commit à medida que o PR converge; o commit exato está registrado no
PR #33 e no histórico git da branch.)

## Evidência de verificação (local, esta sessão)

| Verificação | Resultado |
|---|---|
| `npm run typecheck` | ✅ pass |
| `npm run lint` (arquivos alterados) | ✅ 0 erros |
| `npx vitest run` (suíte completa) | ✅ 326/326 (313 herdados de `main` + 13 novos para o limitador distribuído, substituindo os 5 testes do limitador em memória removido) |
| `npm run build` | ✅ pass |
| pgTAP / smoke (CI remoto) | A ser confirmado pelo job `database` do CI nesta branch — esta onda inclui uma migration nova e um teste pgTAP novo (`31_ai_chat_rate_limit.test.sql`), então a suíte completa deve crescer de 769 para 790 asserções (769 + 21 novas) se tudo passar. |

## Comparação contra `main` @ `81bf9b4`

- **Uma migration nova**, aditiva: nova tabela `ai_chat_rate_limits` (RLS
  habilitada, sem policy — deny-by-default; sem GRANT a anon/authenticated) e
  uma nova função `check_and_increment_ai_rate_limit` (`SECURITY DEFINER`,
  `service_role`-only). Nenhuma tabela/função/policy/grant existente foi
  alterada.
- Nenhuma rota nova de escrita pública adicionada. O endpoint de chat
  continua exatamente no mesmo caminho (`/api/public/estrategia-chat`),
  apenas com uma verificação adicional antes da chamada ao gateway de IA.
- Navegação mobile e correções de idioma (commit `a13d27d`) permanecem
  inalteradas nesta convergência.

## Itens explicitamente fora desta onda

- Nenhum rationale metodológico, decisão de licença, ou aprovação científica
  foi registrado.
- Nenhuma promoção de instrumento, ativação de piloto real, ou
  `real_worker_use` foi executada ou habilitada.
- Nenhuma migration foi aplicada em banco público/staging/produção — a nova
  migration desta onda só foi exercitada no banco local/efêmero do CI.
- Nenhum deploy foi realizado; nenhum binding de Cloudflare foi provisionado
  ou configurado em qualquer conta real.
