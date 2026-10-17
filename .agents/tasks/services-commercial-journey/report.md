# Relatório — services-commercial-journey

## Estado Git, base e preservação

- Worktree efetivo: `C:\Users\FIB2030\Downloads\nr1-olga-minhfelicidade-main\nr1-olga-minhfelicidade-main\.worktrees\services-commercial-journey`.
- Branch: `feat/services-commercial-journey`.
- Estado registrado antes desta remediação: HEAD `80efdff83b6666c35f696503860d0a1016c7ecb1` (`docs: clarify final git state`), com os quatro commits de trabalho existentes (`5c23ced`, `12672f6`, `64559cd`, `80efdff`) e artefatos de design/revisão, resultados e diagnósticos não rastreados preservados.
- `origin/main` foi confirmado em `ffc7121cd347d6052143201fba688cf44e2b06f9`, o SHA observado no briefing. A referência local `main` permaneceu em `ace2453fe9323606aae5b8c00df863c8a13fdc2a` e não foi alterada. A feature foi reconciliada com `git merge --no-ff origin/main -m "chore: reconcile feature with main"`; conflitos foram resolvidos manualmente, sem reset, clean, rebase destrutivo, stash ou descarte do worktree original.
- O repositório principal continua em `feat/p2-3-public-ssr-fix`, HEAD `6b53d3b05130ac23b2e9b3290fb84a8f52bcb2ad`, com as alterações locais registradas na orientação e não tocadas. O worktree original e suas branches não foram modificados.
- Após a remediação dos findings, o commit de implementação é `ff5fb1d8f70683e15ffbc64f6e62361e499b4140` (`fix: remediate commercial review findings`), com o commit anterior `b8f8f6ba084b54c901fad8ae0842a40f12f1751e` preservado. A branch está `ahead 7, behind 0` de `origin/main`; o SHA final após o commit documental deste relatório é obtido por `git -C "C:\Users\FIB2030\Downloads\nr1-olga-minhfelicidade-main\nr1-olga-minhfelicidade-main\.worktrees\services-commercial-journey" rev-parse HEAD`.

## Reconciliação da main/Lovable

Foram revisados os commits do intervalo `2fac709...ffc7121` e as superfícies que entraram em conflito: `src/lib/services-catalog.ts`, `src/routes/services.tsx`, `src/lib/flags.ts`, `src/components/StageBanner.tsx`, `vite.config.ts`, `src/lib/instruments/display.ts`, `src/routes/index.tsx`, o cadastro de SST, consumidores autenticados e mensagens/validações. O conteúdo da main que promovia `PILOTO OFICIAL NR-1`, planos SaaS públicos, B1–B4 como disponíveis ou especificações nominais sem manifesto não foi tratado como permissão.

- Flags continuam independentes e fail-closed; RLS, RPC, migrations e autorização server-side não foram relaxados.
- `VITE_PRODUCT_STAGE` ausente continua em `demo_sintetica`; `piloto` sem flags mostra `PILOTO CONTROLADO` e uma mensagem que declara gates de campanha, risco, documentos, licença e revisão fechados. Não há “PILOTO OFICIAL”.
- `CURRENT_AUTHORIZATION` continua `null` e `resolvePublicAvailability` agora retorna sempre `interest_only`; nenhum registro autoatestado pode liberar a publicação. Um verificador futuro terá de ler e hashear artefatos reais e derivar o SHA do objeto Git servido. Nenhum registro real, revisor, licença, consentimento, aprovação, capacidade ou hash de governança foi criado.
- Os caminhos autenticados que receberam código da main foram mantidos quando compatíveis, mas o consumidor de instrumentos foi adaptado para exibir a contagem nominal somente como nominal e a contagem efetivamente renderizada separadamente. Componentes públicos de planos que não são alcançados pela landing canônica não são importados por `/` ou `/services`; o scanner de source-of-truth impede `PLANS` em rotas públicas.

## Catálogo e tratamento comercial

`/services` é a única proposta premium B2B: **Jornada de Prontidão e Governança NR-1**. A1 — **Compreender** é o primeiro passo recomendado; A2 — **Preparar** só avança após A1 ou evidência equivalente validada em qualificação assistida; A3 — **Comprovar** é complemento opcional para procurement, jurídico e compliance.

