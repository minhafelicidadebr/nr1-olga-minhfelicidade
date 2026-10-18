# Relatório — services-commercial-journey (passada final)

**Status: PR de revisão apenas. NÃO shippable / NÃO release-ready.** O release gate continua vermelho por motivos externos a esta mudança (seção 14). Não houve merge em `main`, push, PR, deploy, `supabase link`, operação em banco ou função remota, coleta real, cobrança, promoção científica ou ativação de piloto. `CURRENT_AUTHORIZATION` continua `null` e a disponibilidade pública continua `interest_only`.

Ambiente de execução: Windows, Node v24.14.0, npm 11.9.0, Docker 29.6.2, Supabase CLI 2.115.0 usada de forma efêmera via `npx` (apenas o stack local), Playwright 1.61.1 com Chromium. Todos os comandos rodaram no worktree da feature.

## 1. Estado Git (antes e depois)

| Item | Valor |
|---|---|
| Worktree | `C:\Users\FIB2030\Downloads\nr1-olga-minhfelicidade-main\nr1-olga-minhfelicidade-main\.worktrees\services-commercial-journey` |
| Branch | `feat/services-commercial-journey` (nunca `main`) |
| HEAD antes desta passada | `0baf6a2887e15100b20533091504b280b0a30690` (ahead 9 / behind 9 da `origin/main` local, que já estava em `9403e6e`) |
| Working tree antes | somente não rastreados: `artifacts/` e `.agents/tasks/services-commercial-journey/{design-review.*,design.md,plan.md,review.*}` (preservados, não commitados) |
| `main` observada pelo usuário | `ffc7121cd347d6052143201fba688cf44e2b06f9` — **não é mais a atual** |
| SHA citado no briefing da passada | `3d6c98d` — também superado |
| `origin/main` integrada | **`9403e6e5892c88bc74f6846f5c041494b3f385ea`** (9 commits do Lovable depois de `ffc7121`, todos de 2026-10-17). `git fetch origin` repetido imediatamente antes do fechamento: sem avanço (behind 0) |
| Merge | `7e915a0a74557f05f81b9d57a97ae58c06266229` (commit de merge; sem rebase, reset, `-X`, `-s ours`, stash ou force) |
| Ref local `main` | `ace2453fe9323606aae5b8c00df863c8a13fdc2a` (2026-10-05, merge da PR #36): **obsoleta e não alterada** |
| HEAD depois | informado na mensagem de retorno desta etapa (um commit não pode conter o próprio hash); branch ahead 17 / behind 0 de `origin/main` depois do commit deste relatório |
| Checkout principal (sujo, do usuário) | `feat/p2-3-public-ssr-fix` @ `6b53d3b05130ac23b2e9b3290fb84a8f52bcb2ad`, com `src/server.ts` e `src/server.test.ts` modificados e arquivos não rastreados: **intacto** — `git status --porcelain=v1 -b` idêntico ao capturado antes (verificado por hash no fim) |
| Worktrees | principal e feature. Um worktree temporário em `origin/main` foi criado só para medir o lint baseline e removido (`git worktree remove`) |

Commits desta passada, em ordem: `7e915a0` merge · `8ce1508` backend ordinário restaurado · `6bef2b8` CI restaurado · `e202d07` teste do tombstone no gate Vitest · `f23e8c1` banner · `970b998` chore (newline, release-check, countdown) · `1bad52a` scanner de claims · commit deste relatório.

## 2. Reconciliação com a main do Lovable

### 2.1 Commits integrados (`ffc7121..9403e6e`)

| Commit | Arquivos |
|---|---|
| `90d6cbe` Work in progress | `bun.lock` |
| `3d6c98d` Traduziu mensagens de erro | commit de merge (sem arquivos próprios) |
| `25a8f5e` Changes | `src/assets/lp/services-hero-team.jpg` (novo), `src/routes/services.tsx` |
| `e91c65e` Changes | `src/components/landing/ServicePlans.tsx`, `src/routes/services.tsx` |
| `58d9178` Renovou a página de Serviços | commit de merge (sem arquivos próprios) |
| `313d522` Changes | `src/components/dashboard/DashboardDataViz.tsx` (novo), `src/routes/_authenticated.dashboard.tsx` |
| `1a46f4e` Adicionou painel de maturidade | commit de merge (sem arquivos próprios) |
| `e06f7e0` Changes | `src/components/landing/HomeDecisionJourney.tsx` |
| `9403e6e` Ajustou cards do TodeMétodo | commit de merge (sem arquivos próprios) |

A premissa do briefing de que a única mudança upstream seria `bun.lock` **não se confirmou**: foram 7 arquivos. Nenhum é de banco (`supabase/`), então pgTAP e smokes não são afetados; os gates de aplicação foram refeitos.

### 2.2 Conflito e resolução

Um único conflito de conteúdo, em `src/routes/services.tsx` (dois hunks: hero e início do mapa `#jornada`), confirmado antes do merge com `git merge-tree --write-tree` (sem tocar worktree, índice ou refs). O Lovable editou o layout **antigo** de `/services` (hero "Serviços e planos para gestão NR-1", CTA "Comparar planos", seção `#planos` com `ServicePlans` e mensalidades, "Economia simulada", "Sob proposta", copy "decisões auditáveis", foto de hero nova). A branch substituiu esse layout de propósito pela jornada A1–A3 derivada do catálogo.

Decisão do orquestrador (opção 1, conservadora): arquivo **inteiro** do lado da branch (`git checkout --ours -- src/routes/services.tsx`), não hunk a hunk. Verificações executadas após o merge:

- `git diff 0baf6a2 -- src/routes/services.tsx` vazio; zero marcadores de conflito;
- nenhum import de `services-hero-team.jpg` nem de `ServicePlans`; nenhuma ocorrência de "mensal", "Economia simulada", "Sob proposta", "Comparar planos" ou `#planos` em `/services`;
- os 9 ids do contrato de primeira dobra (`services-hero-*`, `services-availability`, `services-gates-summary`) intactos;
- `src/assets/lp/services-hero-team.jpg` mantida no repositório, sem importação; o log do build de produção desta passada lista 4 JPGs emitidos (`sst`, `rh`, `hero-ceo`, `comite`) e **0** menções a `services-hero-team`: o bundle não a emite.

### 2.3 O que entrou sem conflito

- `HomeDecisionJourney.tsx`: restyle dos cards da home (só estilo; sem copy nova); passa no scanner de claims.
- `ServicePlans.tsx`: restyle; **órfão** na branch (nenhum importador, confirmado por busca), mantido para não divergir do arquivo que o Lovable ainda edita. Contém mensalidades, mas não é alcançado por nenhuma rota pública; o scanner continua verde sem removê-lo.
- `DashboardDataViz.tsx` + `_authenticated.dashboard.tsx` (leitura única): componente puramente de apresentação; recebe `axes` já calculados por `computeMaturity` a partir dos dados da própria organização; não importa Supabase, flags, permissões ou rede; não contorna RLS nem autorização; não exibe números inventados (o índice é a média ponderada dos eixos recebidos). O dashboard apenas passa a renderizar `<MaturityPulse axes={maturity.axes} />` e `<AnimatedBar>`. Dependência `motion` já existia. O dashboard renderizou corretamente nos três runs do E2E autenticado. Resultado do scanner de claims sobre os dois arquivos: sem violação em `DashboardDataViz.tsx` (o acerto inicial em "frágil" era falso positivo de `rag`, corrigido no scanner); em `_authenticated.dashboard.tsx` o único acerto é o identificador de código `actionDeadline`/`deadline` (o scanner é para texto público). Itens de governança de claims no produto autenticado, **não editados**: ver seção 15.
- `bun.lock`: idêntico ao da branch (`@lovable.dev/vite-tanstack-config` 2.26.5).

## 3. Paridade com o CI (cada job/step → rodou localmente?)

| Job / step | Local? | Resultado |
|---|---|---|
| `verify` · `npm ci` | sim (`npm.cmd ci --ignore-scripts --no-audit --no-fund`) | **PASS** (744 pacotes, 348 s). O CI roda `npm ci` com scripts |
| `verify` · Commercial safety checks (`check:commercial`) | sim | **PASS** (claims, source-of-truth, disponibilidade, chat 410, rede) |
| `verify` · Typecheck | sim | **PASS** |
| `verify` · Lint (FEAT-002 scope), 17 arquivos | sim | **PASS** — 0 erros, 5 avisos |
| `verify` · Lint (commercial and E2E guard scope), 43 arquivos | sim | **PASS** — 0 erros, 0 avisos |
| `verify` · Lint baseline (informativo, `continue-on-error`) | sim | **FAIL informativo**: 3.280 problemas (3.240 erros, 40 avisos); `origin/main`: 3.395 (3.353/42) |
| `verify` · Unit tests | sim | **PASS** — 37 arquivos, 412 testes |
| `verify` · Build de produção (`npm run build`, `NODE_OPTIONS` 6144 MB, sem `VITE_*`) | sim | **PASS** (241 s; backend resolvido como na main) |
| `verify` · Build E2E (`npm run build:e2e`) | sim | **PASS** (175 s; backend loopback sintético) |
| `commercial-e2e` · Install Chromium | já instalado (`chromium-1228`) | n/a |
| `commercial-e2e` · `npm run test:e2e:commercial` | sim | **PASS** — 45/45 em 33,2 s (15 por projeto: desktop 1280×900, tablet 768×900, mobile 390×844), retries 0 |
| `commercial-e2e` · Validate report | sim (`node scripts/check-commercial-e2e-report.mjs`) | **PASS** (`totalTests=45`, `failedTests=0`, `skippedTests=0`, backend `http://127.0.0.1:54321`, `networkGuard=loopback-only`) |
| `commercial-e2e` · Upload artifact | não (só no Actions) | n/a |
| `database` · Start/Reset do stack local | sim (`db reset --local`, 3 vezes, CLI 2.115.0) | **PASS** (migrations + `seed.sql` aplicados no container local) |
| `database` · pgTAP | **não repetido** | 849/849 medido em `0baf6a2` (35 arquivos, `plan=849`, `not_ok=0`) |
| `database` · smoke wave-a / rate-limit / jornada GRO | **não repetidos** | 28/28 · 7/7 · 53/53, medidos em `0baf6a2` |
| `database` · Types drift (`npm run types:check`, banco local) | sim | **FAIL, pré-existente** (seção 7.3) |
| `e2e` · Seed do viewer, chaves locais, install Chromium | sim | **PASS** |
| `e2e` · Playwright autenticado (`CI=true`) | sim | sem alteração: **FAIL no global-setup** (seletor obsoleto, pré-existente); com patch temporário revertido: **21 passed, 2 flaky, 1 failed** (seção 7.2) |
| `e2e` · Upload on failure | não | n/a |
| Release (`npm run release:check`, 18 checks) | sim (641 s) | **FAIL esperado: 16/18.** Vermelho só em `lint` (`Command failed: npm run lint`, agora com a causa real em vez de `ENOBUFS`) e `npm audit` (9 vulnerabilidades: 8 low + 1 high `source-map-js`, mesmo conjunto de pacotes e severidades da `origin/main`, conferido com `npm audit --omit=dev --package-lock-only --json` nos dois locks). Verdes: commercial checks, typecheck, unit tests, E2E comercial, relatório fresco, build de produção, build E2E e os 8 checks de invariantes |

**Por que pgTAP e smokes não foram repetidos:** desde `0baf6a2` o único arquivo sob `supabase/` alterado é `supabase/functions/estrategia-chat/*` (código de Edge Function, não migrations, seed, testes ou schema), e o merge do upstream trouxe 0 arquivos de `supabase/`. Os números acima ficam rotulados como **medidos em `0baf6a2`**. Os `db reset --local` desta passada confirmam que migrations e seed continuam aplicando.

`scripts/smoke-copsoq-track-s.mjs` **não foi executado**: exige referência remota (`EXPECTED_REF`), vetada.

## 4. Removido ou alterado vs `origin/main` em CI/build/config

| Arquivo | Mudança vs `origin/main` | Justificativa |
|---|---|---|
| `.github/workflows/ci.yml` | **+104 linhas, 0 removidas.** Preservados todos os comentários, o `Build` de produção com `NODE_OPTIONS` e comentário original, o lint baseline informativo (`continue-on-error`) e os jobs `database` e `e2e` byte a byte. Adicionados: step `check:commercial`; segundo step de lint bloqueante (escopo comercial/guardas, 43 arquivos; a união com o step FEAT-002 inalterado é o gate de lint); step extra `build:e2e`; job `commercial-e2e` com validação do relatório antes do upload | Pedido da passada (F2/F3). Nada pré-existente foi removido |
| `package.json` | +8 scripts (`check:commercial*`, `build:e2e`, `test:e2e:commercial`); nenhuma dependência alterada; newline final preservada | Gates comerciais e E2E local |
| `package-lock.json` | `@lovable.dev/vite-tanstack-config` 2.23.1 → **2.26.5** e 6 transitivos (`zod` ×3 4.6.5→4.6.7, `ansis` 4.3.1→4.4.0, `seroval` e `seroval-plugins` 1.6.8→1.6.9), gerados pelo npm | `npm ci` falhava: manifesto 2.26.5 × lock 2.23.1. Plugin TanStack Router segue fixado em 1.168.42 (compatível com React Start 1.168.60) |
| `bun.lock` | idêntico ao de `origin/main` | O upstream (`90d6cbe`) já corrigiu para 2.26.5 |
| `vite.config.ts` | Ordinário e Track S **iguais à main** (precedência, fallback público e comentários). Adicionados: guarda `COMMERCIAL_E2E`; define `VITE_BUILD_COMMIT`. **Removido:** o default técnico `VITE_PRODUCT_STAGE \|\| "piloto"` | Pedido do usuário (item 3): o estágio deve continuar fail-closed e um default técnico não pode virar "piloto". Ausente/inválido resolve para `demo_sintetica` |
| `playwright.config.ts` | Modo autenticado **idêntico à main** (workers 1, timeouts 60 s/10 s, retries do CI, trace/screenshot/vídeo, `STORAGE` importado do `global-setup`); acrescentados o guard de `BASE_URL` loopback e uma config comercial separada, escolhida só por `COMMERCIAL_E2E=1` | O E2E deve abortar antes de qualquer request se o endpoint não for local/CI autorizado |
| `vitest.config.ts` | `include` ganha `supabase/functions/**/*.test.ts` | O teste do tombstone passa a rodar no `npm test` |
| `scripts/release-check.mjs` | Reescrito pela branch; nesta passada: `maxBuffer` 256 MiB (fim do `ENOBUFS`) e **restaurado** o check `build (production)` da main ao lado do `build:e2e`. Checks próprios da branch: commercial checks, E2E comercial, relatório fresco, `build:e2e`. Lint passa de `npx eslint . --max-warnings 9999` para `npm run lint` (mesma semântica: erro falha, aviso não) e timeout de 2 min → 30 min | Total de 18 checks. Pass/fail continua vindo do status de saída; lint e audit continuam bloqueantes |
| `e2e/smoke.spec.ts` | Usa o `networkGuard` de `e2e/fixtures.ts`; expectativas atualizadas para a home da jornada e para `/pricing` como redirect | Reflete a consolidação comercial |
| `public/sitemap.xml` | Novo: `/`, `/services`, `/como-funciona`, `/privacy`, `/terms` | Sem `/pricing`, query ou hash |
| `src/routes/_authenticated.documents.tsx` e 4 rotas | Reformatação Prettier **sem mudança de código** (JS transpilado idêntico, salvo parênteses redundantes em ternários JSX) | `documents.tsx` tinha 21 erros Prettier em `origin/main` que deixavam o step FEAT-002 vermelho; as outras 3 rotas eram erros introduzidos por commits anteriores desta branch |
| `src/components/landing/useCountdown.tsx` | Deletado (estava vazio, 0 bytes, sem importadores) | A contagem regressiva saiu da jornada comercial |

## 5. Resolução do backend e guardas de E2E

Comportamento restaurado (F4):

- **Modos ordinários** (inclui `npm run build` de publicação e o job `e2e` autenticado com `VITE_*` do `supabase status`): precedência e fallback público (`FALLBACK_BACKEND_URL`/`FALLBACK_BACKEND_KEY`) **exatamente como na main**. O fallback é público por design e existe para que um build de publicação sem `VITE_*` não lance erro e derrube o deploy.
- **Track S:** inalterado e estrito (origem única `.env.track-s.local`, sem fallback, sem herança de `.env`, projeto histórico proibido).
- **`COMMERCIAL_E2E` / `build:e2e` / wrapper:** fail-closed — só loopback `http://127.0.0.1:54321` com chave sintética `e2e-local-publishable-key`; credencial privilegiada ou de gateway aborta. Aborta **antes** de gerar bundle ou fazer request, inclusive quando faltam os `VITE_*` (caso em que a resolução ordinária cairia no fallback).

`check:commercial:network` passou a afirmar essas garantias (em vez de "sem fallback em lugar nenhum"): checagens estáticas em `vite.config.ts`, wrapper, config do Playwright, scripts do `package.json` e CI, mais casos negativos executados em processos filhos, sem rede. Casos negativos executados manualmente nesta passada (todos `exit 1`, nenhum bundle criado, comando protegido nunca executado):

| Alvo | Caso | Mensagem de abort |
|---|---|---|
| Wrapper | URL remota | `E2E abortado antes de requisições: VITE_SUPABASE_URL precisa ser loopback.` |
| Wrapper | chave não sintética | `E2E comercial abortado: VITE_SUPABASE_PUBLISHABLE_KEY não é uma chave sintética.` |
| Wrapper | service-role | `E2E comercial abortado: credencial SUPABASE_SERVICE_ROLE_KEY não é permitida.` |
| Wrapper | token de gateway | `E2E comercial abortado: credencial LOVABLE_API_KEY não é permitida.` |
| Playwright comercial | URL remota / chave / service-role / gateway (`AI_GATEWAY_API_KEY`) | as mesmas quatro mensagens, no carregamento da config (antes do `webServer`) |
| Playwright autenticado | `E2E_BASE_URL` externo | `E2E abortado: BASE_URL precisa ser loopback ou CI explicitamente autorizado.` |
| Vite `COMMERCIAL_E2E=1` | URL remota; `VITE_*` ausentes | `[commercial-e2e] build abortado: o E2E comercial exige o backend loopback http://127.0.0.1:54321 e a chave sintetica; nenhum fallback e permitido neste modo.` |
| Vite `COMMERCIAL_E2E=1` | loopback correto + service-role | `[commercial-e2e] build abortado: credencial SUPABASE_SERVICE_ROLE_KEY nao e permitida.` |
| Vite `--mode track-s` | sem `.env.track-s.local` | `[track-s] .env.track-s.local nao define: VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY. O mode track-s NAO tem fallback ...` |

Controles positivos: `npm run build` **sem nenhuma `VITE_*`** passou (como na main) e o E2E autenticado, com `VITE_*` explícitos do stack local, foi aceito (chave local legítima não foi rejeitada). Nada disso fala do estado remoto.

## 6. Lint: escopo bloqueante e caracterização do baseline

**Gate bloqueante (união, lida do `ci.yml`):** 60 arquivos distintos — os 17 do step FEAT-002 original (os 14 pedidos mais `e2e/global-setup.ts`, `e2e/smoke.spec.ts`, `playwright.config.ts`) e 43 do escopo comercial/guardas — **0 erros** (5 avisos pré-existentes em `NotificationBell.tsx` e `_authenticated.documents.tsx`). Arquivos alterados vs `origin/main` (62 JS/TS): **0** com mais erros que na main; 8 com menos; 2 iguais e não nulos (`HomeDecisionJourney.tsx` 26 e `login.tsx` 1, ambos já assim na main).

**Baseline `eslint .` (informativo):**

| Medição | Problemas | Erros | Avisos |
|---|---|---|---|
| `origin/main` limpo (worktree temporário) | 3.395 | 3.353 | 42 |
| Branch antes dos ajustes de formatação | 3.348 | 3.307 | 41 |
| Branch no HEAD final | **3.280** | **3.240** | **40** |

Por diretório (erros/avisos): `src` 3.306/41 (branch, antes) e 3.352/42 (main); `scripts` 1/0 (branch, antes; corrigido); raiz 0/0 (branch) e 1/0 (main); `e2e` e `supabase` 0. Por regra (branch, antes): `prettier/prettier` 3.302 erros (**99,85%**), `no-restricted-syntax` 4, `prefer-const` 1; avisos: `no-explicit-any` 26, `react-refresh/only-export-components` 14, `react-hooks/exhaustive-deps` 1. Na main: `prettier/prettier` 3.348.

**Diretórios gerados/ignorados inflam?** Não nas medições de referência: 0 arquivos de `.output`, `.wrangler`, `artifacts`, `test-results`, `playwright-report` ou `node_modules` apareceram nos resultados (o ESLint já ignora `dist`, `.output`, `.vinxi`). O que concentra o baseline é um **arquivo gerado e não ignorado**: `src/integrations/supabase/types.ts` tem 2.976 erros (todos Prettier, por falta de ponto e vírgula), ≈90% dos erros da branch e ≈89% dos da main. Observação operacional: `playwright-report/` (saída do E2E autenticado, ignorada pelo git mas **não** pelo ESLint) fez `eslint .` passar de 33 s para mais de 40 min (interrompido) nesta máquina; não afeta o CI (o job `verify` não gera esse diretório). Era saída própria e foi removido; a recomendação de ignorá-lo no `eslint.config.js` fica para a PR de manutenção (seção 15).

## 7. E2E autenticado local, types:check e banco

### 7.1 Stack local

O stack `taoxjkinvloceuoqewci` (project_id do `supabase/config.toml`) **já estava rodando** antes desta passada (11 containers, DB com ~18 h de uptime). `supabase status` informou `Not linked`. Foi resetado (`db reset --local`, 3 vezes) e, ao fim, parado com `supabase stop` (só este projeto; os 14 containers de outros projetos não foram tocados e o volume de dados foi mantido). Reinício: `npx supabase@2.115.0 start`.

### 7.2 Playwright autenticado (24 testes, `CI=true`, URL/anon key de `supabase status --output env`)

1. **Sem nenhuma alteração: FAIL no `global-setup`.** O login funciona e o dashboard renderiza, mas o setup espera o heading `/status nr-1 hoje/i`, que **não existe mais em `origin/main`**: foi removido pelo commit do Lovable `ceae1bb` (2026-10-08), fora do intervalo `2fac709..ffc7121` e já presente na main. Falha idêntica para qualquer branch baseada em `origin/main`. Nenhum seletor foi alterado nem commitado (a branch `feat/p2-3-public-ssr-fix` do usuário restaura esse heading no dashboard: decisão de dono, seção 15).
2. **Com patch temporário** dos 3 arquivos de teste (seletor → `/cuidar\. decidir\. acompanhar\./i`; backup, patch, execução e restauração; hash dos arquivos igual ao do HEAD depois): **21 passed, 2 flaky (passaram no retry), 1 failed** em 9,4 min.

| Projeto | Resultado |
|---|---|
| public-desktop | 6/6 passed |
| owner-desktop | 5 passed · 2 flaky (`actions-lifecycle` timedOut→passed; PDF de `documents-and-propagation` failed→passed) · 1 failed (`capability-states.owner.spec.ts:116`, métrica do cockpit em erro) |
| manager-desktop | 1/1 passed |
| viewer-desktop | 3/3 passed |
| owner-mobile | 3/3 passed |
| viewer-mobile | 3/3 passed |

3. **Reexecução do spec que falhou** (`--project=owner-desktop`, `--retries=0`, `--repeat-each=2`): 7 passed, 1 failed; o teste do cockpit passou nas duas repetições e a única falha foi o **primeiro** teste do run (`capability-states:47`), que passou na repetição. Conclusão: flake de compilação a frio do `vite dev` (expectativas de 10 s), não regressão determinística. O estágio e as flags só são consumidos em runtime pelo banner e pelos guards de efeitos externos/billing, que bloqueiam tanto em `demo_sintetica` quanto em `piloto`; remover o default `piloto` do build não influencia esses fluxos.

Projetos comerciais (backend em memória, sem Supabase): desktop 15/15 · tablet 15/15 · mobile 15/15 (45/45, retries 0, guarda `loopback-only`), na passada de verificação final.

### 7.3 `npm run types:check` contra o banco local

**FAIL (exit 1), pré-existente.** O `types.ts` commitado não tem ponto e vírgula (a config do Prettier do repositório exige), e a comparação estrutural por AST mostra drift real de schema: só no commitado, a tabela `instrument_version_items`; só no gerado, a tabela `ai_chat_rate_limits`, a view `gro_action_overview` e 7 funções (`bootstrap_synthetic_environment`, `can_write_gro_actions`, `check_and_increment_ai_rate_limit`, `get_methodological_rationale_state`, `list_license_decisions`, `register_methodological_rationale`, `seed_synthetic_rc1`). A branch não altera migration, seed, `config.toml` nem `types.ts` (confirmado por `git diff`), então o resultado é idêntico na `origin/main`. Não regenerei o arquivo: é contrato gerado pelo Lovable e pertence ao dono das migrations. Como o CLI global não existe, usei um shim temporário (fora do repositório) para o `supabase@2.115.0` fixado.

## 8. Catálogo, elegibilidade e tratamento comercial

`/services` é a única proposta premium B2B: **Jornada de Prontidão e Governança NR-1**. A1 — **Compreender** é a entrada recomendada; A2 — **Preparar** só avança após A1 ou evidência equivalente validada em qualificação assistida; A3 — **Comprovar** é complemento opcional para procurement, jurídico e compliance.

- Valores vêm somente de `src/lib/services-catalog.ts`: A1 `R$ 9.900`, A2 `R$ 19.900`, A3 `R$ 7.900`, sempre como "a partir de" e sujeitos à confirmação de escopo. **São valores de referência de catálogo.** O repositório não tem fonte de custo, margem ou capacidade e nada foi inventado.
- As somas indicativas `R$ 29.800` e `R$ 37.700` saem dos cents do catálogo; não são preço fechado, desconto, promoção, economia nem média de mercado.
- A1/A2 mantêm limite de referência de 200 colaboradores; acima disso o formulário registra interesse sem presumir aplicação do valor ou do limite.
- B1–B4 permanecem `gated_no_public_offer`: sem moeda, duração comercial, "sob proposta", prazo, link de proposta ou CTA de contratação. Cada view exibe gates, pré-requisitos, limitações e `Demonstração somente com dados sintéticos; não inserir dados reais de trabalhadores.`
- Não há checkout, billing, agenda, proposta automática, SLA, certificação, depoimento, cliente ou resultado garantido.
- Faltam `GO_FOR_COLLECTION` atual, licença/revisão com escopo e hash verificáveis, snapshot de capacidade e gates de campanha/risco/documentos: B1–B4 e a disponibilidade pública seguem bloqueados.

### `/pricing`, canonical e links

`/pricing` é redirect SSR HTTP 308 para `/services#investimento`, preservando só `utm_source`, `utm_medium` e `utm_campaign` válidos (filtra `plan`, token, e-mail). Evidência: E2E `redirects pricing with only valid campaign parameters` (308 e `Location`), `pricing never exposes the legacy SaaS proposal`, `publishes canonical metadata and sitemap without pricing`, `src/lib/saas/services-pricing.test.ts` e o aviso de `src/lib/saas/plans.ts` (preços ilustrativos, billing inativo). Canonical e `og:url` de `/services`: `https://nr1-ia.lovable.app/services`. O CTA aponta ao `#contato` funcional.

## 9. Avaliação de alternativas (`/services` × `/pricing`)

Critérios iguais para todas: clareza comercial/conversão; segurança de claims e gates; fonte única; risco de SEO/rota; acessibilidade/manutenção; risco de implementação.

| Opção | Conversão | Claims e gates | Fonte única | SEO/rota | Acessib./manutenção | Implementação |
|---|---|---|---|---|---|---|
| **A. `/services` canônica + `/pricing` redirect SSR 308 (escolhida)** | Alta: uma jornada e um CTA | Alta: nenhum plano ou mensalidade chega ao DOM | Alta: catálogo único | Baixo risco: canonical em `/services`, sitemap sem `/pricing`, links antigos seguem funcionando | Alta: uma superfície | Médio: `beforeLoad` + testes de status/`Location` |
| B. Manter as duas páginas, diferenciadas | Média: duas propostas | Baixa/média: grade SaaS inativa continua exposta | Baixa | Média: duas intenções comerciais | Baixa: copy e formulário paralelos | Baixo |
| C. Consolidar em `/pricing` | Baixa: é a página dos planos SaaS ilustrativos | Baixa: tornaria mensalidade não contratável a oferta canônica | Baixa: A1–A3 vivem no catálogo de serviços | Alta: mover canonical e links da página que o briefing chama de canônica | Média | Alto: reescrita de rota e testes |
| D. Redirect/canonical só no cliente | Média: crawler/SSR vê o HTML antigo | Baixa: conteúdo SaaS acessível sem JS | Média | Média: duas URLs indexáveis até o JS | Média | Baixo |

**Decisão: A.** Evidências: `src/routes/pricing.tsx` só tem configuração de rota e não importa `PLANS`/`WaitlistForm`; os testes acima; `plans.ts` declara billing inativo. A opção C não constava da tabela original do design e foi avaliada aqui com as mesmas evidências. O raciocínio interno não é reproduzido.

## 10. Claims, privacidade, fonte oficial e benchmarks

`docs/governance/COMMERCIAL_CLAIMS_MATRIX.md` é a matriz durável. A copy pública não promete conformidade, auditoria, anonimato absoluto, ROI, ausência de compartilhamento, multa/deadline, ISO 45003, Guia MTE 2026, licença/aprovação científica, credencial profissional, RAG ou resultado garantido. Privacy/Terms seguem preliminares e sujeitos a revisão jurídica/DPO. O scanner agora limita `rag`, `deadline` e `multa(s)` por fronteira de palavra (com fixtures) e varre também `src/lib/stage-banner.ts`.

- Fonte oficial usada para limitar a redação regulatória: [NR-1 vigente no Ministério do Trabalho e Emprego](https://www.gov.br/trabalho-e-emprego/pt-br/acesso-a-informacao/participacao-social/conselhos-e-orgaos-colegiados/comissao-tripartite-paritaria-permanente/normas-regulamentadoras/normas-regulamentadoras-vigentes/nr-1). Não há snapshot versionado dessa página no repositório; nenhuma orientação foi convertida em promessa normativa.
- Benchmarks de posicionamento, **não** uma média de mercado auditada e **não diretamente comparáveis** a A1–A3: [NEXA NR-1](https://nexanr1.com.br/precos/) e [DNF Ocupacional](https://e.dnfocupacional.com.br/diagnostico-nr1/). Nenhum texto deles foi copiado e nenhum é origem de preço da página.

## 11. Instrumentos

`src/lib/instruments/display.ts` separa no view-model e no DOM: (1) especificação nominal do manifesto versionado; (2) formulário que o ciclo realmente renderiza; (3) amostra sintética de 16 itens (`src/lib/instruments/demo-instrument.ts`). A versão brasileira canônica deriva de `src/lib/instruments/copsoq2-br-short.ts`: 40 itens, 23 dimensões, versão `1.0.0`, status `in_review`, `licenseStatus=GOVERNANCE_PENDING`, uso `synthetic_only` e source-lock SHA `6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97` (valores lidos do manifesto, não criados). Instrumento, scoring, versão, hash, licença e status científico **não foram alterados**. Não há fonte metodológica versionada para duração de preenchimento; durações heurísticas foram removidas. Versões sem manifesto governado mostram a limitação e não são apresentadas como instrumento operacional disponível.

## 12. Chat público e banner de estágio

- **Tombstone do chat:** a lógica de resposta saiu para `supabase/functions/estrategia-chat/retired.ts` (TypeScript puro), importado por `index.ts` (`Deno.serve`) e por `handler.test.ts`, agora um teste **Vitest** executado no `npm test` e no step "Unit tests" do CI (4 testes: 410 para qualquer método, corpo da requisição nunca lido, nenhuma chamada de rede, ausência de gateway/persistência/segredos/env). Sem dependência nova e sem GitHub Action nova. A rota local `src/routes/api/public/estrategia-chat.ts` também responde 410 (2 testes). **Isto descreve só o código desta árvore**; a função publicada antes continua não verificada.
- **Banner:** rótulo e mensagem derivam só de `productStage`; o estado das flags de operação real é uma nota separada e neutra (`src/lib/stage-banner.ts`, `StageBannerView`). Default → "DEMO SINTÉTICA"; `piloto` sem flags → "PILOTO CONTROLADO" (nunca "PILOTO OFICIAL"); valores inválidos → demo; flag + estágio default continua "DEMO SINTÉTICA" com a flag listada à parte. Nenhuma flag, permissão ou gate foi acoplado (`flags.ts` só ganhou um helper de leitura). Regressões: default, piloto sem flags, estágios inválidos, produção, duas configurações mistas, "flag nunca altera o rótulo", flags que não são de operação real e renderização DOM (10 testes).

## 13. Comandos e resultados desta passada

- `git fetch origin` · `git merge --no-edit origin/main` (conflito só em `services.tsx`, resolvido como na seção 2.2) · `git checkout --ours -- src/routes/services.tsx`: **OK**.
- `npm ci --ignore-scripts --no-audit --no-fund`: **PASS**. `bun install --frozen-lockfile --lockfile-only` em cópia temporária: **PASS** (exit 0, `bun.lock` byte-idêntico; aviso não bloqueante sobre `overrides` aninhado).
- `npm run check:commercial`: **PASS** · `npm run typecheck`: **PASS** · lint bloqueante (união, 60 arquivos): **PASS (0 erros)** · lint dos 62 arquivos alterados: **PASS (0 piores que a main)** · `npm run lint` (baseline): **FAIL informativo** · `npm test`: **PASS (412/412)** · `npm run build` sem `VITE_*`: **PASS** · `npm run build:e2e`: **PASS** · `npm run test:e2e:commercial` + `check-commercial-e2e-report.mjs`: **PASS (45/45)** e relatório **PASS** · E2E autenticado e `types:check`: seção 7 · `npm run release:check`: **FAIL esperado, 16/18** (lint baseline e `npm audit`, ambos externos).
- Casos negativos de guarda: seção 5.
- Não executados: `supabase link`, `functions list`, deploy, rollback, apply remoto, pgTAP/smokes (rótulo `0baf6a2`), `smoke-copsoq-track-s`.

## 14. Bloqueios externos (sem evidência humana ou fora do código)

1. **Release gate vermelho — manutenção/release.** `npm run lint` (baseline do repositório, ≈90% num arquivo gerado) e `npm audit --omit=dev` (9 vulnerabilidades, 1 high `source-map-js`, advisories iguais aos da `origin/main`). Nada foi mascarado nem tratado com `npm audit fix` ou exceção inventada.
2. **Recibo de CI pendente — CI/release.** Não existe run externo para este SHA; o run `38838082159` anterior falhou na instalação. As evidências são locais.
3. **Edge Function `estrategia-chat` publicada — infraestrutura autorizada.** Estado remoto não consultado; o tombstone local não é prova de aposentadoria publicada.
4. **B1–B4 e governança — governança científica/operacional.** Faltam `GO_FOR_COLLECTION` atual, manifesto autorizado com hash verificável, licença com escopo, revisão científica com responsáveis, snapshot de capacidade e autorização de campanha. Nada disso foi criado ou presumido.
5. **Revisão jurídica/DPO/metodológica.** Copy, Privacy/Terms, licença COPSOQ (`GOVERNANCE_PENDING`) e snapshot regulatório oficial versionado continuam pendentes.
6. **Validação de preço, custo e capacidade.** A1–A3 são valores de referência de catálogo; não há fonte de custo, margem ou capacidade no repositório.
7. **Gates vermelhos herdados da `origin/main`:** E2E autenticado (seletor obsoleto desde `ceae1bb`), `types:check` (drift de schema/formatação). Não causados por esta PR. Também já vermelho na main: o step FEAT-002 (21 erros em `_authenticated.documents.tsx`), que esta passada corrigiu só por formatação.
8. **Texto histórico divergente na main.** `docs/execution/EVIDENCE_LEDGER.md` (E-009) afirma "`vite.config.ts` sem fallback remoto", o que contradiz o próprio `vite.config.ts` da main (que tem o fallback público). É pré-existente e idêntico nesta branch; não foi reescrito por ser registro histórico.

## 15. Decisões em aberto

1. **Fallback público persistente (`vite.config.ts`).** Restaurado como na main. Removê-lo é decisão de PR separada, com verificação do pipeline de publicação: o build de publicação pode não receber `VITE_*` e um `throw` derruba o deploy.
2. **Baseline de release (lint/audit).** PR de manutenção separada; incluir `playwright-report`, `test-results` e `blob-report` no `ignores` do ESLint e formatar/ignorar `types.ts` gerado.
3. **Layout antigo de `/services` alterado pelo upstream — não portado.** Foto de hero, hero mais alto, estilo de cards, copy "decisões auditáveis", CTA "Comparar planos" e seção `#planos` com mensalidades foram substituídos de propósito pela jornada A1–A3 do catálogo. Portar foto e estilo para a marcação consolidada é follow-up de design e exige revalidar o contrato de primeira dobra 390×844, o peso de carregamento e a acessibilidade. **Risco de conflito recorrente** enquanto o Lovable editar `/services` na main: o dono do projeto Lovable precisa sincronizar depois do merge desta PR.
4. **Órfãos do upstream.** `ServicePlans.tsx` (com mensalidades) não é alcançado por rota pública, mas foi mantido: remover em PR de limpeza. `services-hero-team.jpg` fica no repositório sem uso.
5. **Dashboard autenticado (upstream), não editado.** O `MaturityPulse` novo acrescenta "Pesos conforme o roteiro NR-1 do painel", e o dashboard já exibia "Referência: Guia Oficial MTE 2026" e "Fonte: ISO 45003 + Guia MTE 2026" (claims marcadas como a validar na matriz, fora da superfície pública). Exige governança de claims do produto autenticado.
6. **Heading do dashboard × seletores do E2E.** Decidir se "Status NR-1 hoje" volta (como em `feat/p2-3-public-ssr-fix`) ou se os 4 seletores (`global-setup.ts`, `documents-and-propagation.owner.spec.ts` ×2, `mobile-nav.mobile.spec.ts`) são atualizados.
7. **Drift de `types.ts`.** Regenerar na PR do dono das migrations (o Lovable regenera o arquivo).
8. **Formatação de `_authenticated.documents.tsx`.** Necessária para o step FEAT-002 ficar verde; pode gerar conflito se o Lovable editar o arquivo. Alternativa: tirá-lo do escopo bloqueante.
9. **Flake de compilação a frio** no E2E autenticado (timeouts de 10 s no `vite dev`): aquecer o servidor ou ampliar o timeout.
10. **Estágio sem default técnico.** Ambientes que dependiam do `"piloto"` embutido no build precisam declarar `VITE_PRODUCT_STAGE` explicitamente; mesmo declarado, o estágio não abre nenhum gate.
11. **Stack local pré-existente.** Foi resetado e parado (seção 7.1); quem dependia dele precisa subir de novo.
