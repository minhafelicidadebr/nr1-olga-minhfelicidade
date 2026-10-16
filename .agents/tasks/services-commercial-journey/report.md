# Relatório — services-commercial-journey

## Estado Git e reconciliação de base

- Worktree efetivo: `C:\Users\FIB2030\Downloads\nr1-olga-minhfelicidade-main\nr1-olga-minhfelicidade-main\.worktrees\services-commercial-journey`.
- Branch: `feat/services-commercial-journey`.
- HEAD antes do fechamento: `5c23ced2c29d02228d3c4db2aba88c3b42598a0c` (`chore: initialize services journey worktree`).
- A referência remota `origin/main` está em `ffc7121cd347d6052143201fba688cf44e2b06f9`, o SHA observado no briefing. A referência local `main` permaneceu em `ace2453fe9323606aae5b8c00df863c8a13fdc2a`; ela não foi alterada. A divergência local/remota foi preservada, sem reset, clean, rebase destrutivo, stash ou descarte.
- A orientação registrou o worktree principal em `feat/p2-3-public-ssr-fix`, HEAD `6b53d3b05130ac23b2e9b3290fb84a8f52bcb2ad`, com alterações locais em `src/server.ts`, `src/server.test.ts` e artefatos não rastreados. Esse worktree original não foi tocado.
- Worktrees registrados: repositório principal e este worktree de feature. Artefatos de design/revisão já existentes e diagnósticos não rastreados foram preservados e não entram no commit de implementação.
- Commits de fechamento: implementação `12672f6`; documentação do relatório `64559cd`. O SHA corrente da branch deve ser obtido por `git rev-parse HEAD` no momento da entrega.

## Decisões comerciais e `/pricing`

`/services` é a única proposta B2B premium: Jornada de Prontidão e Governança NR-1. A sequência é A1 — Compreender (entrada recomendada), A2 — Preparar (somente após A1 ou evidência equivalente validada em qualificação assistida) e A3 — Comprovar (complemento opcional para procurement, jurídico e compliance). O CTA funcional leva ao formulário institucional existente em `#contato`; não foram criados checkout, agenda, billing, automação de proposta, SLA, depoimentos, clientes, certificações ou resultados garantidos.

Os valores continuam derivados exclusivamente de `src/lib/services-catalog.ts`: A1 `R$ 9.900`, A2 `R$ 19.900` e A3 `R$ 7.900`, somente como “a partir” e sujeitos à confirmação de escopo. As somas derivadas `R$ 29.800` e `R$ 37.700` são referências indicativas, nunca preço fechado, desconto, promoção, economia ou média de mercado. B1–B4 não têm moeda, duração comercial, “sob proposta”, contrato ou CTA de contratação; a view pública exige gates e dados sintéticos.

Tratamento de `/pricing`:

| Alternativa | Evidência | Decisão |
| --- | --- | --- |
| Redirect SSR HTTP 308 para `/services#investimento`, preservando apenas UTMs válidas | `src/lib/saas/plans.ts` mantém billing interno/inativo; a rota antiga expunha uma grade concorrente | Escolhida: elimina o segundo HTML comercial e foi comprovada por request HTTP no E2E |
| Navegação client-side | Poderia deixar a grade antiga visível para SSR/crawler e sem JavaScript | Rejeitada |
| Manter a grade como “ilustrativa” | Ainda exibiria planos, limites e preço mensal não contratáveis | Rejeitada |

`parseCampaignQuery` é compartilhado pelo redirect e pelo formulário; duplicatas, arrays, CR/LF, Unicode não ASCII, chaves desconhecidas, `plan`, `token` e `email` são descartados. Canonical/`og:url` usam `https://nr1-ia.lovable.app/services`; `public/sitemap.xml` contém somente `/`, `/services`, `/como-funciona`, `/privacy` e `/terms`.

## Reconciliação Lovable e gates

