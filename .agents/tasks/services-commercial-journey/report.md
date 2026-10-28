# Relatório — services-commercial-journey (passada de correção do review final)

**Status: PR de revisão apenas. NÃO shippable / NÃO release-ready.** O release gate continua vermelho por motivos externos a esta mudança (seção 17). Não houve merge em `main`, push, PR, deploy, `supabase link`, comando contra projeto ou função remota, coleta real, cobrança, promoção científica nem ativação de piloto. `CURRENT_AUTHORIZATION` continua `null` e a disponibilidade pública continua `interest_only`.

Ambiente: Windows, Node v24.14.0, npm 11.9.0, Bun 1.3.14, Docker 29.6.2, Supabase CLI 2.115.0 usada de forma efêmera via `npx` (só o stack local), Playwright 1.61.1 com Chromium. Todos os comandos rodaram no worktree da feature. A máquina foi suspensa entre comandos (o relógio saltou de 2026-10-19 para 2026-10-27 e o Docker Desktop caiu duas vezes). As tentativas interrompidas por isso estão listadas na seção 10; só valem as execuções completas.

## 1. Estado Git (antes e depois)

| Item | Valor |
|---|---|
| Worktree | `C:\Users\FIB2030\Downloads\nr1-olga-minhfelicidade-main\nr1-olga-minhfelicidade-main\.worktrees\services-commercial-journey` |
| Branch | `feat/services-commercial-journey` (nunca `main`) |
| HEAD no início desta passada | `4759329d1490883f496181d6b76d32c204da44a0` (ahead 17 da `origin/main` local `9403e6e`) |
| `main` observada pelo usuário | `ffc7121cd347d6052143201fba688cf44e2b06f9` — superada |
| `origin/main` integrada | **`381d4676b4393f5a5ed7764b74ef8255f31d044c`**. O `git fetch origin` do início mostrou avanço de `9403e6e` para ela (2 commits do Lovable de 2026-10-19: `b66c611` Changes e `381d467` "Ajustou cards ToT com fluxo seq.", só `src/routes/index.tsx`). Fetch repetido no fim: sem avanço (behind 0) |
| Merge | `1af1a7cf3aaa632096512469b1c7380d69d723de` (commit de merge; sem rebase, reset, stash nem force). Conflito de conteúdo em `src/routes/index.tsx`, previsto com `git merge-tree`; resolução na seção 3.1. A árvore do merge é idêntica à de `4759329` |
| Ref local `main` | `ace2453fe9323606aae5b8c00df863c8a13fdc2a` (2026-10-05): **obsoleta e não alterada**; nada nesta entrega usa a ref local |
| Working tree antes | somente não rastreados: `artifacts/` e `.agents/tasks/services-commercial-journey/{design-review.*, design.md, plan.md, review.*, review-final.*}` (preservados, não commitados). `artifacts/` agora está no `.gitignore` |
| HEAD de código verificado | `78d6c4c17c1515ea0f85dfb44dc873031af255fe`: todos os resultados das seções 5 a 10 foram medidos nele |
| HEAD depois | informado na mensagem de retorno da etapa (um commit não contém o próprio hash). Branch ahead 24 mais o commit deste relatório, behind 0 |
| Commits desta passada | `1af1a7c` merge · `5877454` fontes · `5b652e9` gate de claims · `7a4e49e` carimbo de versão · `85370ea` órfãos e URL da NR-1 · `b4fc216` release-check, smoke e `.gitignore` · `78d6c4c` captions do cadastro · commit deste relatório |
| Checkout principal (sujo, do usuário) | `feat/p2-3-public-ssr-fix` @ `6b53d3b05130ac23b2e9b3290fb84a8f52bcb2ad`, com `src/server.ts` e `src/server.test.ts` modificados e arquivos não rastreados: **intacto**. `git status --porcelain=v1 -b` com as mesmas 23 linhas do início (0 faltando, 0 a mais) e o mesmo HEAD |
| Worktrees | principal e feature. Nenhum worktree temporário nesta passada: o baseline de lint de `origin/main` usou a API do ESLint sobre os blobs de `git show`, com a mesma configuração (idêntica à da main) |

## 2. Review final: achados e o que foi feito

Os 8 achados `code_fixable` foram tratados. Os 7 `external_blocker` ficam documentados nas seções 17 e 18, sem substituto fabricado.

