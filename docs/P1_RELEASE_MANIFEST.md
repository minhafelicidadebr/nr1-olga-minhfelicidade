# Release manifest — P1 promotion readiness factory

## Identidade

- Branch: `feat/p1-promotion-readiness-factory`
- Base: `main` @ `81bf9b4` (PR #32 mergeado)
- Commit desta onda: `a13d27d147dd52b97b46d46c0efb1372b4d6c2b0`
- Estado: `PROMOTION=false`, `REAL_WORKER_USE=false`, `PILOT_ACTIVE=false`
- Nenhuma migration em `supabase/migrations/` foi criada ou modificada nesta
  onda — apenas código de aplicação (rotas/lib frontend).

## Arquivos modificados/criados (SHA-256, working tree no commit acima)

| Arquivo | SHA-256 |
|---|---|
| `PRODUCTION_READINESS.md` | `56758e80c9c3c8d9d32afaa78c37d5ec0f1f3e0268cfb8aa084a3e6934f714bc` |
| `docs/P1_MIGRATION_SAFETY_CONFIRMATION.md` | `a950afe9f685540e4e10597c8d6500671560d6b10ce69a94b383011fa6fee570` |
| `src/lib/rate-limit.server.ts` | `8ba3726e54c199083388cb8caf9b8c553561f12551a3eafbeb1bf048838ab629` |
| `src/lib/rate-limit.server.test.ts` | `ebf7586210d1314ede25d19da204f5b88bccfe3d22198f8d73f861aa212eb217` |
| `src/routes/__root.tsx` | `c069530622eea789ae3d5ac59a9c94c26b0319615c25e9e6e67f5d040b945219` |
| `src/routes/_authenticated.tsx` | `c9533739dbfcadee594bbfc5443d71ef08fae5455c23cfd030c6d2dd9a1c9433` |
| `src/routes/api/public/estrategia-chat.ts` | `75821374dd8b4e0f6147705e4fa85b95ebd1d8554446be9abc617fe94f48ede8` |

## Evidência de verificação (local, esta sessão)

| Verificação | Resultado |
|---|---|
| `npm run typecheck` | ✅ pass |
| `npm run lint` (arquivos alterados) | ✅ 0 erros |
| `npx vitest run` (suíte completa) | ✅ 318/318 (313 herdados de `main` + 5 novos para o rate limiter) |
| `npm run build` | ✅ pass |
| pgTAP / smoke (via CI remoto) | Não executado localmente nesta sessão (sem Docker); nenhum arquivo em `supabase/migrations/` foi tocado, então o comportamento esperado é idêntico ao último run confirmado em `main` (769/769 asserções, `RESULT=PASS`, ver commit `a9cb6b6` do PR #32). A confirmação real deve vir do job `database` do CI remoto nesta branch antes de qualquer decisão de merge. |

## Comparação contra `main` @ `81bf9b4`

- Nenhuma migration adicionada/alterada → nenhuma mudança de schema, RLS, RPC
  ou grant nesta onda.
- Nenhuma rota nova de escrita adicionada. As três mudanças de código são:
  (1) um limitador de taxa em memória de processo aplicado antes de uma
  chamada já existente ao gateway de IA; (2) uma refatoração de UI que
  extrai a lista/lógica de navegação já existente para um componente
  compartilhado e adiciona uma segunda superfície de renderização (gaveta
  mobile) sobre os mesmos dados; (3) duas strings de idioma/atributo HTML.
- `git diff --stat` desta onda: 7 arquivos, +454/-89 linhas (ver commit acima).

## Itens explicitamente fora desta onda

- Nenhum rationale metodológico, decisão de licença, ou aprovação científica
  foi registrado.
- Nenhuma promoção de instrumento, ativação de piloto real, ou
  `real_worker_use` foi executada ou habilitada.
- Nenhuma migration foi aplicada em banco público/staging/produção.