- Valores derivados exclusivamente de `src/lib/services-catalog.ts`: A1 `R$ 9.900`, A2 `R$ 19.900`, A3 `R$ 7.900`, sempre “a partir” e sujeitos à confirmação de escopo.
- As somas indicativas `R$ 29.800` e `R$ 37.700` são calculadas dos cents do catálogo; não são preço fechado, desconto, promoção, economia ou média de mercado.
- A1/A2 mantêm limite de referência de 200 colaboradores. Acima disso, o formulário registra interesse, mas não presume aplicação automática do limite ou do valor.
- B1–B4 continuam `gated_no_public_offer`: sem moeda, duração comercial, “sob proposta”, prazo contratual, link de proposta ou CTA de contratação. Cada card publica gate, pré-requisitos, limitações e `Demonstração somente com dados sintéticos; não inserir dados reais de trabalhadores.`
- Não foram inventados checkout, billing, agenda, proposta automática, SLA, disponibilidade, certificação, depoimento, cliente ou resultado garantido.

### `/pricing`

A alternativa escolhida foi redirect SSR HTTP 308 para `/services#investimento`, preservando somente `utm_source`, `utm_medium` e `utm_campaign` válidos. Navegação client-side foi rejeitada porque permitiria HTML concorrente antes do JavaScript; manter a grade ilustrativa foi rejeitado porque ainda publicaria planos, limites e mensalidades não contratáveis. A decisão é sustentada por `src/lib/saas/plans.ts`, que permanece domínio interno com billing inativo, e pelos testes HTTP/E2E de status 308, filtragem de `plan`/token/e-mail e destino canônico.

Canonical/`og:url` de `/services` usam `https://nr1-ia.lovable.app/services`; `public/sitemap.xml` contém `/`, `/services`, `/como-funciona`, `/privacy` e `/terms`, sem `/pricing`, query, hash, auth ou API.

## Claims, privacidade e fonte oficial

A matriz durável é `docs/governance/COMMERCIAL_CLAIMS_MATRIX.md`. A copy final não promete conformidade, auditoria, anonimato absoluto, ROI, ausência de compartilhamento, multa/deadline, ISO 45003, Guia MTE 2026, licença/aprovação científica, credencial profissional, RAG ou resultado garantido. Privacy/Terms permanecem preliminares e sujeitos a revisão jurídica/DPO, descrevem provedores sem promessa jurídica absoluta e não afirmam licença COPSOQ aprovada.