| # | Achado | O que mudou | Evidência |
|---|---|---|---|
| 1 | MEDIUM — fontes removidas sem aviso | `src/routes/__root.tsx` voltou a ser **byte-idêntico** ao de `origin/main` (`git diff origin/main` vazio): `preconnect` ×2 e a folha Fraunces/Inter restaurados. Escolha: restaurar, não auto-hospedar, porque auto-hospedar exige dependências novas, altera locks e bundle e muda a postura de privacidade, o que é decisão de produto. O guard `e2e/fixtures.ts` atende `fonts.googleapis.com` (CSS) e `fonts.gstatic.com` (woff2) com corpo vazio via `route.fulfill` (só https e host exato; qualquer outro host externo continua abortado e reprova o teste). `preconnect` não é requisição roteável, então a config Playwright **comercial** lança o Chromium com `--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost` | Sonda fora do repositório: loopback carrega; `example.com`, os dois hosts de fonte e `203.0.113.9` falham com `ERR_NAME_NOT_RESOLVED`. `check:commercial:network` fixa o stub e a regra. E2E comercial 54/54 com os links restaurados |
| 2 | MEDIUM — gate de claims fraco | Regras puras em `scripts/commercial-claims-rules.mjs` (seção 8): todas as ocorrências (`matchAll`); só um negador que governa a claim na própria oração isenta; qualificadores como "depende de gate" não isentam nada; promessa de "não compartilhamos dados com terceiros" é claim positiva; 18 famílias, incluindo SLA, checkout, depoimentos e clientes, certificações (ISO 27001), credenciais (CRP), preços SaaS e "40 países". Varredura do DOM e dos metadados renderizados em 11 rotas e teste de isolamento anônimo em `e2e/services-commercial.spec.ts` | Os 13 exemplos do review: o scanner antigo liberou 13 de 13, o novo bloqueia 13 de 13 e mantém publicáveis as frases-limite reais. A varredura achou uma claim real que o gate antigo nunca leu (item "Além do review" abaixo) |
| 3 | MEDIUM — relatório sem inventário | Seção 4, gerada de `git diff --name-status origin/main...HEAD`: 86 arquivos, agrupados, com remoções e páginas jurídicas reescritas destacadas | Contagem: 41 A, 43 M, 2 D |
| 4 | LOW — carimbo de consentimento ambíguo | `src/lib/legal-documents.ts` (v0.3, data 16/10/2026 = último commit que alterou o texto, `ff5fb1d`) é lido por `privacy.tsx`, `terms.tsx` e `WaitlistForm.tsx`; a regex do fixture `e2e-local-backend.mjs` acompanha. Continua **rascunho**: o número de versão não é aprovação | `src/lib/legal-documents.test.ts` (4 testes) falha se páginas, nota do lead e fixture divergirem ou se voltarem a `v0.2`/`21/07/2026` |
| 5 | LOW — componentes de preço fora do alcance dos gates | `HomeDecisionJourney.tsx` e `ServicePlans.tsx` **ficam no disco** (o upstream continua editando; remover causaria conflito modify/delete). `check:commercial:source` passou a proibir imports de `saas/plans` e `saas/services-pricing` fora de `src/lib/saas/`, proibir qualquer import dos dois órfãos e falhar se a exceção ficar obsoleta | `scripts/commercial-source-of-truth.test.mjs`: árvore temporária limpa mais religação por 4 especificadores, 4 imports de planos, exceção removida ou limpa. Correção de texto: o relatório anterior chamava `HomeDecisionJourney.tsx` de "restyle da home"; é um órfão que importa `PLANS` e não é renderizado |
| 6 | LOW — `artifacts/` não ignorado | `.gitignore` ganhou `artifacts/` (o caminho de upload do CI não muda) | `git check-ignore -v artifacts/commercial-e2e-report.json` casa a nova regra; `git status` não lista mais a pasta |
| 7 | LOW — `release-check` sem regressão e smoke de login frouxo | `scripts/release-check-lib.mjs` (buffer, timeouts, helper do `.env`) e `scripts/release-check.test.mjs`. Restaurados os comandos e a semântica da main: `npx eslint . --max-warnings 9999` e "git indisponível = pula" no `.env`. `e2e/smoke.spec.ts` volta ao heading `Acessar plataforma` (o `login.tsx` ainda o renderiza) | O teste prova que 5 MiB de saída não geram `ENOBUFS` (e que o buffer padrão de 1 MiB geraria), que o status de saída decide pass/fail e a semântica do `.env`. Mantido: timeout de 30 min por comando (os builds levam minutos; estouro continua reprovando o check) |
| 8 | LOW — drift de referências | URL oficial da NR-1 verificada em 2026-10-19 e reconfirmada em 2026-10-20: o caminho do gov.br grafa `comissao-tripartite-partitaria-permanente` e `normas-regulamentadora`; as grafias `paritaria` e `normas-regulamentadoras` (a do briefing, a do código e a do relatório anterior) respondem **404**. `services.tsx`, a matriz e este relatório usam a que resolve; a matriz deixou de dizer "teste Deno" | `check:commercial:source` fixa uma única `OFFICIAL_NR1_URL` no `services.tsx` e na matriz (o gate não acessa a rede) |

**Além do review.** A varredura do DOM reprovou `/signup/sst` por "Validado 40+ países", "Deadline 05/2026" e "instrumentos validados internacionalmente" em `src/components/signup/SignupShell.tsx`, compartilhado com `/signup/manager`. O design aprovado (item 16, FR-13) manda remover essas claims, e a primeira implementação só reescreveu o aside idêntico de `signup.index.tsx`. A página oficial da NR-1 informa que a nova redação do capítulo 1.5 entrou em vigor em 26/05/2026, então o caption de deadline também estava defasado. O shell passou a usar os captions e o parágrafo que `/signup` já usa (demonstração, dados sintéticos, gates pendentes): nenhum texto novo foi criado. Mudança visível ao visitante, coberta pelo pedido original ("não invente certificações, clientes ou resultados"); `SignupShell.tsx` não era alterado pela branch.

## 3. Reconciliação com a main do Lovable

### 3.1 Integração desta passada (`9403e6e..381d467`)

Os dois commits mudam só o estilo dos cards do "Método" em `src/routes/index.tsx`. Essa seção (`PHASES`, `Method()`) foi removida pela reescrita da home desta branch, então o merge conflitou. Conflito confirmado antes com `git merge-tree --write-tree` (sem tocar worktree, índice ou refs) e resolvido com o arquivo **inteiro** do lado da branch (`git checkout --ours -- src/routes/index.tsx`). Verificado: zero marcadores de conflito, `git diff 4759329 -- src/routes/index.tsx` vazio, árvore do merge idêntica à anterior. O restyle upstream de uma seção que a jornada comercial não renderiza mais **não foi portado**; entra em "Decisões em aberto".

### 3.2 Integração anterior (`ffc7121..9403e6e`), resumo

| Commit | Arquivos |
|---|---|
| `90d6cbe` Work in progress | `bun.lock` (agora 2.26.5, idêntico ao da branch) |
| `25a8f5e`, `e91c65e` Changes | `src/assets/lp/services-hero-team.jpg` (novo), `src/routes/services.tsx`, `src/components/landing/ServicePlans.tsx` |
| `313d522` Changes | `src/components/dashboard/DashboardDataViz.tsx` (novo), `src/routes/_authenticated.dashboard.tsx` |
| `e06f7e0` Changes | `src/components/landing/HomeDecisionJourney.tsx` |
| `3d6c98d`, `58d9178`, `1a46f4e`, `9403e6e` | commits de merge sem arquivos próprios |

Um conflito de conteúdo, em `src/routes/services.tsx`: o Lovable editou o layout **antigo** de `/services` (planos com mensalidade, "Economia simulada", "Sob proposta", CTA "Comparar planos"), que a branch substituiu de propósito pela jornada A1–A3 do catálogo. Resolvido com o arquivo inteiro do lado da branch. `DashboardDataViz.tsx` e o dashboard autenticado entraram sem conflito e sem edição: apresentação pura, sem Supabase, flags, permissões ou rede. `ServicePlans.tsx` e `HomeDecisionJourney.tsx` são **órfãos** que importam os módulos de plano SaaS (seção 2, item 5). Nenhum dos 9 commits toca `supabase/`.

## 4. Inventário de arquivos alterados vs `origin/main`

86 arquivos (`git diff --name-status origin/main...HEAD`): 41 novos, 43 modificados, 2 removidos. `src/routes/__root.tsx` **não** aparece: voltou a ser idêntico ao da main.

