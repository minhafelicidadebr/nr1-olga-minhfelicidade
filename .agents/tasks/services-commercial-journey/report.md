# Relatório — services-commercial-journey

## Estado Git, base e preservação

Este é o relatório da passada de remediação do review `.agents/tasks/services-commercial-journey/review.json` (`CHANGES_REQUESTED`). O finding HIGH da revisão de design já havia sido tratado na implementação anterior; os findings MEDIUM foram reavaliados sem abrir nenhum gate de produto ou de infraestrutura.

- Worktree efetivo: `C:\Users\FIB2030\Downloads\nr1-olga-minhfelicidade-main\nr1-olga-minhfelicidade-main\.worktrees\services-commercial-journey`.
- Branch: `feat/services-commercial-journey`.
- Snapshot imediatamente antes desta atualização documental: HEAD `1c6b42fe02e098d7ccc979535926424f5e3b1347` (`docs: record commercial review evidence`), `ahead 8 / behind 0` de `origin/main`.
- O estado de trabalho contém somente os artefatos de tarefa/revisão não rastreados (`.agents/tasks/services-commercial-journey/{plan,design,design-review,review,setup-note}.md/.json`) e `artifacts/`; eles foram preservados e não foram descartados, resetados, limpos ou stashados.
- `origin/main` está em `ffc7121cd347d6052143201fba688cf44e2b06f9`, coincidente com o SHA observado no briefing. A referência local `main` está em `ace2453fe9323606aae5b8c00df863c8a13fdc2a` e não foi alterada; a reconciliação efetiva da feature usa `origin/main` e está registrada no histórico anterior.
- Worktree principal preservado: `feat/p2-3-public-ssr-fix`, HEAD `6b53d3b05130ac23b2e9b3290fb84a8f52bcb2ad`, com as alterações locais anotadas na orientação. Nenhum arquivo/branch do worktree principal foi tocado.
- Worktrees registrados: o principal acima e este worktree da feature. Não houve `reset`, `clean`, rebase destrutivo, descarte, `supabase link`, apply remoto, deploy, merge em `main` ou push.
- O commit que contém esta atualização documental será o próximo commit da branch; o SHA corrente pós-commit e o novo contador `ahead` são capturados no retorno final desta etapa, porque um commit não pode armazenar no próprio conteúdo o hash que ele mesmo produz.

## Reconciliação da main/Lovable

Foram revisados os commits `2fac709...ffc7121` e as superfícies solicitadas: `src/lib/services-catalog.ts`, `src/routes/services.tsx`, `src/lib/flags.ts`, `src/components/StageBanner.tsx`, `vite.config.ts`, `src/lib/instruments/display.ts`, homepage, cadastro de SST e mensagens/validações. Alterações de catálogo e banner foram tratadas como copy/estado de produto, não como permissão.

- Flags permanecem independentes e fail-closed; RLS, RPC, migrations e autorização server-side não foram relaxados.
- O estágio ausente/inválido resolve para `demo_sintetica`; `piloto` sem flags não mostra `PILOTO OFICIAL` e os testes cobrem o estado padrão e piloto sem flags. O estágio técnico não substitui gates.
- `CURRENT_AUTHORIZATION` continua `null`; `resolvePublicAvailability` permanece `interest_only`. Nenhum revisor, licença, consentimento, aprovação, capacidade, hash ou registro de governança foi criado.
- O review LOW sobre a combinação “estágio default + flag operacional independente” permanece documentado: corrigir o rótulo/mensagem alteraria o que o visitante vê em uma configuração mista e não é necessário para os findings HIGH/MEDIUM desta passada. O comportamento obrigatório de default e piloto sem flags continua coberto sem liberar qualquer operação.

## Catálogo, elegibilidade e tratamento comercial

`/services` é a única proposta premium B2B: **Jornada de Prontidão e Governança NR-1**. A1 — **Compreender** é a entrada recomendada; A2 — **Preparar** só avança após A1 ou evidência equivalente validada em qualificação assistida; A3 — **Comprovar** é complemento opcional para procurement, jurídico e compliance.