A referência oficial regulatória usada como limite de redação é a [NR-1 vigente no Ministério do Trabalho e Emprego](https://www.gov.br/trabalho-e-emprego/pt-br/acesso-a-informacao/participacao-social/conselhos-e-orgaos-colegiados/comissao-tripartite-paritaria-permanente/normas-regulamentadoras/normas-regulamentadoras-vigentes/nr-1). Ela não foi convertida em promessa normativa e não há snapshot versionado no repositório; a validação jurídica/regulatória humana continua pendente.

Os únicos benchmarks são exemplos de posicionamento, não média de mercado auditada e não diretamente comparáveis a A1–A3: [NEXA NR-1](https://nexanr1.com.br/precos/) e [DNF Ocupacional](https://e.dnfocupacional.com.br/diagnostico-nr1/). Nenhum texto foi copiado e nenhum link é origem de preço da página comercial.

## Instrumentos e limitação metodológica

`src/lib/instruments/display.ts` separa no view-model e no DOM:

1. especificação nominal do manifesto versionado;
2. formulário que o ciclo realmente renderiza;
3. amostra sintética de 16 itens do caminho demo/teste.

A versão brasileira canônica é derivada de `src/lib/instruments/copsoq2-br-short.ts`: 40 itens, 23 dimensões, versão `1.0.0`, status `in_review`, `LICENSE_STATUS=GOVERNANCE_PENDING`, uso `synthetic_only` e source-lock SHA `6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97`. O manifesto, scoring, versão, licença e status não foram alterados. A amostra de 16 itens vem de `src/lib/instruments/demo-instrument.ts`; SRQ-20 permanece separado e versionado.

Não há fonte metodológica versionada para duração de preenchimento nas versões sem manifesto governado; por isso durações heurísticas foram removidas. Opções sem manifesto mostram a limitação e não apresentam dados nominais como instrumento operacional. A coleta real continua bloqueada por `production_approved`, flags e gates científicos/operacionais.

## Segurança de instalação, build e E2E

- O gerenciador adotado pelo CI/repositório é npm. `package.json`, `package-lock.json` e `bun.lock` foram regenerados pelo gerenciador correspondente; `@lovable.dev/vite-tanstack-config` está em `2.26.5`, React Start em `1.168.60` e o plugin TanStack Router permanece fixado em `1.168.42`, compatível com o Start instalado. O Bun avisou apenas que não suporta `overrides` aninhado; a árvore npm é a fonte usada pelo CI.
- Build normal sem endpoint/chave explícitos agora falha fechado; não existe fallback do projeto Supabase histórico. `build:e2e` e o build validado usam somente `http://127.0.0.1:54321` e `e2e-local-publishable-key`.
- `with-local-e2e-env.mjs`, `playwright.config.ts`, `e2e/fixtures.ts` e `e2e-preview-server.mjs` rejeitam URL externa, service-role, gateway, token de acesso e chave não sintética antes do preview/request. Guards cobrem navegação de página, `APIRequestContext` e `fetch` SSR. O backend aceita apenas a RPC de lead, em memória, com chave sintética, e rejeita conteúdo de trabalhador.
- O E2E comercial nunca usa `supabase link`, apply remoto, deploy, coleta real, billing, promoção científica ou ativação de piloto. O estado remoto da Edge Function antiga não foi consultado nem declarado alterado; o tombstone local 410 não é prova de publicação remota.
- O reporter deixou de declarar projetos por constante: registrou os projetos/testes observados. O checker rejeita execução parcial, duplicada, skipped, stale ou sem contagens correspondentes.

## Arquivos/superfícies alterados

Implementação comercial e gates: `src/lib/services-catalog.ts`, `src/lib/services-catalog.test.ts`, `src/lib/commercial-authorization.ts`, `src/lib/commercial-availability.ts`, `src/lib/commercial-availability.test.ts`, `src/lib/campaign-attribution.ts`, `src/lib/lead-form.ts`, `src/lib/seo.ts`, `src/components/WaitlistForm.tsx`, `src/components/StageBanner.tsx`, `src/components/StageBanner.test.tsx`, `src/routes/services.tsx`, `src/routes/pricing.tsx`, `src/routes/index.tsx`, `src/routes/como-funciona.tsx`, `src/routes/privacy.tsx`, `src/routes/terms.tsx`, cadastros públicos e `src/routes/_authenticated.cycles.tsx`.

Instrumentos e chat: `src/lib/instruments/display.ts`, `src/lib/instruments/display.test.ts`, `src/routes/api/public/estrategia-chat.ts`, `src/routes/api/public/estrategia-chat.handlers.test.ts`, `supabase/functions/estrategia-chat/index.ts`, `e2e/a11y-commercial.spec.ts`, `src/components/landing/PublicEstrategIAChat.tsx` (removido do bundle), `scripts/check-public-chat-retired.mjs`.

E2E/CI/scanners: `e2e/fixtures.ts`, `e2e/global-setup.ts`, `e2e/commercial-global-teardown.mjs`, `e2e/smoke.spec.ts`, `e2e/services-commercial.spec.ts`, `playwright.config.ts`, `scripts/check-e2e-network-safety.mjs`, `scripts/with-local-e2e-env.mjs`, `scripts/e2e-local-backend.mjs`, `scripts/e2e-preview-server.mjs`, `scripts/commercial-e2e-reporter.mjs`, `scripts/check-commercial-e2e-report.mjs`, `scripts/check-public-commercial-claims.mjs`, `scripts/check-commercial-source-of-truth.mjs`, `scripts/check-commercial-availability.mjs`, `scripts/check-commercial-network-safety.mjs`, `scripts/check-public-chat-retired.mjs`, `scripts/release-check.mjs`, `.github/workflows/ci.yml`.

Instalação/SEO/documentação e reconciliação: `package.json`, `package-lock.json`, `bun.lock`, `public/sitemap.xml`, `docs/governance/COMMERCIAL_CLAIMS_MATRIX.md`, documentos `docs/comercial/*` classificados, `AGENTS.md` e os arquivos autenticados/migrations/diagnósticos que entraram da main foram preservados na reconciliação.

## Comandos exatos e resultados

Todos os comandos de aplicação abaixo foram executados no worktree efetivo. Nenhum banco remoto foi usado.

### Git/base

- `git -C "...\.worktrees\services-commercial-journey" status --porcelain=v2 --branch`, `log -1`, `worktree list`, `rev-parse main` e `show origin/main`: PASS; branch `feat/services-commercial-journey`, HEAD pré-remediação `80efdff`, local `main=ace2453`, `origin/main=ffc7121`.
- `git -C "...\.worktrees\services-commercial-journey" merge --no-ff origin/main -m "chore: reconcile feature with main"`: reconciliação não destrutiva; conflitos manuais resolvidos nas superfícies listadas acima.
- `git diff --check`: PASS.
- `node --check scripts/check-e2e-network-safety.mjs; node --check scripts/with-local-e2e-env.mjs; node --check scripts/e2e-local-backend.mjs; node --check scripts/e2e-preview-server.mjs; node --check scripts/commercial-e2e-reporter.mjs; node --check scripts/check-commercial-e2e-report.mjs`: PASS.

### Instalação e aplicação

- `npm install --package-lock-only --ignore-scripts --no-audit --no-fund`: PASS.
- `bun install --lockfile-only --no-progress`: PASS com aviso não bloqueante sobre `overrides` aninhado não suportado pelo Bun; lock salvo com 941 pacotes e versão `@lovable...2.26.5`.
- `npm ci --ignore-scripts --no-audit --no-fund`: PASS; instalação limpa com 744 pacotes e avisos deprecados de dependências já presentes.
- `npm run check:commercial`: PASS (claims, source-of-truth, availability nula, chat 410 e rede).
- `npm run typecheck`: PASS.
- `npx vitest run src/lib/commercial-availability.test.ts src/components/StageBanner.test.tsx src/lib/instruments/display.test.ts src/lib/services-catalog.test.ts src/lib/flags.test.ts --pool=forks --maxWorkers=1`: PASS, 5 arquivos/59 testes.
- `npm run test`: PASS, 36 arquivos/402 testes.
- `node scripts/with-local-e2e-env.mjs npm run build`: PASS; build de produção executado com configuração explícita local/sintética.
- `npm run build:e2e`: PASS.
- `npm run test:e2e:commercial` com `CI=true`: PASS, 45 testes (15 por projeto desktop/tablet/mobile), retries `0`, viewport mobile 390×844/tablet 768×900/desktop 1280×900; a execução paralela anterior teve 44/45 por timeout flakey no cadastro desktop, a reexecução isolada passou 2/2 e o run serial final passou 45/45.
- `node scripts/check-commercial-e2e-report.mjs`: PASS; relatório observado em `artifacts/commercial-e2e-report.json`, `totalTests=45`, `failedTests=0`, `skippedTests=0`, backend `http://127.0.0.1:54321`, `networkGuard=loopback-only`.
- Harness manual do backend com fixture válida e payload alterado: PASS, válida `200`, alterada `422`, status `acceptedCount=1`, `rejectedCount=1`, código `synthetic_fixture_required`; nenhum banco foi usado.
- `npx eslint` no escopo comercial/CI: PASS com um warning não bloqueante de Fast Refresh em `src/components/StageBanner.tsx`; nenhum erro no escopo alterado.
- `npm run lint`: FAIL preexistente/baseline amplo, `3.339 problems (3.298 errors, 41 warnings)` no HEAD. O conjunto inclui arquivos herdados da main e arquivos fora do escopo comercial; a comparação descartável com `origin/main` (`3.381 problems: 3.339 errors, 42 warnings`) prova que o total não aumentou. Não foi mascarado nem corrigido com refatoração não relacionada.
- `npm audit --omit=dev --package-lock-only --json`: FAIL nos dois locks, 9 vulnerabilidades (`8 low`, `1 high`) e todos os 9 advisories `unchanged` contra `origin/main`; `source-map-js` tem advisory high, `dompurify` tem correção sugerida e KaTeX não tem correção disponível na árvore atual. Não foi executado `npm audit fix` nem adicionada dependência.
- `npm run release:check`: FAIL bloqueado em `15/17`: todos os checks comerciais, typecheck, unit tests, E2E, relatório, build e invariantes passaram; lint retornou `ENOBUFS` no reporter por causa do baseline de saída e audit falhou pelas 9 vulnerabilidades. A contagem exata do lint está registrada no comando direto acima.

### Banco/pgTAP/smokes

- `supabase --version`: NÃO EXECUTÁVEL (`supabase` não está instalado, exit 1); `docker --version`: PASS (`29.6.2`). Sem a CLI, `supabase status`, `supabase db reset --local`, pgTAP e smokes locais não foram executados. Não houve `supabase link`, apply remoto, deploy, publicação, coleta real ou acesso ao Supabase persistente.

## Remediação dos findings da revisão

- **Autorização:** `resolvePublicAvailability` não tem mais caminho positivo. Mesmo um registro com caminhos, hashes, booleanos e commit fornecidos pelo chamador permanece em `interest_only`; o código documenta que um verificador futuro precisa ler e hashear os artefatos reais e derivar o commit do objeto Git servido. `CURRENT_AUTHORIZATION` continua `null`.
- **Backend E2E:** a RPC em memória aceita somente o contrato `synthetic-lead-v1`, com chaves exatas, e-mail `.test`, organização sintética, headcount/segmento fixos, nota estruturada e `_plan_interest=null`. Identificadores de trabalhador, conteúdo de respostas e campos desconhecidos são rejeitados sem guardar o payload inválido. O endpoint local de status e o teardown global falham o run se alguma rejeição ocorrer.
- **CI:** o job `commercial-e2e` executa `node scripts/check-commercial-e2e-report.mjs` imediatamente após o Playwright; o upload do relatório só ocorre depois dessa validação bem-sucedida.
- **Instrumento:** a descrição do card COPSOQ II-Br usa `effectiveItemCount`/`effectiveDimensionCount` derivados do manifesto, com regressão que compara o texto ao manifesto por ID. Não houve alteração de scoring, versão, hash, licença ou status científico.

A comparação de `/pricing` permanece a decisão registrada acima: redirect SSR 308 foi escolhido em vez de navegação client-side ou grade qualificada, porque elimina o HTML concorrente e não transforma billing inativo em proposta. Benchmarks continuam somente como exemplos de posicionamento, não média auditada nem comparáveis diretamente.

## Prova de não-regressão do baseline

- `npm run lint`: **FAIL**, mas o total observado no HEAD foi `3.298 errors + 41 warnings = 3.339 problems`. O snapshot descartável de `origin/main`, extraído com `git archive -o "$env:TEMP\\nr1-services-commercial-origin.tar" origin/main` e lintado no checkout temporário, teve `3.339 errors + 42 warnings`; portanto erros e total não aumentaram (redução de 41 erros e 1 warning).
- `npx eslint` no escopo comercial/E2E alterado: **PASS sem erros**, com apenas o warning preexistente de Fast Refresh em `src/components/StageBanner.tsx`.
- A comparação por arquivo confirmou que os arquivos tocados nesta remediação têm zero erros. O diff histórico completo da feature ainda contém findings herdados em arquivos de ondas anteriores (`src/routes/_authenticated.company.tsx`, `src/routes/_authenticated.cycles.tsx`, `src/routes/signup.sst.tsx`, `src/routes/login.tsx`, `src/components/landing/HomeDecisionJourney.tsx` e `scripts/e2e-preview-server.mjs`); não foram alvo de limpeza ampla porque a regra desta remediação é corrigir somente falhas introduzidas por ela. Essa é uma limitação adicional que mantém o release vermelho.

### Auditoria do lock contra `origin/main`

`npm audit --omit=dev --package-lock-only --json` retornou exit 1 nos dois locks, com `9` vulnerabilidades (`8 low`, `1 high`) em cada. Não houve delta introduzido pela reconciliação de locks. Tabela gerada comparando pacote, severidade e advisory:

| Pacote | Severidade | Advisory | Estado no HEAD |
|---|---:|---|---|
| `@streamdown/math` | low | `katex`; `rehype-katex`; `remark-math` | unchanged |
| `@streamdown/mermaid` | low | `mermaid` | unchanged |
| `dompurify` | low | GHSA-p98j-92pf-mc4p; GHSA-6688-9rhm-gjv2 | unchanged |
| `katex` | low | GHSA-238p-pmpm-9mq7 | unchanged |
| `mermaid` | low | `katex` | unchanged |
| `micromark-extension-math` | low | `katex` | unchanged |
| `rehype-katex` | low | `katex` | unchanged |
| `remark-math` | low | `micromark-extension-math` | unchanged |
| `source-map-js` | high | GHSA-68fv-2mgg-jv7q | unchanged |

As vulnerabilidades são pré-existentes, inclusive a high de `source-map-js`; `dompurify` tem correção indicada pelo audit, enquanto a cadeia KaTeX não tem correção disponível no lock atual. O owner é manutenção/dependências; é necessária uma PR separada de segurança para avaliar atualizações sem alterar entitlements ou a árvore desta entrega.

## Bloqueios externos (não resolvíveis neste PR)

1. **Gate de release — owner: manutenção/release.** Evidência: `npm run release:check` retornou **15/17**, com `lint` falhando por `ENOBUFS` ao coletar o baseline amplo (o comando direto registrou 3.339 problems) e `npm audit --omit=dev` falhando pelas 9 vulnerabilidades pré-existentes. O que falta: uma decisão/revisão separada para limpar o baseline e tratar dependências; não foi criada exceção aprovada. O gate permanece estrito e **esta PR é somente para revisão, não é shippable/release-ready**.
2. **Banco, pgTAP e smokes — owner: CI/release.** Evidência local: `supabase --version` não foi encontrado (`exit 1`); `docker --version` retornou `29.6.2`, mas sem a CLI não foi possível executar `supabase db reset --local`, pgTAP ou os smokes funcionais. Não foi usado banco remoto. O que falta: execução nos jobs da PR contra Supabase local/efêmero, com recibo verificável por SHA. **CI receipt: pendente**.
3. **Edge Function pública `estrategia-chat` — owner: operador autorizado de infraestrutura.** O estado remoto não foi consultado; o tombstone local 410 não prova aposentadoria em produção. O que falta: status remoto autorizado e qualquer operação futura de deploy/rollback fora desta PR; não afirmar aposentadoria publicada.
4. **B1–B4 e autorização de coleta — owner: governança científica/operacional.** Faltam `GO_FOR_COLLECTION` atual, registros de licença e revisão com escopo e hash verificáveis, snapshot de capacidade e demais gates de campanha/risco/documentos. Nenhum nome de revisor, número de licença, hash, consentimento ou aprovação foi inventado. O que falta: evidência humana atual no fluxo governado; até lá `CURRENT_AUTHORIZATION=null`, B1–B4 permanecem condicionais e a disponibilidade pública continua `interest_only`.

## Limitações de evidência humana restantes

O gate comercial/operacional permanece fechado. Faltam, no fluxo governado compatível com o SHA final, `GO_FOR_COLLECTION` atual, manifesto versionado autorizado e seu hash verificável, licença com escopo, revisão científica e responsáveis identificados, snapshot de capacidade, autorização de campanha e validação documental de custos/capacidade. Os receipts/autorização existentes pertencem a outros SHAs/janelas e não foram reutilizados. Permanecem pendentes revisão jurídica/DPO, snapshot oficial regulatório, licenciamento científico, verificação humana do estado remoto da Edge Function e decisão de segurança para as vulnerabilidades do lock.

Nenhuma PR foi aberta nesta etapa: a instrução do subagente determina que a PR seja criada por etapa posterior/caller. Não houve merge para `main` nem push.

## Commit

- HEAD pré-remediação: `80efdff83b6666c35f696503860d0a1016c7ecb1`.
- Commit de implementação da base: `b8f8f6ba084b54c901fad8ae0842a40f12f1751e` — `fix: remediate commercial journey review`.
- Commit de remediação dos findings: `ff5fb1d8f70683e15ffbc64f6e62361e499b4140` — `fix: remediate commercial review findings`.
- Este relatório recebe um commit documental separado; o SHA final entregue é o resultado de `git rev-parse HEAD` após esse commit. Não houve merge para `main` nem push.