| Grupo | Arquivos |
|---|---|
| CI, build e config (M, exceto onde indicado) | `.github/workflows/ci.yml` · `.gitignore` · `package.json` · `package-lock.json` · `playwright.config.ts` · `vite.config.ts` · `vitest.config.ts` · `public/sitemap.xml` (A) |
| Guardas e scripts (A, exceto onde indicado) | `scripts/check-commercial-availability.mjs` · `check-commercial-e2e-report.mjs` · `check-commercial-network-safety.mjs` · `check-commercial-source-of-truth.mjs` · `check-e2e-network-safety.mjs` · `check-public-chat-retired.mjs` · `check-public-commercial-claims.mjs` · `commercial-claims-rules.mjs` · `commercial-claims-scanner.test.mjs` · `commercial-e2e-reporter.mjs` · `commercial-source-of-truth.test.mjs` · `e2e-local-backend.mjs` · `e2e-preview-server.mjs` · `release-check-lib.mjs` · `release-check.mjs` (M) · `release-check.test.mjs` · `vite-backend-probe.mjs` · `with-local-e2e-env.mjs` |
| E2E | `e2e/a11y-commercial.spec.ts` (A) · `e2e/commercial-global-teardown.mjs` (A) · `e2e/fixtures.ts` (A) · `e2e/services-commercial.spec.ts` (A) · `e2e/smoke.spec.ts` (M) |
| Domínio comercial em `src/lib/` | `services-catalog.ts` (M, catálogo único) e `services-catalog.test.ts` · `commercial-authorization.ts` · `commercial-availability.ts` e `.test.ts` · `campaign-attribution.ts` e `.test.ts` · `lead-form.ts` e `.test.ts` · `seo.ts` e `.test.ts` · `legal-documents.ts` e `.test.ts` · `stage-banner.ts` · `saas/proposals.ts` (M) · `flags.ts` (M) · `instruments/display.ts` e `display.test.ts` (M) |
| Rotas e componentes públicos (M, exceto onde indicado) | `src/routes/services.tsx` (reescrita) · `pricing.tsx` (agora redirect SSR 308) · `index.tsx` (reescrita) · `como-funciona.tsx` · **`privacy.tsx` e `terms.tsx` (reescritas, v0.3)** · `signup.index.tsx` · `signup.collaborator.tsx` · `signup.sst.tsx` · `login.tsx` (1 linha) · `src/components/WaitlistForm.tsx` (reescrito como formulário de contato) · `StageBanner.tsx` e `StageBanner.test.tsx` (A) · `signup/SignupShell.tsx` · `landing/ConversionKit.tsx` (reduzido) · `landing/HomeDecisionJourney.tsx` (troca o gatilho do chat público `AskEstrategiaInline` por um link estático para `/services#contato`; **órfão**) |
| **Removidos (D)** | `src/components/landing/PublicEstrategIAChat.tsx` (chat público, 677 linhas) · `src/components/landing/useCountdown.tsx` (arquivo vazio na main) |
| Chat público aposentado | `src/routes/api/public/estrategia-chat.ts` e `estrategia-chat.handlers.test.ts` (M) · `supabase/functions/estrategia-chat/index.ts` (M), `retired.ts` (A), `handler.test.ts` (A) |
| Rotas autenticadas tocadas | `_authenticated.documents.tsx` (só Prettier) · `_authenticated.company.tsx` e `_authenticated.cycles.tsx` (exibição de instrumentos) |
| Documentos | `docs/governance/COMMERCIAL_CLAIMS_MATRIX.md` (A) · `docs/MATRIZ_PROMOCAO.md` · `docs/MVP_GTM.md` · `docs/ORC2_PUBLIC_SMOKE_CHECKLIST.md` · `docs/PILOTO_DESBLOQUEIO.md` · `docs/PLANO_FECHAMENTO_OPERACIONAL.md` · `docs/comercial/01-diagnostico-prontidao.md` · `docs/comercial/02-sprint-governanca.md` · `docs/comercial/propostas/ISG-diagnostico-prontidao.md` |
| Entrega | `.agents/tasks/services-commercial-journey/report.md` · `setup-note.md` |

**Páginas jurídicas.** `privacy.tsx` e `terms.tsx` têm texto mais curto que o da main (v0.2): saíram a tabela de bases legais, os prazos de retenção, a lista de direitos com prazo de 15 dias, a seção de cookies e a frase do art. 33. Se essas seções voltam, e com que conteúdo verificado, é decisão jurídica/DPO. Não foram reinseridas aqui.

## 5. Paridade com o CI (cada job/step: rodou localmente?)

Resultados medidos no HEAD de código `78d6c4c`, salvo indicação.

| Job / step | Local? | Resultado |
|---|---|---|
| `verify` · `npm ci` | sim (`--ignore-scripts --no-audit --no-fund`; o CI roda com scripts) | **PASS** — 744 pacotes, 490 s, locks inalterados. `bun install --frozen-lockfile --lockfile-only` em cópia temporária: exit 0, `bun.lock` byte-idêntico |
| `verify` · Commercial safety checks (`check:commercial`) | sim | **PASS** — claims, source-of-truth, disponibilidade, chat 410, rede, release-check (59 s) |
| `verify` · Typecheck | sim | **PASS** (34 s) |
| `verify` · Lint (FEAT-002 scope), 17 arquivos | sim, comando lido do `ci.yml` | **PASS** — 0 erros, 5 avisos pré-existentes |
| `verify` · Lint (commercial and E2E guard scope), 49 arquivos | sim | **PASS** — 0 erros, 0 avisos. União dos dois steps: 66 arquivos distintos, 0 erros |
| `verify` · Lint baseline (informativo, `continue-on-error`) | sim | **FAIL informativo** — 3.280 problemas (3.240 erros, 40 avisos); `origin/main`: 3.400 (3.358/42) |
| `verify` · Unit tests | sim | **PASS** — 38 arquivos, 416 testes |
| `verify` · Build (`npm run build`, `NODE_OPTIONS` 6144 MB, sem `VITE_*`) | sim | **PASS** (332 s; backend resolvido como na main) |
| `verify` · Build E2E (`npm run build:e2e`) | sim | **PASS** (135 s; backend loopback sintético) |
| `commercial-e2e` · Install Chromium | já instalado | n/a |
| `commercial-e2e` · `npm run test:e2e:commercial` (`CI=true`, retries 0) | sim | **PASS** — 54/54 (18 por projeto: desktop 1280×900, tablet 768×900, mobile 390×844) em 1,1 min. Eram 45; entraram a varredura do DOM, o teste de que a varredura enxerga texto injetado e o isolamento anônimo |
| `commercial-e2e` · Validate report | sim (`node scripts/check-commercial-e2e-report.mjs`) | **PASS** — `status=passed`, `totalTests=54`, 0 falhas, 0 skips, `retries=0`, backend `http://127.0.0.1:54321`, `networkGuard=loopback-only` |
| `commercial-e2e` · Upload | não (só no Actions) | n/a |
| `database` · Start e `db reset --local` | sim (2 resets nesta passada, CLI 2.115.0) | **PASS** (74 a 78 s) |
| `database` · pgTAP | **não repetido** | 849/849 medido em `0baf6a2` (35 arquivos) |
| `database` · smoke wave-a, rate-limit, jornada GRO | **não repetidos** | 28/28 · 7/7 · 53/53 medidos em `0baf6a2` |
| `database` · Types drift (`npm run types:check`, banco local) | sim | **FAIL, pré-existente** (seção 10.3) |
| `e2e` · Seed do viewer, chaves locais, Chromium | sim | **PASS** |
| `e2e` · Playwright autenticado (`CI=true`) | sim | Sem alteração: **FAIL no global-setup** (seletor obsoleto, pré-existente). Com patch temporário de seletor, restaurado byte a byte: **22 passed, 2 flaky, 0 failed** (seção 10.2) |
| `e2e` · Upload on failure | não | n/a |
| Release (`npm run release:check`, 18 checks) | sim (627 s) | **FAIL esperado: 16/18.** Vermelhos só `lint (0 errors)` (`Command failed: npx eslint . --max-warnings 9999`) e `npm audit`. Verdes: commercial checks, typecheck, unit tests, E2E comercial, relatório fresco, build de produção, build E2E e os 8 checks de invariantes |