O intervalo `2fac709...ffc7121` foi revisado nos arquivos críticos e nos cadastros/mensagens indicados. As alterações de catálogo/banner foram tratadas como conteúdo, não como autorização. Flags continuam independentes e fail-closed; RLS/RPC/migration não foram alterados; autorização server-side e `GO_FOR_COLLECTION` não foram liberados.

A alteração recente que faria o banner dizer `PILOTO OFICIAL NR-1` não foi promovida. `VITE_PRODUCT_STAGE` continua defaultando a `demo_sintetica`; `piloto` sem flags resulta em `PILOTO CONTROLADO`, não em piloto oficial. Regressões cobrem o default e piloto sem flags. `CURRENT_AUTHORIZATION` permanece `null`, e `resolvePublicAvailability` só aceitaria futuramente um registro com versão, owner, SHA da build, hash do manifesto, janela válida e snapshot de capacidade válido. Nenhum nome de revisor, número de licença, hash de governança, consentimento, capacidade ou aprovação foi fabricado.

O build público falha fechado para qualquer backend não loopback. O build/E2E comercial usa apenas `http://127.0.0.1:54321`, chave sintética e `VITE_BUILD_COMMIT=e2e-local`; o servidor E2E mantém leads somente em memória. A função pública de chat local e a Edge Function local são tombstones HTTP 410, sem gateway, prompt, fontes ou persistência. A função remota antiga não foi consultada, listada, publicada, removida ou alterada; qualquer deploy/rollback futuro exige operação autorizada e verificação humana.

## Instrumentos e evidência metodológica

`src/lib/instruments/display.ts` agora separa explicitamente:

1. especificação nominal do manifesto no Registry;
2. formulário efetivamente renderizado pelo vínculo do ciclo;
3. `synthetic_16_item_sample`, a amostra demo/teste de 16 itens.

A versão canônica brasileira é derivada do manifesto versionado `src/lib/instruments/copsoq2-br-short.ts`: 40 itens, 23 dimensões, versão `1.0.0`, status `in_review`, `LICENSE_STATUS=GOVERNANCE_PENDING`, uso `synthetic_only` e `COPSOQ2_BR_SHORT_WORDING_SHA256=6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97`. As referências e o source lock permanecem intactos. A amostra de 16 itens vem de `src/lib/instruments/demo-instrument.ts`; SRQ-20 permanece baseado na lista versionada `src/lib/srq20.ts`. Não foi alterado instrumento, scoring, versão, hash, licença ou status científico.

Como não há fonte metodológica versionada de tempo de preenchimento para os manifestos usados na UI, durações heurísticas foram removidas da exibição. Opções sem manifesto governado exibem a limitação e não apresentam contagem nominal como instrumento operacional. A coleta real continua bloqueada por `production_approved`, flags e demais gates.

## Claims, fonte oficial e benchmarks