- Valores derivados exclusivamente de `src/lib/services-catalog.ts`: A1 `R$ 9.900`, A2 `R$ 19.900`, A3 `R$ 7.900`, sempre como referência “a partir” e sujeitos à confirmação de escopo.
- As somas indicativas `R$ 29.800` e `R$ 37.700` são calculadas dos cents do catálogo; não são preço fechado, desconto, promoção, economia ou média de mercado.
- A1/A2 mantêm limite de referência de 200 colaboradores. Acima disso, o formulário registra interesse, mas não presume aplicação automática do valor ou do limite.
- B1–B4 continuam `gated_no_public_offer`: sem moeda, duração comercial, “sob proposta”, prazo contratual, link de proposta ou CTA de contratação. Cada view publica gates, pré-requisitos, limitações e `Demonstração somente com dados sintéticos; não inserir dados reais de trabalhadores.`
- Não foram inventados checkout, billing, agenda, proposta automática, SLA, disponibilidade, certificação, depoimento, cliente ou resultado garantido.
- Faltam `GO_FOR_COLLECTION` atual, licença/revisão com escopo e hash verificáveis, snapshot de capacidade e gates de campanha/risco/documentos. B1–B4 e a disponibilidade pública permanecem bloqueados.

### `/pricing`, canonical e links

A alternativa escolhida foi redirect SSR HTTP 308 para `/services#investimento`, preservando somente `utm_source`, `utm_medium` e `utm_campaign` válidos. Navegação client-side foi rejeitada porque permitiria HTML comercial concorrente antes do JavaScript; manter a grade ilustrativa foi rejeitado porque continuaria expondo planos, limites e mensalidades de billing inativo. A decisão é sustentada por `src/lib/saas/plans.ts` (domínio interno, billing inativo), pela rota sem import de `PLANS`/`WaitlistForm` e pelos testes de status, filtragem de `plan`/token/e-mail e destino.

Canonical/`og:url` de `/services` usam `https://nr1-ia.lovable.app/services`; `public/sitemap.xml` contém somente `/`, `/services`, `/como-funciona`, `/privacy` e `/terms`, sem `/pricing`, query, hash, auth ou API. O CTA comercial aponta ao fluxo funcional existente em `#contato`.

## Claims, privacidade, fonte oficial e benchmarks

`docs/governance/COMMERCIAL_CLAIMS_MATRIX.md` é a matriz durável. A copy final não promete conformidade, auditoria, anonimato absoluto, ROI, ausência de compartilhamento, multa/deadline, ISO 45003, Guia MTE 2026, licença/aprovação científica, credencial profissional, RAG ou resultado garantido. Privacy/Terms permanecem preliminares e sujeitos à revisão jurídica/DPO, descrevem provedores sem promessa jurídica absoluta e não afirmam licença COPSOQ aprovada.