**Por que pgTAP e smokes não foram repetidos:** desde `0baf6a2`, o único conteúdo de `supabase/` alterado é `supabase/functions/estrategia-chat/*` (código de Edge Function). Migrations, seed, `config.toml`, testes pgTAP e scripts de smoke não mudaram (`git diff --name-only 0baf6a2 HEAD` confirmado). Os números ficam rotulados como **medidos em `0baf6a2`**. Os `db reset --local` desta passada confirmam que migrations e seed continuam aplicando. `scripts/smoke-copsoq-track-s.mjs` **não foi executado**: exige referência remota (`EXPECTED_REF`), vetada.

## 6. Removido ou alterado vs `origin/main` em CI, build e config

| Arquivo | Mudança vs `origin/main` | Justificativa |
|---|---|---|
| `.github/workflows/ci.yml` | **+110 linhas, 0 removidas.** Preservados todos os comentários, o `Build` de produção com `NODE_OPTIONS` e o comentário original, o lint baseline informativo (`continue-on-error`) e os jobs `database` e `e2e` byte a byte. Adicionados: step `check:commercial`; segundo step de lint bloqueante (49 arquivos; a união com o step FEAT-002 inalterado é o gate de lint); step extra `build:e2e`; job `commercial-e2e` com validação do relatório antes do upload | Gates comerciais e E2E local. Nada pré-existente foi removido |
| `package.json` | +9 scripts (`check:commercial` e 6 sub-checks, `build:e2e`, `test:e2e:commercial`); nenhuma dependência alterada; newline final preservada | Gates comerciais e E2E local |
| `package-lock.json` | `@lovable.dev/vite-tanstack-config` 2.23.1 para **2.26.5** e 6 transitivos (`zod` ×3 4.6.5 para 4.6.7, `ansis` 4.3.1 para 4.4.0, `seroval` e `seroval-plugins` 1.6.8 para 1.6.9), gerados pelo npm | `npm ci` falhava: manifesto 2.26.5 × lock 2.23.1. Plugin TanStack Router segue fixado em 1.168.42 |
| `bun.lock` | idêntico ao de `origin/main` | O upstream (`90d6cbe`) já corrigiu para 2.26.5 |
| `vite.config.ts` | Ordinário e Track S **iguais à main** (precedência, fallback público, comentários). Adicionados: guarda `COMMERCIAL_E2E`; define `VITE_BUILD_COMMIT`. **Removido:** o default técnico `VITE_PRODUCT_STAGE` igual a `"piloto"` | Pedido do usuário (item 3): o estágio continua fail-closed e um default técnico não vira "piloto". Ausente ou inválido resolve para `demo_sintetica` |
| `playwright.config.ts` | Modo autenticado **idêntico à main** (workers 1, timeouts, retries do CI, trace/vídeo, `STORAGE`), mais o guard de `BASE_URL` loopback. Config comercial separada, escolhida só por `COMMERCIAL_E2E=1`, agora com `launchOptions.args` que limita a resolução de nomes ao loopback | O E2E aborta antes de qualquer request se o endpoint não for local; `preconnect` de fonte não é roteável |
| `vitest.config.ts` | `include` ganha `supabase/functions/**/*.test.ts` | O teste do tombstone passa a rodar no `npm test` |
| `.gitignore` | `artifacts/` | Relatório do E2E comercial gerado a cada execução |
| `scripts/release-check.mjs` + `release-check-lib.mjs` | Buffer 256 MiB (fim do `ENOBUFS`), timeout de 2 min para 30 min por comando, `build:e2e` ao lado do `build` da main, checks comerciais e de E2E. **Restaurados** o comando de lint e o "git indisponível = pula" do `.env` da main | Pass/fail continua vindo do status de saída; lint e audit continuam bloqueantes |
| `e2e/smoke.spec.ts` | Usa o `networkGuard` de `e2e/fixtures.ts`; expectativas da home da jornada e de `/pricing` como redirect; assertion do heading de login igual à original | Reflete a consolidação comercial |
| `src/routes/__root.tsx` | **Sem diferença** (restaurado) | Remoção de fontes não era pedida (seção 2, item 1) |
| `public/sitemap.xml` | Novo: `/`, `/services`, `/como-funciona`, `/privacy`, `/terms` | Sem `/pricing`, query ou hash |
| `src/routes/_authenticated.documents.tsx` e 2 rotas | Reformatação Prettier **sem mudança de código** em `documents`; `company` e `cycles` mudam só a exibição de instrumentos | `documents.tsx` tinha 21 erros Prettier em `origin/main` que deixavam o step FEAT-002 vermelho |
| `src/components/landing/useCountdown.tsx` | Removido (0 bytes na main, sem importadores) | A contagem regressiva saiu da jornada |

## 7. Resolução do backend e guardas de E2E

- **Modos ordinários** (inclui `npm run build` de publicação e o job `e2e` autenticado com `VITE_*` do `supabase status`): precedência e fallback público (`FALLBACK_BACKEND_URL`/`FALLBACK_BACKEND_KEY`) **exatamente como na main**. O fallback é público por design e existe para que um build de publicação sem `VITE_*` não lance erro.
- **Track S:** inalterado e estrito (origem única `.env.track-s.local`, sem fallback, sem herança de `.env`, projeto histórico proibido).
- **`COMMERCIAL_E2E`, `build:e2e` e wrapper:** fail-closed, só loopback `http://127.0.0.1:54321` com a chave sintética `e2e-local-publishable-key`; credencial privilegiada ou de gateway aborta **antes** de gerar bundle ou fazer request, inclusive quando faltam os `VITE_*`.

`check:commercial:network` (PASS) executa esses casos negativos em processos filhos, sem rede, a cada rodada. Mensagens de abort observadas (todas `exit 1`, nenhum bundle criado, comando protegido nunca executado):

