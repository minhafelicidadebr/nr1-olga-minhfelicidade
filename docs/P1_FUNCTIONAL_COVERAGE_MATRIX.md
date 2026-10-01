# Matriz de cobertura funcional por perfil — NR-1 Olga (base: main 81bf9b4)

## Perfis identificados

- **anon** (visitante não autenticado, sem token)
- **respondent-via-token** (portador de link `/respond/$token`, sem conta)
- **reviewer-via-token** (portador de link `/scientific-review/$token`, sem conta)
- **persona=viewer** (app_role: viewer)
- **persona=manager** (app_role: manager/dpo/admin/owner, tratados como "manager" no roteador)
- **persona=sst** (app_role: owner, criador da organização)
- **platform_admin** (allowlist separada, independente de organização/persona)
- **collaborator** (persona explicitamente bloqueada do dashboard)

## Matriz

| Fluxo | anon | respondent-token | reviewer-token | viewer | manager | sst | platform_admin |
|---|---|---|---|---|---|---|---|
| Login | N/A | N/A | N/A | ✅ Supabase Auth | ✅ | ✅ | ✅ (é também um usuário autenticado) |
| Criar organização | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ (`signup.sst` → `create_sst_organization`, papel owner) | N/A |
| Entrar em organização por código | ❌ | ❌ | ❌ | — | ✅ (`signup.manager` → `join_org_by_invite_code`) | — | N/A |
| Convite por token (`accept-invite`) | ❌ | ❌ | ❌ | ✅ (se convidado) | ✅ | ✅ | N/A |
| Consentimento (piloto real) | N/A | ✅ (`RealPilotConsentFlow`, gate por `data_classification`) | N/A | — | — | — | — |
| Responder ciclo sintético | N/A | ✅ (`submit_canonical_response`) | N/A | ❌ | ❌ | ❌ | ❌ |
| Responder piloto real | N/A | ✅ (`submit_real_pilot_response`, gate `pilot_activations.status=activated`) | N/A | ❌ | ❌ | ❌ | ❌ |
| Ver agregação/k-anon (`/risk`) | ❌ | ❌ | ❌ | ✅ leitura | ✅ | ✅ | ❌ (fora do sistema de persona) |
| Revisão científica (link) | N/A | N/A | ✅ (`submit_scientific_review`) | N/A | N/A | N/A | N/A (fluxo separado) |
| Gerenciar convites de revisão científica (`/scientific-reviews`) | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ único perfil habilitado |
| Registrar decisão de licença | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ (`record_license_decision`, gate `is_platform_admin`) |
| Registrar rationale metodológico | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ (`register_methodological_rationale`) |
| Auditoria (`/audit`) | ❌ | ❌ | ❌ | ✅ leitura | ✅ | ✅ | ❌ (fora do sistema de persona; teria que também ser membro de org) |
| Retenção/exclusão (`/retention`) | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ | ❌ |
| Ativação de piloto real (`/pilot-activation`) | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ | ❌ |
| Backoffice de leads (`/leads`) | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ único perfil habilitado |
| Chat público IA (landing) | ✅ (rate-limited: ver `src/lib/ai-chat-rate-limit.server.ts`) | — | — | — | — | — | — |

## Observações

- `app_role` no banco tem 6 valores (`owner, admin, dpo, manager, viewer,
  respondent`), mas o roteador frontend (`_authenticated.tsx`) só reconhece 3
  personas (`sst, manager, viewer`) para exibição/gate de UI — `admin`, `dpo`
  e o próprio `owner` (fora do fluxo de criação) colapsam operacionalmente em
  "manager" no client-side; a autorização real e mais granular vive nas RLS
  policies e RPCs, não no roteador. O valor `respondent` do enum nunca é
  atribuído em nenhuma migration lida — enum morto, risco baixo.
- `platform_admin` é uma camada de allowlist totalmente separada da
  organização/persona (tabela `platform_admins`, RPC
  `is_platform_admin`/`am_i_platform_admin`) — um usuário pode ser owner de
  uma organização E platform_admin simultaneamente, são checks independentes.
- Nenhum teste E2E frontend cobre login, criação de convite→aceite, ou o
  fluxo completo de consentimento piloto real ponta-a-ponta; cobertura hoje é
  majoritariamente unitária (scoring, governança de instrumento, rate limit)
  e pgTAP (RLS/RPCs).

## Proveniência

Esta matriz foi produzida durante a macro-onda P1 (promotion readiness
factory), auditando rotas (`src/routes/`), RPCs (`supabase/migrations/`), e o
modelo de papéis (`app_role`, `platform_admins`) diretamente no código-fonte.
Ver `PRODUCTION_READINESS.md` (seção "P1 — Promotion readiness factory") para
o relatório completo de achados e correções desta onda.