A referência oficial usada para limitar redação regulatória é a [NR-1 vigente no Ministério do Trabalho e Emprego](https://www.gov.br/trabalho-e-emprego/pt-br/acesso-a-informacao/participacao-social/conselhos-e-orgaos-colegiados/comissao-tripartite-paritaria-permanente/normas-regulamentadoras/normas-regulamentadoras-vigentes/nr-1). Não há snapshot versionado dessa página no repositório; nenhuma orientação foi convertida em promessa normativa.

Os únicos benchmarks são exemplos de posicionamento, não média de mercado auditada e não diretamente comparáveis a A1–A3: [NEXA NR-1](https://nexanr1.com.br/precos/) e [DNF Ocupacional](https://e.dnfocupacional.com.br/diagnostico-nr1/). Nenhum texto foi copiado e nenhum benchmark é origem de preço da página comercial.

## Instrumentos e limitação metodológica

`src/lib/instruments/display.ts` separa no view-model e no DOM:

1. especificação nominal do manifesto versionado;
2. formulário que o ciclo realmente renderiza;
3. amostra sintética de 16 itens usada no caminho demo/teste.

A versão brasileira canônica deriva de `src/lib/instruments/copsoq2-br-short.ts`: 40 itens, 23 dimensões, versão `1.0.0`, status `in_review`, `LICENSE_STATUS=GOVERNANCE_PENDING`, uso `synthetic_only` e source-lock SHA `6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97`. O manifesto, scoring, versão, licença e status científico não foram alterados. A amostra de 16 itens vem de `src/lib/instruments/demo-instrument.ts`; SRQ-20 permanece separado e versionado.

Não há fonte metodológica versionada para duração de preenchimento nas versões sem manifesto governado; por isso durações heurísticas foram removidas. Opções sem manifesto mostram a limitação e não apresentam dados nominais como instrumento operacional disponível. A coleta real continua bloqueada por `production_approved`, flags e gates científicos/operacionais.

## Segurança de instalação, build e E2E

- O gerenciador adotado pelo CI/repositório é npm. `package.json`, `package-lock.json` e `bun.lock` foram reconciliados pelos gerenciadores, sem edição manual da árvore. `@lovable.dev/vite-tanstack-config` está em `2.26.5`, React Start em `1.168.60` e o plugin TanStack Router permanece fixado em `1.168.42`, compatível com o Start instalado. O Bun avisou apenas que não suporta `overrides` aninhado; a árvore npm é a fonte do CI.
- Build sem endpoint/chave explícitos falha fechado; não existe fallback para `taoxjkinvloceuoqewci.supabase.co`. `build:e2e` e o preview validado usam somente `http://127.0.0.1:54321` e chave sintética.
- `with-local-e2e-env.mjs`, `playwright.config.ts`, `e2e/fixtures.ts` e `e2e-preview-server.mjs` recusam URL externa, service-role, gateway, token de acesso e chave não sintética antes do preview/request. Guards cobrem navegação de página, `APIRequestContext` e `fetch` SSR.
- O E2E comercial aborta antes de qualquer request se o endpoint não for loopback/CI permitido. Usa backend HTTP em memória, retries `0`, dados `.test` sintéticos e bloqueia Supabase/gateway/produção. Não houve coleta real, billing, promoção científica ou ativação de piloto.
- A rota local e a Edge Function local do chat respondem 410 sem gateway/persistência. O estado da Edge Function previamente publicada **não foi consultado nem alterado**; o tombstone local não é tratado como aposentadoria remota. O release permanece bloqueado quanto a qualquer claim de aposentadoria publicada.

## Arquivos/superfícies alterados na implementação

A reconciliação completa pode ser conferida por `git diff --name-status origin/main...HEAD`. Os caminhos alterados incluem:

- **Aplicação/catálogo:** `src/lib/services-catalog.ts`, `src/lib/services-catalog.test.ts`, `src/lib/commercial-authorization.ts`, `src/lib/commercial-availability.ts`, `src/lib/commercial-availability.test.ts`, `src/lib/campaign-attribution.ts`, `src/lib/campaign-attribution.test.ts`, `src/lib/lead-form.ts`, `src/lib/lead-form.test.ts`, `src/lib/seo.ts`, `src/lib/seo.test.ts`, `src/lib/saas/proposals.ts`, `src/components/WaitlistForm.tsx`, `src/components/StageBanner.tsx`, `src/components/StageBanner.test.tsx`, `src/routes/services.tsx`, `src/routes/pricing.tsx`, `src/routes/index.tsx`, `src/routes/como-funciona.tsx`, `src/routes/privacy.tsx`, `src/routes/terms.tsx`, `src/routes/login.tsx`, `src/routes/signup.index.tsx`, `src/routes/signup.collaborator.tsx`, `src/routes/signup.sst.tsx`, `src/routes/__root.tsx`, `src/routes/_authenticated.company.tsx`, `src/routes/_authenticated.cycles.tsx`.
- **Instrumentos/chat:** `src/lib/instruments/display.ts`, `src/lib/instruments/display.test.ts`, `src/routes/api/public/estrategia-chat.ts`, `src/routes/api/public/estrategia-chat.handlers.test.ts`, `supabase/functions/estrategia-chat/index.ts`, `supabase/functions/estrategia-chat/handler.test.ts`, `src/components/landing/PublicEstrategIAChat.tsx` (removido do bundle), `src/components/landing/ConversionKit.tsx`, `src/components/landing/HomeDecisionJourney.tsx`, `src/components/landing/useCountdown.tsx`, `scripts/check-public-chat-retired.mjs`.
- **E2E/CI/scanners:** `e2e/fixtures.ts`, `e2e/a11y-commercial.spec.ts`, `e2e/commercial-global-teardown.mjs`, `e2e/smoke.spec.ts`, `e2e/services-commercial.spec.ts`, `playwright.config.ts`, `.github/workflows/ci.yml`, `scripts/check-e2e-network-safety.mjs`, `scripts/with-local-e2e-env.mjs`, `scripts/e2e-local-backend.mjs`, `scripts/e2e-preview-server.mjs`, `scripts/commercial-e2e-reporter.mjs`, `scripts/check-commercial-e2e-report.mjs`, `scripts/check-public-commercial-claims.mjs`, `scripts/commercial-claims-scanner.test.mjs`, `scripts/check-commercial-source-of-truth.mjs`, `scripts/check-commercial-availability.mjs`, `scripts/check-commercial-network-safety.mjs`, `scripts/release-check.mjs`.
- **Instalação/SEO/documentação:** `package.json`, `package-lock.json`, `bun.lock`, `public/sitemap.xml`, `docs/governance/COMMERCIAL_CLAIMS_MATRIX.md`, `docs/MATRIZ_PROMOCAO.md`, `docs/MVP_GTM.md`, `docs/ORC2_PUBLIC_SMOKE_CHECKLIST.md`, `docs/PILOTO_DESBLOQUEIO.md`, `docs/PLANO_FECHAMENTO_OPERACIONAL.md`, `docs/comercial/01-diagnostico-prontidao.md`, `docs/comercial/02-sprint-governanca.md`, `docs/comercial/propostas/ISG-diagnostico-prontidao.md`, `.agents/tasks/services-commercial-journey/report.md`, `.agents/tasks/services-commercial-journey/setup-note.md`.

## Comandos exatos e resultados

Todos os comandos de aplicação abaixo foram executados no worktree efetivo. Nenhum endpoint remoto foi usado.

### Estado/base

- `git -C "...\.worktrees\services-commercial-journey" status --porcelain=v2 --branch`: PASS; `feat/services-commercial-journey`, snapshot `1c6b42fe...`, `ahead 8 / behind 0`; somente artefatos não rastreados preservados.
- `git -C "...\.worktrees\services-commercial-journey" rev-parse main`: `ace2453fe9323606aae5b8c00df863c8a13fdc2a`; `git rev-parse origin/main`: `ffc7121cd347d6052143201fba688cf44e2b06f9`.
- `git -C "...\.worktrees\services-commercial-journey" worktree list`: PASS; principal e feature preservados.
- `git diff --check`: PASS.

### Instalação, scanners e aplicação

- `npm install --package-lock-only --ignore-scripts --no-audit --no-fund`: PASS.
- `bun install --lockfile-only --no-progress`: PASS, com aviso não bloqueante sobre `overrides` aninhado não suportado pelo Bun.
- `npm.cmd ci --ignore-scripts --no-audit --no-fund`: PASS; instalação limpa, 744 pacotes e avisos deprecados já presentes. A chamada equivalente `npm ci` pelo wrapper PowerShell terminou sem diagnóstico com exit `-1`; a execução direta `npm.cmd` é a confirmação reproduzível no Windows.
- `npm.cmd run check:commercial`: PASS (claims, source-of-truth, disponibilidade nula, chat local 410 e rede).
- `npm.cmd run typecheck`: PASS.
- `npx.cmd vitest run src/lib/commercial-availability.test.ts src/components/StageBanner.test.tsx src/lib/instruments/display.test.ts src/lib/services-catalog.test.ts src/lib/flags.test.ts --pool=forks --maxWorkers=1`: PASS, 5 arquivos/57 testes.
- `npm.cmd test`: PASS, 36 arquivos/400 testes.
- `node scripts/with-local-e2e-env.mjs npm run build`: PASS; build explícito local/sintético.
- `npm.cmd run build:e2e`: PASS; build concluído em 1m41s no último run, com apenas warnings existentes de rota de teste/Nitro.
- `CI=true npm.cmd run test:e2e:commercial`: PASS, 45/45 testes em 37s, 15 por projeto desktop/tablet/mobile, retries `0`, viewports 1280×900/768×900/390×844.
- `node scripts/check-commercial-e2e-report.mjs`: PASS; `artifacts/commercial-e2e-report.json`, `totalTests=45`, `failedTests=0`, `skippedTests=0`, backend `http://127.0.0.1:54321`, `networkGuard=loopback-only`.
- `node --check` nos seis scripts de guard/reporter E2E: PASS.
- `npx eslint` no escopo comercial/CI: PASS sem erros, somente warning não bloqueante de Fast Refresh em `StageBanner.tsx`.
- `npm.cmd run lint`: FAIL de baseline amplo, `3.339 problems (3.298 errors, 41 warnings)` no HEAD; o snapshot `origin/main` tinha `3.381 problems (3.339 errors, 42 warnings)`, portanto não houve aumento no escopo total, mas o gate permanece vermelho.
- `npm.cmd audit --omit=dev --package-lock-only --json`: FAIL nos dois locks, 9 vulnerabilidades (`8 low`, `1 high`), incluindo `source-map-js` high; advisories não mudaram contra `origin/main`. Não foi executado `npm audit fix` nem fabricada exceção.
- `npm.cmd run release:check`: FAIL deliberado/bloqueado em `15/17`: checks comerciais, typecheck, unit tests, E2E, receipt, build e invariantes passaram; lint falhou com `ENOBUFS` no reporter do gate e audit falhou. A decisão é manter a branch não-shippable até uma revisão separada de baseline/dependências ou exceção formal aprovada por owner identificado; nenhuma exceção foi inventada.

### Banco local, pgTAP e smokes

A CLI foi usada de forma efêmera via `npx --yes supabase@2.115.0`; `npx supabase status` informou `Not linked` e endpoints loopback. Docker local estava disponível (`Docker 29.6.2`). Não houve `supabase link`.

- `npx --yes supabase@2.115.0 db reset --local`: PASS; migrations e `supabase/seed.sql` aplicados somente ao container local.
- `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/run-pgtap.ps1`: PASS; 35 arquivos, `plan=849`, `ran=849`, `not_ok=0`, `err=0`.
- `node scripts/smoke-wave-a.mjs` com `SUPABASE_URL=http://127.0.0.1:54321` e chave anônima local: PASS, `pass=28 fail=0`.
- `node scripts/smoke-ai-rate-limit-concurrency.mjs` com `SUPABASE_URL=http://127.0.0.1:54321`: PASS, `pass=7 fail=0`.
- `node scripts/smoke-gro-actions-journey.mjs` com `SUPABASE_URL=http://127.0.0.1:54321`: PASS, `pass=53 fail=0`.
- `scripts/smoke-copsoq-track-s.mjs`: NÃO EXECUTADO; exige deliberadamente uma referência remota (`EXPECTED_REF=fvpsqsoscxcorrtjbode`) e a política desta entrega proíbe endpoint remoto.
- `pwsh -NoProfile -File scripts/run-pgtap.ps1`: NÃO DISPONÍVEL no Windows; o mesmo runner foi executado com `powershell` e passou.

### Remoto/chat

- `supabase --version` como binário global: indisponível; a CLI efêmera acima foi suficiente para o banco local.
- Não foram executados `supabase link`, `supabase functions list`, deploy, rollback, apply remoto ou qualquer operação de produção. O estado remoto de `estrategia-chat` permanece não verificado; a aposentadoria publicada continua bloqueada.

## Remediação dos findings do review

1. **Release gate red (MEDIUM):** não há owner/aprovação para uma exceção e não é seguro mascarar lint/audit ou reduzir o gate. O resultado continua explicitamente `15/17` e não-shippable. Falta a decisão separada de manutenção/release para baseline ESLint e vulnerabilidades do lock.
2. **Banco/smokes (MEDIUM):** resolvido para esta revisão com receipt local verificável: reset loopback, pgTAP `849/849`, smoke API `28/28`, rate-limit `7/7` e jornada GRO `53/53`. O CI receipt desta revisão continua pendente porque não foi executado um run externo; nenhum remoto foi usado.
3. **Chat público remoto (MEDIUM):** mantido corretamente bloqueado. O local 410 prova somente o comportamento desta árvore; não há claim de aposentadoria remota e falta status/retirement operation autorizada fora desta PR.
4. **Stage/banner (LOW):** o default e piloto sem flags têm regressões; a combinação default+flag continua separada e registrada como decisão de produto pendente, sem alterar o que usuários veem nesta passada.
5. **Relatório stale (LOW):** o snapshot foi atualizado para HEAD `1c6b42fe...`, ahead `8/0`, e a transição do commit documental final será registrada no retorno da etapa.

## Bloqueios externos e limitações de evidência humana

1. **Release — owner: manutenção/release.** `npm run release:check` permanece `15/17`; `npm run lint` tem baseline amplo e `npm audit --omit=dev` reporta 9 vulnerabilidades, incluindo uma high. Falta limpeza/revisão separada ou exceção formal aprovada. Esta branch não é release-ready.
2. **CI receipt — owner: CI/release.** Os checks de banco e smokes passaram localmente/efemeramente, mas não há run CI externo nem artefato assinado por este SHA. O receipt local é a evidência permitida nesta etapa; a promoção de release aguarda CI.
3. **Edge Function pública — owner: infraestrutura autorizado.** Falta verificar o estado remoto da função antiga. O tombstone local não altera endpoint publicado.
4. **B1–B4/governança — owner: governança científica/operacional.** Faltam `GO_FOR_COLLECTION` atual, manifesto autorizado e hash verificável, licença com escopo, revisão científica/responsáveis, snapshot de capacidade e autorização de campanha. Os receipts/autorização existentes pertencem a outros SHAs/janelas e não foram reutilizados.
5. **Jurídico/DPO/metodologia.** Permanecem pendentes revisão jurídica da copy, snapshot oficial regulatório versionado e validação de licenciamento/status científico. Nenhuma declaração humana foi fabricada.

## Commit e entrega

- Commits de implementação preservados: `12672f6` (consolidação), `b8f8f6b` e `ff5fb1d` (remediações), `1c6b42f` (evidência documental).
- A atualização deste relatório será commitada com mensagem convencional e corpo contendo os resultados locais acima. Não haverá merge, push ou PR nesta etapa; o caller é responsável pela PR.
- SHA atual da branch, após o commit desta atualização, e o `status --porcelain=v2 --branch` final são fornecidos na mensagem final desta etapa.