| Alvo | Caso | Mensagem |
|---|---|---|
| Wrapper | URL remota | `E2E abortado antes de requisições: VITE_SUPABASE_URL precisa ser loopback.` |
| Wrapper | chave não sintética | `E2E comercial abortado: VITE_SUPABASE_PUBLISHABLE_KEY não é uma chave sintética.` |
| Wrapper | service-role | `E2E comercial abortado: credencial SUPABASE_SERVICE_ROLE_KEY não é permitida.` |
| Wrapper | token de gateway | `E2E comercial abortado: credencial LOVABLE_API_KEY não é permitida.` |
| Playwright comercial | URL remota, chave, service-role, gateway | as mesmas quatro, no carregamento da config (antes do `webServer`) |
| Playwright autenticado | `E2E_BASE_URL` externo | `E2E abortado: BASE_URL precisa ser loopback ou CI explicitamente autorizado.` |
| Vite `COMMERCIAL_E2E=1` | URL remota; `VITE_*` ausentes | `[commercial-e2e] build abortado: o E2E comercial exige o backend loopback http://127.0.0.1:54321 e a chave sintetica; nenhum fallback e permitido neste modo.` |
| Vite `COMMERCIAL_E2E=1` | loopback correto mais service-role | `[commercial-e2e] build abortado: credencial SUPABASE_SERVICE_ROLE_KEY nao e permitida.` |
| Vite `--mode track-s` | sem `.env.track-s.local` | `[track-s] .env.track-s.local nao define: ... O mode track-s NAO tem fallback ...` |

Controles positivos: `npm run build` **sem nenhuma `VITE_*`** passou (como na main) e o E2E autenticado, com `VITE_*` explícitos do stack local, foi aceito: a chave local legítima não foi rejeitada. O que "loopback-only" significa agora: nenhuma requisição sai da máquina. As requisições de fonte são atendidas localmente pelo Playwright e os `preconnect` não resolvem nomes fora do loopback.

## 8. Gate de claims

`scripts/commercial-claims-rules.mjs` (regras puras, usadas pelo scanner estático e pela varredura do DOM) e `scripts/check-public-commercial-claims.mjs` (leitura dos arquivos, sem comentários de código).

- **Regras.** Normalização NFD sem acento, minúsculas. Cada ocorrência é avaliada. Uma claim só é isenta se um negador (`não`, `nunca`, `jamais`, `nenhum`, `nem`, `sem`) a governa na mesma oração. Não isentam: negador depois da claim ("garantimos conformidade sem complicação"), negador de outra oração ("não substitui auditoria e garante conformidade"), imperativo ("não perca tempo e fique pronto para auditoria") e qualificadores ("sujeito à confirmação de escopo"). Promessa de não compartilhamento é claim positiva, sem isenção.
- **18 famílias:** conformidade, auditoria, anonimato, retorno, resultado, piloto, regulatório (inclui "40 países" e deadlines), licença, compartilhamento, entrega (PGR/laudo), SLA, checkout, depoimentos e clientes, certificações, credenciais, preço SaaS, urgência e segurança/LGPD.
- **Testes** (`commercial-claims-scanner.test.mjs`): cada família com fixtures positivas e negativas em grafia acentuada, sem acento e em caixa alta; 6 pares de texto real (a frase-limite passa, a mesma frase sem o negador reprova); casos em que o negador não cobre; qualificadores que não isentam; falsos positivos de palavras comuns (`drag`, `frágil`).
- **Escopo estático:** 20 arquivos (rotas públicas e de cadastro, `SignupShell`, `WaitlistForm`, `StageBanner`, `stage-banner.ts`, `services-catalog.ts`, `lead-form.ts`, `__root.tsx`, sitemap). **Fora do escopo, de propósito:** fluxos por token (`respond.$token`, `accept-invite`, `scientific-review.$token`), que não são superfície comercial, e os dados de instrumento `copsoq2-*.ts`. As razões estão escritas no próprio scanner.
- **Varredura do DOM:** 11 rotas (`/`, `/services`, `/pricing`, `/como-funciona`, `/privacy`, `/terms`, `/login`, `/signup`, `/signup/collaborator`, `/signup/manager`, `/signup/sst`) × 3 viewports, lendo texto renderizado (inclusive disclosures recolhidas), `alt`/`aria-label`/`title`/`placeholder` e metadados do `head`. Blocos HTML são separados, para que um "Sem…" não proteja a claim do elemento vizinho.
- **Limite honesto:** é heurística de proximidade e de oração, não análise sintática. O que ela não enxerga (frase com negação longa e vírgulas) vira falso positivo visível, não falso negativo silencioso, e se resolve reescrevendo a frase.

## 9. Lint: escopo bloqueante e baseline

**Gate bloqueante (união lida do `ci.yml`):** 66 arquivos distintos (17 do step FEAT-002 e 49 do escopo comercial) com **0 erros** (5 avisos pré-existentes em `NotificationBell.tsx` e `_authenticated.documents.tsx`). **Arquivos JS/TS alterados vs `origin/main`** (68 linted): 27 erros no HEAD contra 144 nos mesmos arquivos na main; **0** arquivos com mais erros que na main; 8 com menos (`StageBanner` 3→0, `display.ts` 1→0, `_authenticated.company` 1→0, `_authenticated.documents` 21→0, `index` 16→0, `services` 73→0, `signup.sst` 1→0, `vite.config` 1→0); 2 iguais e não nulos, ambos já assim na main (`HomeDecisionJourney.tsx` 26, `login.tsx` 1); 0 arquivos novos com erro.

**Baseline `eslint .` (informativo), mesma configuração nos dois lados:**

| Medição | Problemas | Erros | Avisos |
|---|---|---|---|
| `origin/main` (blobs exatos de `git show`) | 3.400 | 3.358 | 42 |
| Branch no HEAD | **3.280** | **3.240** | **40** |

Por diretório de topo (erros/avisos): `src` 3.240/40 no HEAD e 3.357/42 na main; raiz 0/0 no HEAD e 1/0 na main (`vite.config.ts`); `e2e`, `scripts` e `supabase` 0. Por regra no HEAD: `prettier/prettier` 3.235 erros (**99,8%**), `no-restricted-syntax` 4, `prefer-const` 1; avisos: `no-explicit-any` 26, `react-refresh/only-export-components` 13, `react-hooks/exhaustive-deps` 1. Na main: `prettier/prettier` 3.353.

**Diretórios gerados ou ignorados inflam?** Não: 0 arquivos de `.output`, `.wrangler`, `artifacts`, `test-results`, `playwright-report`, `node_modules`, `dist`, `.vinxi` ou `.tanstack` entram no resultado (267 arquivos visitados). O que concentra o baseline é um **arquivo gerado e não ignorado**: `src/integrations/supabase/types.ts` tem 2.976 erros Prettier, **91,9%** dos erros do HEAD (88,6% da main). Atenção operacional: `playwright-report/` (saída do E2E autenticado, ignorada pelo git mas **não** pelo ESLint) fez `eslint .` passar de segundos para dezenas de minutos; removi minha cópia (e `test-results/`, `e2e/.auth/`) antes de medir. Ignorá-la no `eslint.config.js` fica para a PR de manutenção.

## 10. E2E autenticado local, `types:check` e banco

### 10.1 Stack local