A matriz durável está em `docs/governance/COMMERCIAL_CLAIMS_MATRIX.md`. A copy pública não promove ISO 45003, Guia MTE 2026, obrigação/datas, fiscalização/multa, LGPD conforme, anonimato absoluto, licença/aprovação científica, credenciais, RAG, ROI ou resultado garantido. A referência oficial indicada, sem transformar orientação em obrigação, é a [NR-1 vigente no Ministério do Trabalho e Emprego](https://www.gov.br/trabalho-e-emprego/pt-br/acesso-a-informacao/participacao-social/conselhos-e-orgaos-colegiados/comissao-tripartite-paritaria-permanente/normas-regulamentadora/normas-regulamentadoras-vigentes/nr-1). Não há snapshot versionado dessa página no repositório; validação jurídica/regulatória continua pendente.

Os únicos benchmarks externos registrados são exemplos de posicionamento/modelo, não média de mercado auditada e não diretamente comparáveis a A1–A3: [NEXA NR-1](https://nexanr1.com.br/precos/) e [DNF Ocupacional](https://e.dnfocupacional.com.br/diagnostico-nr1/). Nenhuma redação foi copiada para `/services` e nenhum benchmark foi usado como origem de preço.

## Arquivos alterados

- Produto/comercial: `src/lib/services-catalog.ts`, `src/lib/saas/proposals.ts`, `src/lib/commercial-authorization.ts`, `src/lib/commercial-availability.ts`, `src/lib/campaign-attribution.ts`, `src/lib/lead-form.ts`, `src/lib/seo.ts`, `src/components/WaitlistForm.tsx`, `src/components/StageBanner.tsx`, `src/routes/services.tsx`, `src/routes/pricing.tsx`, `src/routes/index.tsx`, `src/routes/como-funciona.tsx`, `src/routes/privacy.tsx`, `src/routes/terms.tsx`, `src/routes/login.tsx`, `src/routes/signup.index.tsx`, `src/routes/signup.collaborator.tsx`, `src/routes/signup.sst.tsx`, `src/routes/__root.tsx`, `src/components/landing/ConversionKit.tsx`, `src/components/landing/PublicEstrategIAChat.tsx`, `src/components/landing/useCountdown.tsx`.
- Segurança/chat: `src/routes/api/public/estrategia-chat.ts`, `src/routes/api/public/estrategia-chat.handlers.test.ts`, `supabase/functions/estrategia-chat/index.ts`, `e2e/fixtures.ts`, `e2e/global-setup.ts`, `scripts/e2e-local-backend.mjs`, `scripts/e2e-preview-server.mjs`, `scripts/with-local-e2e-env.mjs`, `scripts/check-e2e-network-safety.mjs`.
- Scanners/CI/E2E: `scripts/check-public-commercial-claims.mjs`, `scripts/commercial-claims-scanner.test.mjs`, `scripts/check-commercial-source-of-truth.mjs`, `scripts/check-commercial-availability.mjs`, `scripts/check-public-chat-retired.mjs`, `scripts/check-commercial-network-safety.mjs`, `scripts/check-commercial-e2e-report.mjs`, `scripts/commercial-e2e-reporter.mjs`, `e2e/smoke.spec.ts`, `e2e/services-commercial.spec.ts`, `e2e/a11y-commercial.spec.ts`, `playwright.config.ts`, `.github/workflows/ci.yml`, `scripts/release-check.mjs`.
- Instrumentos/testes: `src/lib/instruments/display.ts`, `src/lib/instruments/display.test.ts`, `src/components/StageBanner.test.tsx`, `src/lib/services-catalog.test.ts`, `src/lib/commercial-availability.test.ts`, `src/lib/campaign-attribution.test.ts`, `src/lib/lead-form.test.ts`, `src/lib/seo.test.ts`, `supabase/functions/estrategia-chat/handler.test.ts`.
- Instalação/SEO/documentação: `package.json`, `package-lock.json`, `bun.lock`, `public/sitemap.xml`, `docs/governance/COMMERCIAL_CLAIMS_MATRIX.md`, `docs/MATRIZ_PROMOCAO.md`, `docs/MVP_GTM.md`, `docs/ORC2_PUBLIC_SMOKE_CHECKLIST.md`, `docs/PILOTO_DESBLOQUEIO.md`, `docs/PLANO_FECHAMENTO_OPERACIONAL.md`, `docs/comercial/01-diagnostico-prontidao.md`, `docs/comercial/02-sprint-governanca.md`, `docs/comercial/propostas/ISG-diagnostico-prontidao.md`.

Nenhuma migration, RLS, RPC, flag de billing, `GO_FOR_COLLECTION`, deploy, publicação, cobrança, coleta real ou promoção científica foi executado ou alterado por esta entrega.

## Comandos e resultados

### Instalação e dependências

- `npm ci --ignore-scripts` **FAIL antes da correção**: lock incompatível com manifesto; o erro listou Router `1.170.32` vs `1.170.41`, Start `1.168.49` vs `1.168.60`, plugin `1.168.35` vs `1.168.42` e dependências transitivas.
- `npm install --package-lock-only --ignore-scripts --no-audit --no-fund` **PASS**.
- `bun install --lockfile-only --no-progress --no-save` **PASS**; o Bun avisou que não suporta `overrides` aninhado, mas salvou o lock. O gerenciador adotado pelo CI permanece npm.
- `npm ci --ignore-scripts --no-audit --no-fund` **PASS** após regeneração limpa. `@lovable.dev/vite-tanstack-config` foi alinhado a `2.26.5` conforme `origin/main`; TanStack Router `1.170.41`, Start `1.168.60` e plugin fixado `1.168.42` permanecem consistentes.

### Gates e testes

- `npm run check:commercial` **PASS**.
- `npm run typecheck` **PASS**.
- `npm run test` **PASS: 35 arquivos, 398 testes**.
- `npx vitest run src/lib/commercial-availability.test.ts src/lib/campaign-attribution.test.ts src/lib/instruments/display.test.ts src/lib/flags.test.ts src/components/StageBanner.test.tsx src/lib/lead-form.test.ts src/lib/services-catalog.test.ts src/routes/api/public/estrategia-chat.handlers.test.ts --pool=forks --maxWorkers=1` **PASS: 8 arquivos, 71 testes**.
- `npm run build` **PASS**.
- `npm run build:e2e` **PASS**, com backend loopback.
- `npm run test:e2e:commercial` **PASS: 42 testes**, projetos desktop/tablet/mobile, retries `0`, backend in-memory loopback.
- `node scripts/check-commercial-e2e-report.mjs` **PASS**; relatório registrou build `e2e-local`, backend `http://127.0.0.1:54321`, guarda loopback e os três projetos.
- Lint focado nos arquivos novos/corrigidos **PASS**, com apenas o warning não bloqueante de Fast Refresh em `StageBanner.tsx`.
- `git diff --check` **PASS**.
- `npm run lint` **FAIL preexistente**: 3.070 problemas (3.031 erros, 39 warnings), concentrados em arquivos que já estavam fora desta correção, incluindo `src/integrations/supabase/previewAuthStorage.ts`, `src/integrations/supabase/types.ts`, `src/routes/_authenticated.company.tsx` e `src/routes/signup.sst.tsx`. O erro não foi mascarado nem corrigido com alterações não relacionadas.

### Release, audit e banco

- `npm run release:check` **FAIL bloqueado em 15/17**: commercial checks, typecheck, unit tests, E2E, relatório, build e gates existentes passaram; `lint` reproduziu a falha preexistente e `npm audit --omit=dev` apontou 9 vulnerabilidades (8 low, 1 high), incluindo dompurify/source-map-js e dependência sem correção disponível em KaTeX. Não foi executado `npm audit fix` nem adicionada dependência para mascarar o bloqueio.
- `npm audit --omit=dev` **FAIL** com as mesmas 9 vulnerabilidades; é dívida da árvore de dependências, não introdução de código comercial.
- `supabase status` **NÃO EXECUTÁVEL**: o CLI Supabase não está instalado no ambiente. Por isso pgTAP/smokes locais não foram executados; não houve tentativa de `supabase link`, apply remoto, deploy ou uso de banco persistente.

## Limitações de evidência humana restantes

O bloqueio comercial/operacional permanece intencionalmente fechado. Faltam no fluxo governado desta build um `GO_FOR_COLLECTION` atual, registro de licença com escopo, revisão científica/cientistas identificados, manifesto autorizado atual, hash/owner documental, snapshot de capacidade e autorização de campanha compatíveis com o SHA final. Os receipts/autorização encontrados pertencem a outros SHAs/janelas e não foram reutilizados. Também permanecem pendentes revisão jurídica/DPO, confirmação regulatória com snapshot oficial, licenciamento científico, validação de custos/capacidade e verificação do estado remoto da Edge Function de chat.

## Commit

- Commits de fechamento: `12672f6` (`feat: consolidate commercial services journey`) e `64559cd` (`docs: finalize commercial delivery report`). O SHA corrente deve ser obtido por `git rev-parse HEAD` no momento da entrega.
- Não houve merge, push, deploy, cobrança, coleta real, promoção científica ou ativação de piloto.