O stack `taoxjkinvloceuoqewci` (project_id do `supabase/config.toml`) foi iniciado com `npx supabase@2.115.0 start` (e reiniciado depois da suspensão da máquina), resetado com `db reset --local` ×2, recebeu o seed do viewer e foi **parado ao fim** com `supabase stop` (exit 0; portas 54321 a 54324 e 4173 livres; volume de dados mantido). Os containers de outros projetos (`vitalos-ivo-local`, `ctjwyybmlwhynherikqy`, `fibt-validation-local`) não foram usados nem comandados; aparecem como encerrados porque o motor do Docker Desktop reiniciou após a suspensão. Nenhum `supabase link` nem comando remoto.

### 10.2 Playwright autenticado (24 testes, `CI=true`, URL e anon key de `supabase status --output env`, sem imprimir a chave)

1. **Sem alteração: FAIL no `global-setup`.** O login funciona (`authErrors=[]`, URL `/dashboard`), mas o setup espera o heading `/status nr-1 hoje/i`, que **não existe mais em `origin/main`** (removido pelo Lovable em `ceae1bb`, 2026-10-08). Falha idêntica para qualquer branch baseada em `origin/main`. Nenhum seletor foi alterado nem commitado: a branch `feat/p2-3-public-ssr-fix` do usuário restaura esse heading (decisão de dono, seção 18).
2. **Com patch temporário** dos 3 arquivos que contêm o seletor (`e2e/global-setup.ts`, `documents-and-propagation.owner.spec.ts`, `mobile-nav.mobile.spec.ts`; seletor trocado por `/cuidar\. decidir\. acompanhar\./i`; backup, patch, execução, restauração, hash igual ao do HEAD e `git status` limpo em `e2e/`): **22 passed, 2 flaky (passaram no retry), 0 failed**, 24 testes em 4,7 min.

| Projeto | Resultado |
|---|---|
| public-desktop | 6/6 passed |
| owner-desktop | 8 testes: 6 passed, 2 flaky (`actions-lifecycle.owner.spec.ts:102` e `capability-states.owner.spec.ts:78`; as duas primeiras tentativas coincidem com "optimized dependencies changed. reloading" do Vite frio; passaram no retry, e o CI usa `retries: 1`) |
| manager-desktop | 1/1 passed |
| viewer-desktop | 3/3 passed |
| owner-mobile | 3/3 passed |
| viewer-mobile | 3/3 passed |

Na passada anterior eram 21 passed, 2 flaky e 1 failed (`capability-states.owner.spec.ts:116`, flake de compilação a frio); agora passou. Projetos comerciais (backend em memória, sem Supabase): desktop 18/18 · tablet 18/18 · mobile 18/18.

Tentativas descartadas, para transparência: (a) a primeira estourou os 180 s do `webServer` do Playwright e (b) a segunda o `networkidle` de 30 s do `global-setup`, ambas com o cache frio do Vite depois do `npm ci` (um aquecimento com navegador real levou `/login` a `networkidle` em 17 s na primeira visita e 1 s depois); (c) uma terceira falhou com `net::ERR_NETWORK_IO_SUSPENDED` porque a máquina foi suspensa; (d) a quarta nem começou, com o Docker parado após a suspensão. A execução válida (e) usou um wrapper com `SetThreadExecutionState`, limitado ao processo, para manter a máquina acordada. Não alterei timeouts da config autenticada. Risco que vale registrar: o `webServer` do job `e2e` usa `vite dev`, e uma compilação a frio lenta pode estourar o limite em runner novo.

### 10.3 `npm run types:check` contra o banco local

**FAIL (exit 1, 69 s), pré-existente.** O `types.ts` commitado diverge do gerado (formatação sem ponto e vírgula e drift de schema: só no commitado a tabela `instrument_version_items`; só no gerado `ai_chat_rate_limits`, a view `gro_action_overview` e 7 funções, conforme a comparação por AST da passada anterior). Os insumos da comparação **não mudaram** na branch: `supabase/migrations`, `seed.sql`, `config.toml`, `types.ts` e `scripts/supabase-types.mjs` têm diff vazio contra `origin/main`, então o resultado é o mesmo lá. Não regenerei o arquivo: é contrato gerado, do dono das migrations. O CLI global não existe nesta máquina; usei um shim temporário (fora do repositório, já removido) que repassa ao `supabase@2.115.0` fixado, com `--local` fixo no próprio script.

## 11. Catálogo, elegibilidade e tratamento comercial

`/services` é a única proposta premium B2B: **Jornada de Prontidão e Governança NR-1**. A1 — **Compreender** é a entrada recomendada; A2 — **Preparar** só avança após A1 ou evidência equivalente validada em qualificação assistida; A3 — **Comprovar** é complemento opcional para procurement, jurídico e compliance.

- Valores vêm somente de `src/lib/services-catalog.ts`: A1 `R$ 9.900`, A2 `R$ 19.900`, A3 `R$ 7.900`, sempre "a partir de" e sujeitos à confirmação de escopo. **São valores de referência de catálogo.** O repositório não tem fonte de custo, margem ou capacidade, e nada foi inventado.
- As somas indicativas `R$ 29.800` e `R$ 37.700` saem dos cents do catálogo; não são preço fechado, desconto, promoção, economia nem média de mercado.
- A1 e A2 mantêm limite de referência de 200 colaboradores; acima disso o formulário registra interesse sem presumir aplicação do valor ou do limite.
- B1–B4 permanecem `gated_no_public_offer`: sem moeda, duração comercial, "sob proposta", prazo, link de proposta ou CTA de contratação. Cada view mostra gates, pré-requisitos, limitações e `Demonstração somente com dados sintéticos; não inserir dados reais de trabalhadores.`
- Não há checkout, billing, agenda, proposta automática, SLA, certificação, depoimento, cliente ou resultado garantido.
- Faltam `GO_FOR_COLLECTION` atual, licença e revisão com escopo e hash verificáveis, snapshot de capacidade e gates de campanha, risco e documentos: B1–B4 e a disponibilidade pública seguem bloqueados.

`/pricing` é redirect SSR HTTP 308 para `/services#investimento`, preservando só `utm_source`, `utm_medium` e `utm_campaign` válidos (filtra `plan`, token e e-mail). Evidência: os testes E2E `redirects pricing with only valid campaign parameters`, `pricing never exposes the legacy SaaS proposal` e `publishes canonical metadata and sitemap without pricing`, mais `src/lib/saas/services-pricing.test.ts`. Canonical e `og:url`: `https://nr1-ia.lovable.app/services`. O CTA aponta ao `#contato` funcional.

## 12. Avaliação de alternativas (`/services` × `/pricing`)

Critérios iguais para todas: clareza comercial e conversão; segurança de claims e gates; fonte única; risco de SEO e rota; acessibilidade e manutenção; risco de implementação.

| Opção | Conversão | Claims e gates | Fonte única | SEO e rota | Acessib. e manutenção | Implementação |
|---|---|---|---|---|---|---|
| **A. `/services` canônica e `/pricing` redirect SSR 308 (escolhida)** | Alta: uma jornada e um CTA | Alta: nenhum plano ou mensalidade chega ao DOM | Alta: catálogo único | Baixo risco: canonical em `/services`, sitemap sem `/pricing`, links antigos seguem funcionando | Alta: uma superfície | Médio: `beforeLoad` e testes de status e `Location` |
| B. Manter as duas páginas, diferenciadas | Média: duas propostas | Baixa a média: grade SaaS inativa continua exposta | Baixa | Média: duas intenções comerciais | Baixa: copy e formulário paralelos | Baixo |
| C. Consolidar em `/pricing` | Baixa: é a página dos planos SaaS ilustrativos | Baixa: tornaria a mensalidade não contratável a oferta canônica | Baixa: A1–A3 vivem no catálogo de serviços | Alta: mover canonical e links da página que o briefing chama de canônica | Média | Alto: reescrita de rota e testes |
| D. Redirect ou canonical só no cliente | Média: crawler e SSR veem o HTML antigo | Baixa: conteúdo SaaS acessível sem JS | Média | Média: duas URLs indexáveis até o JS | Média | Baixo |

**Decisão: A.** Evidências: `src/routes/pricing.tsx` só tem configuração de rota e não importa `PLANS` nem `WaitlistForm`; os três testes E2E acima; `plans.ts` declara billing inativo e preços ilustrativos. A opção C não constava da tabela original do design e foi avaliada aqui com as mesmas evidências. O raciocínio interno não é reproduzido.

## 13. Claims, privacidade, fonte oficial e benchmarks

`docs/governance/COMMERCIAL_CLAIMS_MATRIX.md` é a matriz durável. A copy pública não promete conformidade, auditoria, anonimato absoluto, ROI, ausência de compartilhamento, multa ou deadline, ISO 45003, Guia MTE 2026, licença ou aprovação científica, credencial profissional, RAG nem resultado garantido (gate da seção 8). Privacy e Terms seguem **preliminares e sujeitos a revisão jurídica e do DPO**.

- Fonte oficial usada para limitar a redação regulatória: [NR-1 vigente no Ministério do Trabalho e Emprego](https://www.gov.br/trabalho-e-emprego/pt-br/acesso-a-informacao/participacao-social/conselhos-e-orgaos-colegiados/comissao-tripartite-partitaria-permanente/normas-regulamentadora/normas-regulamentadoras-vigentes/nr-1). A URL do briefing (`.../comissao-tripartite-paritaria-permanente/normas-regulamentadoras/normas-regulamentadoras-vigentes/nr-1`) responde 404; a acima responde com a página (2026-10-19 e 2026-10-20). Não há snapshot versionado da página no repositório, e nenhuma orientação foi convertida em promessa normativa.
- Benchmarks de posicionamento: [NEXA NR-1](https://nexanr1.com.br/precos/) e [DNF Ocupacional](https://e.dnfocupacional.com.br/diagnostico-nr1/). **Não são uma média de mercado auditada e não são diretamente comparáveis a A1–A3.** Nenhum texto deles foi copiado e nenhum é origem de preço da página.

## 14. Instrumentos

`src/lib/instruments/display.ts` separa no view-model e no DOM: (1) especificação nominal do manifesto versionado; (2) formulário que o ciclo realmente renderiza; (3) amostra sintética de 16 itens (`src/lib/instruments/demo-instrument.ts`). A versão brasileira canônica deriva de `src/lib/instruments/copsoq2-br-short.ts`: 40 itens, 23 dimensões, versão `1.0.0`, status `in_review`, `licenseStatus=GOVERNANCE_PENDING`, uso `synthetic_only` e source-lock SHA `6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97` (valores lidos do manifesto, não criados). Instrumento, scoring, versão, hash, licença e status científico **não foram alterados**. Não há fonte metodológica versionada para duração de preenchimento; durações heurísticas foram removidas. Versões sem manifesto governado mostram a limitação e não são apresentadas como instrumento operacional disponível. Os arquivos `copsoq2-*-pt.ts` citam a fonte acadêmica na própria metadata e ficaram intactos.

## 15. Chat público e banner de estágio

- **Tombstone do chat:** a lógica de resposta está em `supabase/functions/estrategia-chat/retired.ts` (TypeScript puro), importado por `index.ts` (`Deno.serve`) e por `handler.test.ts`, um teste **Vitest** executado no `npm test` e no step "Unit tests" do CI (4 testes: 410 para qualquer método, corpo nunca lido, nenhuma chamada de rede, ausência de gateway, persistência, segredos e env). Sem dependência nova nem GitHub Action nova. A rota local `src/routes/api/public/estrategia-chat.ts` também responde 410 (2 testes), e o E2E comercial confirma GET e POST 410. **Isto descreve só o código desta árvore**; a função publicada antes continua não verificada.
- **Banner:** rótulo e mensagem derivam só de `productStage`; o estado das flags de operação real é uma nota separada e neutra (`src/lib/stage-banner.ts`). Default: "DEMO SINTÉTICA"; `piloto` sem flags: "PILOTO CONTROLADO" (nunca "PILOTO OFICIAL"); valores inválidos: demo; flag com estágio default continua "DEMO SINTÉTICA" com a flag listada à parte. Nenhuma flag, permissão ou gate foi acoplado. Regressões em `StageBanner.test.tsx` (10 testes), inclusive duas configurações mistas.

## 16. Comandos e resultados desta passada

- `git fetch origin` · `git merge --no-edit origin/main` (conflito só em `src/routes/index.tsx`, resolvido como em 3.1): **OK**.
- `npm ci --ignore-scripts --no-audit --no-fund`: **PASS**. `bun install --frozen-lockfile --lockfile-only` em cópia temporária: **PASS**.
- `npm run check:commercial`: **PASS** · `npm run typecheck`: **PASS** · lint bloqueante (união, 66 arquivos): **PASS (0 erros)** · lint dos 68 arquivos alterados: **PASS (0 piores que a main)** · `npm run lint` (baseline): **FAIL informativo** · `npm test`: **PASS (38 arquivos, 416 testes)** · `npm run build` sem `VITE_*`: **PASS** · `npm run build:e2e`: **PASS** · `npm run test:e2e:commercial`: **PASS (54/54)** · `node scripts/check-commercial-e2e-report.mjs`: **PASS**.
- Playwright autenticado: sem alteração **FAIL** (seletor obsoleto); com patch temporário **22 passed, 2 flaky, 0 failed** · `npm run types:check`: **FAIL pré-existente** · `npm run release:check`: **FAIL esperado, 16/18**.
- `npm audit --omit=dev --package-lock-only --json` nos locks de `HEAD` e de `origin/main`: mesmos 12 pacotes e severidades.
- Não executados: `supabase link`, `functions list`, deploy, rollback, apply remoto, pgTAP e smokes (rótulo `0baf6a2`), `smoke-copsoq-track-s`, `npm audit fix`.

## 17. Bloqueios externos (sem evidência humana ou fora do código)

1. **Release gate vermelho: manutenção e release.** `eslint .` (baseline, 3.240 erros, 91,9% no `types.ts` gerado) e `npm audit --omit=dev`, hoje com **12 vulnerabilidades: 7 low, 4 high (`vite`, `zod`, `source-map-js`, `undici`) e 1 critical (`dompurify`, dependência transitiva; XSS em hook de saneamento)**. A base de advisories avançou desde a passada anterior (eram 9). O npm informa correção disponível para esses pacotes, mas aplicá-la altera dependências e locks: PR de manutenção separada. O conjunto é idêntico ao do lock de `origin/main`. Nada foi mascarado, nem `npm audit fix`, nem exceção inventada.
2. **Recibo de CI pendente: CI/release.** Não existe run externo para este SHA; o run `38838082159` anterior falhou na instalação. Todas as evidências são locais.
3. **Edge Function `estrategia-chat` publicada: infraestrutura autorizada.** Estado remoto não consultado; o tombstone local não prova aposentadoria publicada.
4. **B1–B4 e governança: governança científica e operacional.** Faltam `GO_FOR_COLLECTION` atual, manifesto autorizado com hash verificável, licença com escopo, revisão científica com responsáveis, snapshot de capacidade e autorização de campanha. Nada disso foi criado ou presumido.
5. **Revisão jurídica, DPO e científica.** Copy, Privacy e Terms (inclusive as seções removidas), licença COPSOQ (`GOVERNANCE_PENDING`) e snapshot regulatório oficial versionado continuam pendentes.
6. **Validação de preço, custo e capacidade.** A1–A3 são valores de referência de catálogo; não há fonte de custo, margem ou capacidade no repositório.
7. **Gates vermelhos herdados da `origin/main`:** E2E autenticado (seletor obsoleto desde `ceae1bb`) e `types:check` (drift de schema e formatação). Não são causados por esta PR. O step FEAT-002 também estava vermelho na main (21 erros em `_authenticated.documents.tsx`); esta entrega o corrige só por formatação.
8. **Texto histórico divergente na main.** `docs/execution/EVIDENCE_LEDGER.md` (E-009) afirma "`vite.config.ts` sem fallback remoto", o que contradiz o `vite.config.ts` da main. Pré-existente e idêntico aqui; não reescrito por ser registro histórico.

## 18. Decisões em aberto

1. **Fallback público persistente (`vite.config.ts`).** Restaurado como na main. Removê-lo é decisão de PR separada, com verificação do pipeline de publicação: o build de publicação pode não receber `VITE_*` e um `throw` derruba o deploy.
2. **Baseline de release (lint e audit).** PR de manutenção separada: incluir `playwright-report`, `test-results` e `blob-report` no `ignores` do ESLint, formatar ou ignorar o `types.ts` gerado e tratar as 12 vulnerabilidades.
3. **Fontes do Google.** As páginas públicas voltaram a chamar `fonts.googleapis.com` e `fonts.gstatic.com`, como na main. Nem a Privacy da main nem a desta branch citam o provedor. Decidir entre auto-hospedar Inter e Fraunces (pacotes `@fontsource` ou WOFF2 versionado; muda dependências, locks e bundle, e remove a chamada de terceiro) e listar o provedor na Privacy (jurídico e DPO).
4. **Numeração das páginas jurídicas.** `v0.3` e a data 16/10/2026 são rótulos de rascunho, mecânicos. Jurídico e DPO decidem a numeração e se as seções removidas voltam. `docs/execution/DECISIONS_LEDGER.md` (linhas 54–55) ainda diz "Versão atual: v0.2 (rascunho)", e `docs/governance/RELEASE_AUTHORIZATION_PROMOCAO_A1_A3.md` cita v0.2 como parte de uma autorização histórica; ambos ficaram como estavam.
5. **Frase de confidencialidade ao respondente.** `src/routes/respond.$token.tsx` diz, na tela de item sensível, que "nenhum dado pessoal é compartilhado com a empresa". Não é superfície comercial e não foi editada; é texto de proteção ao respondente que exige revisão do DPO e do produto.
6. **Atribuição acadêmica nos dados de instrumento** (`copsoq2-curto-pt.ts`, `copsoq2-medio-pt.ts`): ficou intacta pela regra de não alterar instrumento. Revisão na governança científica.
7. **Layout antigo de `/services` e restyle do "Método" da home, alterados pelo upstream, não portados.** Foto de hero, cards, CTA "Comparar planos", seção `#planos` e os cards do Método foram substituídos de propósito pela jornada A1–A3. Portar estilo para a marcação consolidada é follow-up de design e exige revalidar o contrato de primeira dobra 390×844, o peso de carregamento e a acessibilidade. **Conflito recorrente** enquanto o Lovable editar `/services` e `index.tsx` na main: o dono do projeto Lovable precisa sincronizar depois do merge desta PR.
8. **Órfãos do upstream** (`HomeDecisionJourney.tsx`, `ServicePlans.tsx`, `ConversionKit.tsx`; `services-hero-team.jpg` sem uso). Removê-los é PR de limpeza e deve retirar também a exceção em `KNOWN_UNREFERENCED_PLAN_IMPORTERS` (o gate falha se ela ficar obsoleta).
9. **Dashboard autenticado (upstream), não editado.** Exibe "Referência: Guia Oficial MTE 2026" e "Fonte: ISO 45003 + Guia MTE 2026" e o `MaturityPulse` novo, claims marcadas como a validar na matriz, fora da superfície pública. Exige governança de claims do produto autenticado.
10. **Heading do dashboard × seletores do E2E.** Decidir se "Status NR-1 hoje" volta (como em `feat/p2-3-public-ssr-fix`) ou se os 4 seletores (`global-setup.ts`, `documents-and-propagation.owner.spec.ts` ×2, `mobile-nav.mobile.spec.ts`) são atualizados.
11. **Drift de `types.ts`.** Regenerar na PR do dono das migrations (o Lovable regenera o arquivo).
12. **Formatação de `_authenticated.documents.tsx`.** Necessária para o step FEAT-002 ficar verde; pode conflitar se o Lovable editar o arquivo. Alternativa: tirá-lo do escopo bloqueante.
13. **Flake de compilação a frio** no E2E autenticado (`vite dev` frio): aquecer o servidor ou ampliar o timeout em PR própria. Não alterei a config autenticada.
14. **Estágio sem default técnico.** Ambientes que dependiam do `"piloto"` embutido no build precisam declarar `VITE_PRODUCT_STAGE`; mesmo declarado, o estágio não abre nenhum gate.
15. **Stack local.** Foi iniciado, resetado e parado nesta passada (seção 10.1); quem dependia do estado anterior do banco local precisa subir de novo.
