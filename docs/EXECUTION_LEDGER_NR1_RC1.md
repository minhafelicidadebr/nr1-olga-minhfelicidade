# EXECUTION LEDGER — NR-1 Olga / Felicidade NR-1 · Synthetic-Real RC1

Registro técnico das macro-waves de execução do RC1. Não é transcrição de shell:
contém baseline, divergências, decisões, migrations, testes, invariantes provados,
dívida e portões humanos.

---

## 1. Baseline do repositório (preflight read-only, 24/08/2026)

```text
BRANCH        feat/fibt-onda-2-banco-privacidade
HEAD          95c8962d35346e70147080e98a3cd39a6fe7c63a
WORKTREE      clean (no início da wave)
REMOTE        https://github.com/minhafelicidadebr/nr1-olga-minhfelicidade.git
node          v24.14.0
npm           11.9.0
supabase CLI  ausente do PATH → instalado localmente fora do repositório
              (C:\Users\FIB2030\.sbcli, v2.115.0). package.json NÃO alterado.
docker        29.6.2 (daemon parado no início; Docker Desktop iniciado)
migrations    30
pgTAP         10 arquivos · 192 asserções · PASS (baseline reproduzido)
tests unit    21 arquivos · 257 testes
supabase/config.toml  apenas project_id; projeto NÃO linkado (supabase/.temp
              não contém project-ref) → zero risco de operação remota acidental
seed          inexistente
infra demo/sintética  inexistente
```

Tabelas em `public`: 36. Funções de aplicação em `public`: 38 (+118 funções da
extensão `vector`, que vive em `public`).

### 1.1 Reconciliação da linhagem de migrations

O documento de execução registrava duas linhagens possíveis. O estado real do
repositório resolveu a dúvida:

| Linhagem | Conteúdo | Presente aqui? |
|---|---|---|
| L1 | `20260805120000_grants_least_privilege_tenant_tables.sql` + `20260805130000_profiles_column_level_update_hardening.sql` | **Sim** (M29/M30) |
| L2 | hardening de SECURITY DEFINER, allowlist de EXECUTE, `search_path` (migrations de 12/08) | **Não** |

Checksums de M29/M30 conferidos contra o checkpoint histórico:

```text
M29 36fdaa93220472d71ebabd32f679a575026868441bb06005e287db8497c323b6  ✓
M30 fd05d65ebe8ce02f546da790b9d5d28b2d17d49d24fb456e31fe38329a46faa9  ✓
```

**Decisão:** convergência forward-only. L1 preservada integralmente (verificada
por 72 asserções em `00_grants_precondition` + `09_profile_tenant_immutability`);
L2 implementada em migration nova. **Nenhuma migration histórica foi reescrita.**

Alternativa rejeitada: adotar o snapshot posterior e descartar M29/M30 — perderia
a imutabilidade de `profiles.organization_id`, que é o controle de isolamento de
tenant mais sensível do produto.

---

## 2. Achado material da Wave A — superfície de EXECUTE aberta

Medido no banco reconstruído do zero, antes de qualquer alteração:

```text
37 das 38 funções de aplicação em `public` eram executáveis por PUBLIC,
isto é, por `anon`.
```

Causa: o PostgreSQL concede `EXECUTE` a `PUBLIC` por padrão em toda função nova,
e apenas `create_sst_organization` tinha `REVOKE` explícito (migration
`20260516160759`). A dívida estava registrada no cabeçalho da própria M29
("EXECUTE em funções públicas herdado de PUBLIC … merece hardening próprio") e
nunca havia sido paga.

Funções sensíveis que `anon` alcançava: `admin_list_leads`,
`create_membership_invite`, `accept_membership_invite`, `provision_subscription`,
`compute_cycle_risk`, `compute_control_divergences`, `next_document_version`,
`match_kb_chunks`, `kb_chunks_pending_embeddings`, `append_audit_event`,
`verify_audit_chain`.

Impacto real limitado por defesa em profundidade (as funções são SECURITY DEFINER
e checam `auth.uid()`, `has_any_role`, `is_platform_admin` internamente), mas a
superfície era acidental, não decidida. Também: `audit_hash_body` era a única
função de aplicação sem `search_path` fixo.

### 2.1 Achado secundário — `ALTER DEFAULT PRIVILEGES` não fecha PUBLIC

Verificado empiricamente neste PostgreSQL:

```sql
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO anon;
CREATE FUNCTION public.tmp_probe4() ...;
-- proacl: {=X/postgres, postgres=X/postgres, anon=X/postgres}
--          ^^^^^^^^^^^ PUBLIC permanece
```

`get_user_default_acl` faz *merge* das entradas de `pg_default_acl` **sobre** o
ACL embutido (`acldefault`), que concede `EXECUTE` a `PUBLIC`. Entradas de default
privileges apenas **adicionam** concessões; não removem a concessão embutida.
Portanto `ALTER DEFAULT PRIVILEGES … REVOKE EXECUTE … FROM PUBLIC` seria um
controle declarativo sem efeito. As cláusulas foram removidas da migration e
substituídas pelo controle executável em `10_execute_allowlist.test.sql`, que
reprova o gate se qualquer função de aplicação ficar aberta a PUBLIC.

---

## 3. Decisões de arquitetura da Wave A

### D1 — service_role: privilégio preservado, não revogado

`service_role` herdava `EXECUTE` de `PUBLIC`. Revogá-lo junto com `anon`/
`authenticated` quebraria o backend (`supabaseAdmin`) **sem ganho de segurança**:
`service_role` ignora RLS via `BYPASSRLS`, logo restringir ACL de função não
reduz o que ele alcança. O controle que importa para `service_role` é a custódia
da chave. A migration concede explicitamente `EXECUTE` a `service_role` em todas
as funções de aplicação, preservando o estado efetivo anterior, e o teste 10
torna a decisão regressiva. Nenhum privilégio remoto foi tocado.

### D2 — Fronteira sintética na organização, não na UI

`organizations.data_classification` (`SYNTHETIC|REAL`) e
`organizations.environment_class` (`DEMO|TEST|PRODUCTION`). Fonte única de
verdade por tenant; as demais entidades herdam por FK. Sem banco paralelo, sem
tabela espelho, sem mock.

Alternativa rejeitada: coluna de classificação em cada tabela — duplicaria estado
e criaria possibilidade de divergência entre tabelas do mesmo tenant.

### D3 — Default `REAL`, ambiente sintético fail-closed

`data_classification` recebe `DEFAULT 'REAL'` para preservar a semântica das
linhas e dos testes existentes (organização já criada é real por definição).
O risco oposto — tenant sintético nascer marcado como real — é fechado pelo gate
`synthetic_environment`: com ele ligado, um trigger `BEFORE INSERT` força
`SYNTHETIC/DEMO` em **toda** organização criada, inclusive por signup normal.
Num backend de demonstração não existe caminho para criar tenant `REAL`.

Alternativa rejeitada: `DEFAULT 'SYNTHETIC'` — marcaria organizações reais
existentes como demonstração ao aplicar a migration em produção, e a fábrica de
documentos passaria a estampar "DEMONSTRAÇÃO" em artefato real.

### D4 — Imutabilidade em duas camadas independentes

1. **GRANT column-level**: `REVOKE UPDATE ON organizations FROM authenticated` +
   `GRANT UPDATE (name, cnpj, sector, headcount, sectors, instrument)`. Mesma
   correção que a M30 aplicou em `profiles`: a policy `org_update_admins`
   restringe a linha, não as colunas. Allowlist derivada do único call site de
   escrita do cliente (`src/routes/_authenticated.company.tsx`).
2. **Trigger guard** `org_guard_classification`: bloqueia alteração de
   classificação quando `current_user IN ('authenticated','anon')`, valendo mesmo
   se um `GRANT` de tabela inteira for reintroduzido por engano no futuro. O
   teste 11 prova essa camada reconcedendo o GRANT dentro da transação.

### D5 — Efeito colateral real com guarda única

`assert_real_side_effect_allowed(org, channel)` levanta exceção para tenant
`SYNTHETIC` **e** para organização inexistente (fail-closed). É o ponto único que
billing, e-mail, webhooks e integrações das waves seguintes consomem, em vez de
cada adaptador reimplementar a checagem.

`provision_subscription` já aplica a fronteira: tenant sintético só provisiona
plano de preço zero.

### D6 — Documento herda classificação e não a altera

`documents.data_classification` é derivada da organização no `INSERT` (valor
informado no payload é ignorado) e imutável no `UPDATE`. Habilita a marca d'água
"DEMONSTRAÇÃO — DADOS SINTÉTICOS" na Wave C/D sem lógica de UI adivinhando
origem. Documento cujo `organization_id` não resolve é rejeitado — `documents`
não tem FK para `organizations`, então o trigger é a única barreira.

### D7 — Seed sintético como função de banco, não script externo

`seed_synthetic_rc1()` com três travas verificáveis: sem GRANT para
`anon`/`authenticated`; exige o gate `synthetic_environment`; **aborta se existir
qualquer organização `REAL` no banco**. A terceira trava impede, por construção,
semear demonstração em base com tenant real. `service_role` pode executar — é o
caminho do reseed operacional da demonstração, ainda sujeito às duas travas.

---

## 4. Migrations criadas (forward-only)

| Arquivo | SHA-256 |
|---|---|
| `20260824120000_secdef_execute_allowlist_convergence.sql` | `8b926d8a762ab6214b12b479e34441ec8a0cf0884227f92d65f0670e450446e1` |
| `20260824130000_synthetic_boundary.sql` | `598649d84459fe611015bc0d5b85782b223a7839d8e28f48e2ef92c0a0c09f7a` |
| `20260824140000_synthetic_seed_rc1.sql` | `dcc41c3658736ecf3854be3122bab20a28bea40fe38d8b90e8738282ae600efe` |

Checksums calculados sobre o conteúdo normalizado em LF, que é o que o
repositório armazena (`.gitattributes` normaliza fim de linha).

Total de migrations: **30 → 33**. Nenhuma migration histórica alterada.

### 4.1 ACL efetiva após a convergência

```text
PUBLIC          zero funções de aplicação
anon            invitation_lookup, submit_response, submit_lead,
                find_org_by_invite_code            (exatamente 4)
authenticated   current_org, has_role, has_any_role (dependências de RLS)
                + 20 RPCs de aplicação derivadas dos call sites reais
                + current_org_is_synthetic
service_role    todas as funções de aplicação (D1)
sem GRANT       is_platform_admin, audit_hash_body (internas de SECDEF)
trigger fns     fora do REVOKE — não invocáveis diretamente
```

Tabelas (L1 preservada, com o acréscimo de organizations column-level):

```text
organizations        SELECT + UPDATE(name,cnpj,sector,headcount,sectors,instrument)
profiles             SELECT + UPDATE(persona,sector)
units                SELECT, INSERT, UPDATE, DELETE
cycles               SELECT, INSERT, UPDATE, DELETE
gro_responsibilities SELECT, INSERT, UPDATE
preliminary_risks    SELECT, INSERT, UPDATE
participation_plans  SELECT, INSERT, UPDATE, DELETE
user_roles           nenhum acesso direto
responses            nenhum acesso direto
leads                nenhum acesso direto
anon                 nenhum acesso direto a tabela de tenant
```

### 4.2 Detalhes técnicos descobertos no seed de `auth`

- `auth.users`: colunas de token (`confirmation_token`, `recovery_token`,
  `email_change`, `email_change_token_new`, `email_change_token_current`,
  `phone_change`, `phone_change_token`, `reauthentication_token`) precisam ser
  `''`, não `NULL`. Com `NULL`, o GoTrue falha no scan
  (`converting NULL to string is unsupported`) e `/token` responde **500**.
- `auth.identities` é obrigatória para login por e-mail/senha, e sua coluna
  `email` é **gerada** (derivada de `identity_data->>'email'`): não pode constar
  no `INSERT`.

Ambos foram diagnosticados por falha real do smoke e corrigidos, não presumidos.

---

## 5. Seed determinístico (fundação, não a demonstração comercial)

Dois tenants sintéticos, IDs fixos, idempotente:

```text
Aurora Logística S.A.        3 unidades · 6 setores · 1 ciclo aberto · owner + gestor
Horizonte Saúde Integrada    2 unidades · 5 setores · 1 ciclo aberto · owner
assinatura                   plano trial (preço zero) em ambos
```

Garantias de ausência de dado real: `cnpj` nulo em todas as organizações; nomes de
pessoas explicitamente fictícios; e-mails no domínio reservado `.invalid`
(RFC 2606), o que impede entrega real de mensagem; nenhum CPF.

Respostas COPSOQ, scoring, agregação k-anônima, sinais psicossociais, revisão
contextual, controles, ações, evidências, documentos e retest **não** fazem parte
desta wave — serão construídos sobre estes mesmos tenants nas Waves B/C/D.

---

## 6. Testes e resultados

| Camada | Comando | Resultado |
|---|---|---|
| Typecheck | `npm run typecheck` | PASS |
| Lint | `npm run lint` | PASS — 0 erros, 41 warnings (baseline pré-existente) |
| Unit | `npm test` | PASS — 21 arquivos, 257 testes |
| DB rebuild | `supabase db reset --local` | PASS — 33 migrations + seed |
| pgTAP | `scripts/run-pgtap.ps1` / `supabase/tests/run-local.sh` | PASS — 12 arquivos, **249** asserções (baseline 192 → +57) |
| Smoke de API | `node scripts/smoke-wave-a.mjs` | PASS — 28 verificações |

Ferramentas adicionadas:

- `scripts/run-pgtap.ps1` — runner pgTAP em PowerShell (equivalente ao
  `run-local.sh`, que é bash e agora também retorna exit code de gate).
- `scripts/smoke-wave-a.mjs` — verificação funcional pela API real
  (PostgREST + GoTrue), não pelo catálogo.
- `.github/workflows/ci.yml` — job `database`: `supabase start` →
  `db reset` → pgTAP → smoke. Os invariantes passam a ser executados no CI.

### 6.1 Testes novos

`supabase/tests/database/10_execute_allowlist.test.sql` (24 asserções)
— PUBLIC não executa nada; superfície `anon` é exatamente a allowlist pública;
`anon` não alcança 8 funções sensíveis, uma a uma; `authenticated` não alcança
funções internas/de servidor; decisão sobre `service_role` explicitada;
dependências de RLS preservadas (incluindo asserção genérica: toda função citada
em policy é executável por `authenticated`); `search_path` fixo em toda função de
aplicação; conjunto de trigger functions é o esperado.

`supabase/tests/database/11_synthetic_boundary.test.sql` (33 asserções)
— esquema da fronteira; allowlist exata de UPDATE column-level em
`organizations`; owner real não altera classificação (42501); trigger guard
bloqueia mesmo com GRANT de tabela reintroduzido (P0001); gate força
`SYNTHETIC/DEMO` no INSERT mesmo quando o payload pede `REAL/PRODUCTION`; com o
gate desligado nasce `REAL/PRODUCTION`; documento herda e não altera
classificação; documento sem organização resolvível é rejeitado; efeito real
bloqueado para sintético e para organização inexistente, permitido para real;
plano pago bloqueado em tenant sintético; seed inacessível a `anon`/
`authenticated`; `NO_REAL_DATA` (zero organizações REAL, zero CNPJ, todos os
e-mails em `.invalid`); isolamento entre os dois tenants semeados.

### 6.2 Teste histórico alterado

`00_grants_precondition.test.sql`, asserção 2: passou de
"organizations: authenticated tem UPDATE" para "NÃO tem UPDATE table-level".
Consequência direta e documentada de D4 — o mesmo tratamento que a M30 deu a
`profiles`. Nenhuma outra asserção histórica foi tocada; as 191 restantes seguem
passando sem alteração.

---

## 7. Invariantes provados (execução, não declaração)

```text
MIGRATION_LINEAGE_RECONCILED  PASS  L1 preservada + L2 aplicada forward-only
DB_REBUILD                    PASS  33 migrations + seed, do zero
RLS                           PASS  01_schema_rls (46) + 02_privacy_responses (9)
TENANT_ISOLATION              PASS  03 (14) + 11 bloco J + smoke pela API
PUBLIC_ACL                    PASS  zero funções de aplicação para PUBLIC
ANON_ACL                      PASS  exatamente 4 funções; zero tabela de tenant
AUTHENTICATED_ACL             PASS  00 (56) + 10 + 11 bloco B
PROFILE_TENANT_IMMUTABILITY   PASS  09 (16)
ORG_CLASSIFICATION_IMMUTABLE  PASS  11 blocos B/C/D + smoke (PATCH REST 403)
RESPONSES_DIRECT_ACCESS       PASS  negado (pgTAP + smoke)
USER_ROLES_DIRECT_ACCESS      PASS  negado (pgTAP + smoke)
SECDEF_ALLOWLIST              PASS  04 (12) + 10 (24)
SEARCH_PATH                   PASS  100% das funções de aplicação
SYNTHETIC_BOUNDARY            PASS  11 (33) + smoke
NO_REAL_DATA                  PASS  zero REAL, zero CNPJ, e-mails .invalid
REAL_BACKEND_UNTOUCHED        true  projeto não linkado; zero comando remoto
```

Observação sobre `service_role`: apenas observado localmente. Nenhum privilégio
remoto alterado.

---

## 8. Dívida aberta

1. **Nome do branch** (`feat/fibt-onda-2-banco-privacidade`) mantém o prefixo
   histórico `fibt`. É dívida de nomenclatura; o produto é NR-1 Olga /
   Felicidade NR-1. Não renomeado nesta wave para não reescrever histórico.
2. **`compute_cycle_risk`** continua derivando probabilidade por `WIDTH_BUCKET` e
   severidade por `ILIKE` em nome de dimensão. Permanece atrás do gate
   `risk_engine` (desligado). Crítica registrada em ADR-0003; refatoração é da
   Wave C.
3. **`match_kb_chunks` / `search_kb_chunks_text`** ficaram com `EXECUTE` para
   `service_role` por D1. Se o inventário de call sites de servidor for fechado
   numa wave futura, o conjunto de `service_role` pode ser reduzido.
4. **`supabase test db`** não foi usado; o runner próprio (`run-pgtap.ps1` /
   `run-local.sh`) roda cada arquivo via `psql` no container. Motivo: o gate
   depende do estado semeado, e o runner próprio dá controle explícito sobre
   reset + seed + contagem de plan/ran.
5. **`documents` sem FK** para `organizations`. O trigger de classificação passou
   a rejeitar organização não resolvível, o que cobre o caso prático, mas a FK
   correta continua ausente.
6. **CLI do Supabase fora do `package.json`** (instalada em
   `C:\Users\FIB2030\.sbcli`) para não alterar o lockfile do projeto nesta wave.
   O CI usa `supabase/setup-cli@v1`, então não há dependência do caminho local.
7. **`MIGRATION_MANIFEST.json`** estava desatualizado (26 arquivos contra 30
   reais). Atualizado para 33 com registro da reconciliação.

---

## 9. Portões humanos

Nenhum acionado na Wave A. Todo o trabalho foi local, reversível e coberto por
testes executados.

Proibições respeitadas: nenhuma escrita no backend persistente/Lovable; nenhum
`db push` remoto; nenhum `migration repair`; nenhum reset linkado; nenhum
GRANT/REVOKE remoto; nenhuma alteração de privilégio remoto de `service_role`;
nenhum dado real; nenhum `push`, `merge` ou `deploy`; nenhuma migration histórica
reescrita; nenhum mock substituindo arquitetura real.

---

## 10. Estado ao fim da Wave A

```text
WAVE                    A
STATUS                  PASS
MIGRATIONS              33 (30 + 3 forward-only)
PGTAP                   12 arquivos · 249 asserções · PASS
SMOKE_API               28 verificações · PASS
TYPECHECK / LINT / UNIT PASS / PASS (0 erros) / PASS (257)
PRODUCTION_TOUCHED      false
HUMAN_ACTION_REQUIRED   NONE
NEXT                    Wave B — núcleo científico e motor real do respondente
                        (não iniciada; aguarda revisão humana da Wave A)
```

---

# WAVE A.1 — PROMOTION RECONCILIATION + LOVABLE DRIFT CONVERGENCE

**Timestamp:** 26/08/2026 · **Baseline:** `ff2e219` (Wave A, aprovada)
**Escopo:** reconciliar três linhagens numa linha local canônica pronta para
promoção. **Sem push, sem merge, sem deploy, sem escrita remota.**

## A1.1 Três linhagens reconhecidas

```text
origin/main            49b7fe8
local Wave A           ff2e219   (3 commits à frente de origin/main, 0 atrás)
Lovable interno        182a4fca  (Security Agent, 12/08/2026)
```

`182a4fca` **não é alcançável** neste repositório (`git cat-file -t` falha: objeto
ausente). Consequência metodológica registrada: a reconciliação foi feita por
**equivalência semântica** contra o preflight remoto read-only de 26/08/2026, e
**não** por comparação de diff. Nenhum conteúdo do commit Lovable foi presumido
ou inventado.

## A1.2 Preservação do trabalho da Wave B

O estado da árvore **divergiu** do que se supunha ao iniciar esta wave: os três
arquivos da Wave B-XL não estavam mais dirty. Verificação antes de qualquer ação
mostrou que já existia a branch local `wip/wave-b-xl`, com o commit
`9c792cf wip(copsoq): Wave B-XL parcial — sections no contrato de instrumento`,
contendo exatamente o trabalho parcial:

```text
src/lib/instruments/types.ts             +77
src/lib/instruments/demo-instrument.ts   +54
src/lib/instruments/copsoq2-sections.ts  +140  (novo)
```

Nada foi perdido. Nenhum `reset`, `clean`, `checkout .` ou `restore .` foi
executado. A branch de promoção permanece livre de código científico não
validado.

## A1.3 Classificação do delta do Lovable

| Item do delta Lovable | Situação local | Ação |
|---|---|---|
| Hardening SECURITY DEFINER | Já implementado (Wave A, M31) | **A** — nada a fazer |
| Fechamento de EXECUTE implícito | Já implementado (M31) | **A** |
| Allowlist explícita anon/authenticated | Já implementado, superfície anon idêntica (4 RPCs) | **A** |
| `search_path` hardening | Já implementado, cobertura 100% das funções de aplicação | **A** |
| Políticas mais restritas em GRO | Já presentes desde `20260731110000` | **A** |
| Storage `documents` UPDATE/DELETE | Ausente localmente — **local é mais restritivo** | **Divergência mantida** (ver DECISION-A1-1) |
| Upgrades de dependências | Local estava atrasado | **C** — incorporado |

### DECISION-A1-1 — Storage documents UPDATE/DELETE

- **EVIDENCE:** local tem apenas `docs_read_org_members` (SELECT) e
  `docs_write_managers` (INSERT) em `storage.objects`. Com RLS habilitado e sem
  policy, UPDATE e DELETE são **negados**. Nenhum call site deste repositório
  sobrescreve ou apaga objeto do bucket `documents`: a fábrica de documentos
  versiona via `next_document_version`, criando novo objeto.
- **SELECTED_APPROACH:** manter deny-by-default. Convergir para o modelo do
  Lovable **ampliaria** privilégio.
- **REJECTED_APPROACH:** replicar as policies do Lovable por simetria de
  linhagem — seria redução de proteção sem requisito que a justifique.
- **RESIDUAL_RISK:** se substituição/exclusão de documento virar requisito de
  produto, falta a policy. Coberto por asserção regressiva (teste 13, bloco C)
  que reprova se alguém abrir UPDATE/DELETE sem decisão explícita.

### DECISION-A1-2 — Delta de dependências

- **EVIDENCE:** os quatro pacotes apontados pelo preflight estavam em versão
  anterior localmente e o upgrade foi feito pelo Security Agent junto ao
  hardening.
- **SELECTED_APPROACH:** incorporar exatamente os quatro, nada além.

```text
@tanstack/react-router              ^1.168.25 → ^1.170.32
@tanstack/react-start               ^1.167.50 → ^1.168.49
@tanstack/router-plugin             ^1.167.28 → ^1.168.35
@lovable.dev/vite-tanstack-config   2.8.4     → 2.12.0  (pin exato preservado)
```

Os três primeiros resolveram para patch superior ao mínimo do Lovable, dentro do
mesmo range semver. `@lovable.dev/vite-tanstack-config` foi mantido como **pin
exato**, como já era a convenção do projeto e como está no delta remoto.

`bun.lock` também foi atualizado (`bun install --lockfile-only`, sem tocar
`node_modules`). Isso importa: se o pipeline do Lovable instalar com bun, um
`bun.lock` velho reinstalaria as versões antigas e anularia a convergência.
Ambos os lockfiles ficam consistentes com `package.json`.

- **REJECTED_APPROACH:** upgrade oportunista de outras dependências. Nenhum
  upgrade fora do delta foi feito.
- Verificação: `typecheck`, `unit` (257) e `build` passaram **depois** do
  upgrade.

## A1.4 Achado material 1 — trigger duplicado com causa-raiz local

O preflight remoto encontrou dois triggers `BEFORE INSERT` em `organizations`
executando `generate_invite_code()`: `organizations_invite_code` e
`trg_org_invite_code`.

Isto **não é drift exclusivo do remoto**. A causa está na linhagem local:

- `20260513012824` criou `trg_org_invite_code`;
- `20260516160113` corrigiu a função (passou a usar
  `extensions.gen_random_bytes`) e criou `organizations_invite_code`, mas seu
  `DROP TRIGGER IF EXISTS` citava **apenas o nome novo**.

Um replay limpo desta linhagem produz os dois. O remoto reproduz fielmente o
defeito. Impacto atual benigno (a função é idempotente: `IF NEW.invite_code IS
NULL`), mas são dois pontos de entrada para a mesma regra.

**Canônico:** `organizations_invite_code`. O duplicado é removido de forma
idempotente e o canônico é recriado, de modo que um backend que tenha apenas o
antigo nunca fique sem a regra.

## A1.5 Achado material 2 — `risk_engine` ligado no remoto

`runtime_gates.risk_engine = true` no backend persistente. Com o gate ligado,
`compute_cycle_risk()` executa a cadeia que a arquitetura aprovada rejeita:

```text
score → WIDTH_BUCKET → probabilidade → severidade por substring → P×S → risco final
```

Sem evidência de dano: remoto tem `cycles = 0` e `responses = 0`, logo nenhum
`risk_score` pôde ter sido produzido.

**Por que a migration `20260728100000` não resolve:** ela insere a linha do gate
com `ON CONFLICT (key) DO NOTHING`. Onde a linha já existe com `enabled = true`,
o replay não desliga nada. O estado seguro precisa ser **afirmado**.

### DECISION-A1-3 — Estado entregue do `risk_engine`

- **SELECTED_APPROACH:** a migration de convergência força `enabled = false` de
  forma idempotente. `compute_cycle_risk()` **não** é removida — preservar
  mantém compatibilidade histórica e o contrato de erro `risk_engine_disabled`
  (P0001) que a rota de risco e `flags.riskEngine` já tratam.
- **RESIDUAL_RISK aceito e documentado:** se um operador ligar o gate
  manualmente, um replay volta a desligá-lo. Deliberado até a Wave C: religar
  exige decisão registrada, não configuração silenciosa.

## A1.6 Correção P0 — bootstrap sintético atômico e fail-closed

O `seed.sql` da Wave A executava duas instruções independentes: ligava o gate
`synthetic_environment` e **depois** chamava o seed, cuja trava é "abortar se
existir organização REAL". A mudança de estado vinha **antes** da validação. Num
executor sem transação envolvendo o arquivo — ou que não pare no primeiro erro —
o gate poderia sobreviver ao aborto e ficar **ligado num backend real**, fazendo
toda organização nova nascer `SYNTHETIC/DEMO`, com documentos marcados como
demonstração e billing pago bloqueado.

**Correção:** `public.bootstrap_synthetic_environment()`, uma única função e uma
única instrução no `seed.sql`:

1. **preflight primeiro** — nenhuma escrita antes de validar ausência de
   organização `REAL` e existência do gate;
2. mudança do gate + seed dentro de bloco `BEGIN … EXCEPTION`, que em PL/pgSQL é
   uma **subtransação**: qualquer erro reverte o bloco inteiro (incluindo o
   `UPDATE` do gate) e a causa original é re-levantada sem mascaramento;
3. atomicidade **provada pela função**, não presumida do runner.

ACL: sem GRANT para `anon`/`authenticated`; `service_role` executa (caminho de
reseed operacional), ainda sujeito ao preflight.

## A1.7 Migrations

```text
MIGRATIONS_BEFORE  33
MIGRATIONS_AFTER   35
```

| Arquivo | SHA-256 (LF) |
|---|---|
| `20260825120000_bootstrap_synthetic_environment_fail_closed.sql` | `061b7da7397d1e3cd90793d0bbad030ec5e5ee34079a86d5f03eca38ce4cd99a` |
| `20260825130000_a1_promotion_convergence.sql` | `f1c4121a00b1a3c7273b414dedae8d7f984ae225dd63b71f13e0331839dab151` |
| `supabase/seed.sql` (modificado) | `8ef40d1342c43ea989f9d08bd3611baddc2110c9fad061da190222b56927fedf` |

Nenhuma migration histórica reescrita. Nenhuma migration do Lovable de 12/08
reintroduzida: seu efeito já está incorporado por `20260824120000`.

## A1.8 Testes executados

| Camada | Comando | Resultado |
|---|---|---|
| DB rebuild | `supabase db reset --local` | PASS — 35 migrations + seed |
| pgTAP | `scripts/run-pgtap.ps1` | PASS — 14 arquivos, **274** asserções (249 → +25) |
| Smoke de API | `node scripts/smoke-wave-a.mjs` | PASS — 28/28 |
| Typecheck | `npm run typecheck` | PASS |
| Lint | `npm run lint` | PASS — 0 erros, 41 warnings (baseline) |
| Unit | `npm test` | PASS — 21 arquivos, 257 testes |
| Build | `npm run build` | PASS (com as dependências atualizadas) |

Testes novos:

- `12_synthetic_seed_fail_closed.test.sql` (13 asserções) — aborto no preflight
  com organização REAL e gate **não** ativado; falha **posterior** ao `UPDATE` do
  gate com estado **revertido** (a prova da subtransação, que é o caminho que o
  defeito original deixava aberto); bootstrap válido funciona; seed não cria dado
  real (zero REAL, zero CNPJ, e-mails só em `.invalid`).
- `13_a1_promotion_convergence.test.sql` (12 asserções) — trigger de
  `invite_code` é único e o `invite_code` continua sendo gerado no formato
  correto; `risk_engine` entregue desligado e `compute_cycle_risk` abortando com
  P0001; storage `documents` permanece deny-by-default para UPDATE/DELETE com as
  policies de SELECT/INSERT intactas.

## A1.9 Tracks de promoção

### TRACK S — RC1 sintético (caminho recomendado, menor risco)

```text
novo backend DEMO/STAGING limpo
  → replay das 35 migrations
  → bootstrap_synthetic_environment()  (liga o gate + seed determinístico)
  → smoke de API
  → deploy do app apontando para esse backend
  → demonstração pública guiada
```

Zero interação com o backend persistente atual. É o track que permite promover a
demonstração sem tocar leads/usuários existentes.

### TRACK P — backend persistente atual (preparado, NÃO executado)

Constrangimentos confirmados pelo preflight: `MIGRATION_LEDGER_REMOTE = 15`
contra 35 locais; `organizations = 2`, `profiles = 2`, `user_roles = 2`,
`leads = 5`; `responses = 0`; `rolbypassrls = true` para `service_role`;
DL-008 do DECISIONS_LEDGER confirma que merge em `main` provoca deploy público
automático; **não está provado** que a migração de banco seja automática — logo é
possível publicar frontend novo contra schema antigo.

Plano mínimo preparado (para execução futura autorizada):

1. **Preflight obrigatório** — inventário remoto de funções de aplicação (37) vs
   allowlist; colunas reais de `organizations` e `profiles` vs allowlist de
   UPDATE column-level; linhas órfãs em `documents`; triggers de
   `organizations`.
2. **Ordem** — `20260805120000` → `20260805130000` → `20260824120000` →
   `20260824130000` → `20260825130000`. A `20260824140000` (função de seed) e a
   `20260825120000` (bootstrap) podem ser aplicadas: **criam função, não
   executam nada**.
3. **Idempotência** — todas usam `IF NOT EXISTS` / `ON CONFLICT` / `DROP … IF
   EXISTS` / loops sobre catálogo. Reaplicáveis.
4. **NUNCA executar** `bootstrap_synthetic_environment()` nem
   `seed_synthetic_rc1()` neste backend. Ambas abortariam pelo preflight
   (existem 2 organizações que ficarão `REAL`), mas a proibição é operacional,
   não apenas técnica.
5. **`synthetic_environment` permanece desligado.** As duas organizações
   existentes recebem `data_classification = 'REAL'` pelo default da coluna —
   correto e conservador: dado persistente não é reclassificado como sintético.
6. **`risk_engine`** é desligado pela `20260825130000`. Postflight deve
   confirmar `enabled = false`.
7. **Rollback** — o risco concentrado está nos REVOKE de ACL. Rollback é
   reconceder o privilégio específico revogado (nenhum DDL destrutivo, nenhuma
   perda de dado). As colunas adicionadas são aditivas e podem permanecer.
8. **Postflight** — repetir o inventário de ACL, confirmar superfície `anon` = 4
   RPCs, confirmar `risk_engine = false`, confirmar login e leitura de
   organização pelo app real.
9. **Ledger remoto divergente (15 vs 35)** — **não** usar `migration repair`
   cego. O caminho seguro é aplicar o delta explícito e reconciliar o histórico
   depois, com o schema já convergido e verificado.

## A1.10 Dívida aberta ao fim de A.1

1. Branch mantém prefixo histórico `fibt` (nomenclatura).
2. Wave B-XL parada em `wip/wave-b-xl`, não validada.
3. `compute_cycle_risk` ainda existe; substituição é da Wave C.
4. `documents.organization_id` sem FK (trigger cobre o caso prático).
5. Redução de privilégio de `service_role` pendente de inventário de call sites.
6. Ledger de migrations remoto divergente (15 vs 35), a reconciliar sem
   `migration repair` cego.
7. Não está provado se o Lovable aplica migrations automaticamente no merge —
   **pergunta aberta que precede qualquer decisão de promoção**.

## A1.11 Estado ao fim de A.1

```text
WAVE                    A.1-XL
STATUS                  PASS
MIGRATIONS              35
PGTAP                   14 arquivos · 274 asserções · PASS
SMOKE_API               28/28 PASS
TYPECHECK/LINT/UNIT/BUILD  PASS / 0 erros / 257 PASS / PASS
PRODUCTION_TOUCHED      false
REAL_BACKEND_UNTOUCHED  true
PUSH_EXECUTED           false
MERGE_EXECUTED          false
DEPLOY_EXECUTED         false
NEXT                    revisão humana de promoção
```

---

# WAVE A.2 — ORIGIN/MAIN FACTUAL INTEGRATION + COMBINED-LINEAGE PROOF

**Timestamp:** 26/08/2026 · **PR:** #16

## A2.1 Baseline e integração

```text
HEAD_BEFORE    d5896ec0a4cb274fc8f575f94282dc6a9f1286b1
ORIGIN_MAIN    182a4fca6c1f0c2d51b1bb67eef757c6e3da7653  (Security Agent Lovable)
MERGE_BASE     49b7fe8a26c56968134bd7ccb471f4f085b62a6e
MERGE_COMMIT   5ff11e00cc3b0a53ab15f97cc080ffbb672d6f62  (--no-ff)
```

`origin/main` avançou de `49b7fe8` para `182a4fc` durante a execução anterior.
O commit do Lovable **deixou de ser inalcançável**, o que converteu a
reconciliação por equivalência semântica da Wave A.1 em verificação factual.
Direção do merge: `origin/main` → branch feature. `main` não foi tocada.

Conflitos: **apenas** `package.json` e `bun.lock`. `src/integrations/supabase/types.ts`
e as duas migrations do Lovable entraram sem conflito.

## A2.2 Achado crítico — helpers de policy sem EXECUTE

### O defeito

`20260812202238` revoga EXECUTE de `anon, authenticated` em
`current_org()`, `has_role()`, `has_any_role()`, `gate_enabled()`.
`20260812202312` fecha tudo com um loop
`REVOKE ALL ... FROM PUBLIC, anon, authenticated` sobre toda função não-C de
`public`, e sua allowlist de GRANT **não reconcede nenhuma das quatro**.

Expressões de policy de RLS são avaliadas com os privilégios do **chamador**.

**EVIDENCE (local, transação revertida):**

```sql
REVOKE EXECUTE ON FUNCTION public.current_org() FROM anon, authenticated;
SET LOCAL ROLE authenticated;
SELECT count(*) FROM public.organizations;
→ ERROR:  permission denied for function current_org
```

**EVIDENCE (remoto, preflight read-only):** as quatro funções estão com
`authenticated EXECUTE = false` no backend Lovable; `service_role` mantém
EXECUTE. Confirma que essas migrations foram efetivamente aplicadas com esse
estado de privilégios.

**Alcance:** toda tabela cuja policy chama esses helpers — `organizations`,
`profiles`, `units`, `cycles`, `invitations`, `documents`, `risk_scores`,
`action_items`, `org_controls`, `subscriptions`, `subscription_events`,
`membership_invites`, `estrategia_messages`, `contextual_risk_reviews`,
`ergonomic_assessments`, `user_roles`, `gro_responsibilities`,
`participation_plans`, `preliminary_risks`. Explica plausivelmente por que o
remoto tem `units = 0`, `cycles = 0`, `responses = 0` e `documents = 0`.

### A correção (já existente, agora provada)

`20260824120000` roda depois (24/08 > 12/08) e reconcede as quatro a
`authenticated`, mantendo-as fechadas para `anon`. Nenhuma migration do Lovable
foi editada — a correção é exclusivamente por ordem forward-only.

### DECISION-A2-1 — Distinção que sustenta a correção

- **DECISION:** conceder EXECUTE a `authenticated` nos helpers de policy não é
  o mesmo que expô-los como RPC de negócio.
- **EVIDENCE:** sem EXECUTE, a policy não avalia e o acesso legítimo morre; com
  EXECUTE, o helper apenas devolve o tenant/papel do próprio chamador —
  informação que ele já obtém pelas tabelas que a policy libera.
- **SELECTED_APPROACH:** `EXECUTE` necessário para RLS ≠ superfície pública. Os
  quatro permanecem **negados para `anon`**, e a superfície `anon` de negócio
  segue sendo exatamente 4 RPCs.
- **REJECTED_APPROACH:** reescrever as policies para não chamar funções
  (inlining de `organization_id = (SELECT organization_id FROM profiles WHERE
  id = auth.uid())`) — exigiria reescrever ~30 policies e daria a
  `authenticated` SELECT direto em `profiles` dentro de cada policy, sem ganho.
- **RESIDUAL_RISK:** nenhum identificado além do já coberto por teste.

## A2.3 Storage documents — decisão humana aplicada

`STORAGE_UPDATE_DELETE_POLICY = DENY_BY_DEFAULT` (aprovado).

`origin/main` trouxe `docs_update_managers` e `docs_delete_managers`. Deixou de
ser abstenção e passou a exigir remoção explícita. Nova migration forward-only
`20260826120000` faz `DROP POLICY IF EXISTS` nas duas. As migrations do Lovable
**não** foram editadas.

Justificativa técnica: nenhum call site sobrescreve ou apaga objeto do bucket
`documents`. A fábrica versiona via `next_document_version`, criando novo
objeto e preservando o anterior — documento gerado é artefato de evidência, e
evidência não deve ser mutável pela interface do produto.

**Achado colateral relevante para o teste:** os dois verbos falham de formas
diferentes, e o teste reflete isso em vez de assumir simetria.
`UPDATE` é filtrado pela RLS (0 linhas, sem erro); `DELETE` levanta exceção do
próprio storage do Supabase (`Direct deletion from storage tables is not
allowed. Use the Storage API instead.`), que aborta a transação. A primeira
versão do teste assumia simetria e produziu 9 erros no replay — corrigida para
`throws_ok` no DELETE.

## A2.4 Dependências

Lovable alterou exatamente 4 pacotes. A Wave A.1 já os havia incorporado em
versão **igual ou superior dentro dos mesmos ranges semver**, então a resolução
preservou o estado local — sem downgrade e sem upgrade oportunista:

```text
@tanstack/react-router             ^1.170.32   (Lovable pedia ^1.170.27)
@tanstack/react-start              ^1.168.49   (Lovable pedia ^1.168.44)
@tanstack/router-plugin            ^1.168.35   (Lovable pedia ^1.168.30)
@lovable.dev/vite-tanstack-config  2.12.0      (pin exato, idêntico)
```

`bun.lock` regenerado (`--lockfile-only`) e `package-lock.json` revalidado:
ambos ficaram **idênticos ao HEAD** pré-merge, confirmando que a resolução não
introduziu drift.

## A2.5 Formatação de `src/integrations/supabase/types.ts`

O merge trouxe a versão do Lovable, gerada pelo CLI do Supabase e **não**
formatada com Prettier: o lint saltou de 0 para **1583 erros**, todos nesse
único arquivo (o resto do repositório manteve 0 erros e os 41 warnings do
baseline). A versão pré-merge era Prettier-compliant — o repositório tinha 0
erros em `d5896ec` e este arquivo não está no `.prettierignore`.

Aplicado `prettier --write` apenas nesse arquivo. Mudança puramente de
formatação; `typecheck` e `build` seguem passando. Restaura a convenção do
próprio repositório em vez de mascarar com ignore.

## A2.6 Migrations

```text
MIGRATIONS_BEFORE  35
MIGRATIONS_AFTER   38
```

- **+2 incorporadas do Lovable, sem edição:**
  `20260812202238_d3b4e545-3364-4116-8da9-2a399c54dca3.sql`,
  `20260812202312_ffebfba5-a55d-450e-a46b-69729a3bbfa3.sql`
- **+1 nova forward-only:**
  `20260826120000_a2_storage_documents_deny_by_default.sql`
  SHA-256 (LF) `bf2528f43f316f7927e3b28ad5a8364a1f6785e0afc69b9c0caa9c90a53b8775`

## A2.7 Testes executados na cadeia combinada

| Camada | Resultado |
|---|---|
| DB rebuild (38 migrations + seed) | PASS |
| pgTAP | **15 arquivos · 299 asserções · 0 falhas** (274 → +25) |
| Smoke funcional de API | **28/28** PASS |
| Typecheck | PASS |
| Lint | 0 erros · 41 warnings (baseline) |
| Unit | 257 PASS |
| Build | PASS |

Teste novo: `14_a2_combined_lineage.test.sql` (25 asserções) —
helpers de policy executáveis por `authenticated` (as quatro, uma a uma, mais a
asserção genérica de que **zero** funções citadas em policy ficam sem EXECUTE);
helpers **negados** para `anon`; RLS de ponta a ponta com `lives_ok` em 6
tabelas protegidas (prova comportamental, não de catálogo) mais confirmação de
que o isolamento continua valendo e não é só ausência de erro; superfície `anon`
de negócio exatamente as 4 RPCs; storage `documents` deny-by-default provado por
comportamento real (UPDATE não altera, DELETE é rejeitado, objeto permanece
intacto, leitura legítima continua funcionando).

Nota: `07_gro_readiness` passou sem alteração apesar de o Lovable ter renomeado
as policies de GRO (`gro_resp_member_upsert` → `gro_resp_managers_write` etc.) —
o teste valida comportamento, não nomes de policy.

## A2.8 Dívida aberta

1. Branch mantém prefixo histórico `fibt`.
2. Wave B-XL parkeada em `wip/wave-b-xl` @ `9c792cf`, não validada.
3. `compute_cycle_risk` preservada; substituição é da Wave C.
4. `documents.organization_id` sem FK (trigger cobre o caso prático).
5. Redução de privilégio de `service_role` pendente de inventário de call sites.
6. **O backend Lovable remoto continua com o defeito dos helpers de policy.**
   Confirmar o bug não autorizou corrigi-lo: nenhum GRANT, REVOKE, DROP POLICY
   ou runtime gate remoto foi executado. A correção chega pela aplicação
   controlada da cadeia, sob gate próprio.
7. Ledger de migrations remoto divergente, a reconciliar sem `migration repair`
   cego.
8. Não está provado se o Lovable aplica migrations automaticamente no merge.

## A2.9 Estado ao fim de A.2

```text
WAVE                    A.2-XL
STATUS                  PASS
MIGRATIONS              38
PGTAP                   15 arquivos · 299 asserções · PASS
SMOKE_API               28/28 PASS
PRODUCTION_TOUCHED      false
LOVABLE_DB_TOUCHED      false
MERGE_MAIN_EXECUTED     false
DEPLOY_EXECUTED         false
NEXT                    TRACK_S_ENVIRONMENT_PROVISIONING
```

---

# TRACK S — RC1 SYNTHETIC/STAGING ENVIRONMENT READINESS

**Timestamp:** 27/08/2026 · **Baseline:** `68ecdf3` (Wave A.2, PR #16 CLEAN)

Preparação técnica para um backend remoto **novo e isolado** de demonstração.
Mesmo código, mesmas migrations, mesmo RLS, mesmas RPCs, mesmo Auth, mesmo
modelo de tenant. Só os dados são sintéticos.

## S.1 Achado P0 — TRUNCATE ignorando RLS em todas as tabelas

O item de maior consequência desta wave não estava no escopo pedido: apareceu
porque o script de postflight conta **todos** os privilégios de tabela, e não
apenas os quatro de DML.

```text
36 tabelas de public concediam a anon E a authenticated:
    TRUNCATE, REFERENCES, TRIGGER
216 grants no total
```

**Explorabilidade comprovada, não inferida:**

```sql
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"<usuario de um tenant>", ...}';
TRUNCATE public.responses;
→ TRUNCATE TABLE
→ contagem de respostas: 0
```

`TRUNCATE` **ignora RLS por completo**. Qualquer usuário autenticado, de
qualquer tenant, podia apagar numa instrução todas as respostas de todos os
tenants, todas as atribuições de papel (`user_roles` → colapso de autorização),
toda a base comercial (`leads`) e as outras 33 tabelas. Derrota simultaneamente
isolamento de tenant, privacidade de `responses` e proteção de `user_roles` — os
três invariantes centrais das waves anteriores.

### Causa-raiz, e por que passou por três waves verdes

Uma entrada de `pg_default_acl` do Supabase concede `Dxtm`
(TRUNCATE, REFERENCES, TRIGGER, MAINTAIN) a `anon`/`authenticated` para toda
tabela criada em `public`. A migration `20260805120000` fez corretamente o
privilégio mínimo de SELECT/INSERT/UPDATE/DELETE, e o teste regressivo
`00_grants_precondition` verificava exatamente **esses quatro tipos**. O
controle existia, estava verde, e media a coisa errada.

### DECISION-S-1 — Revogação cirúrgica + bloqueio de regressão

- **SELECTED_APPROACH:** `20260827130000` revoga os três privilégios em todas as
  tabelas de `public` para `anon` e `authenticated`, e usa
  `ALTER DEFAULT PRIVILEGES ... REVOKE ... ON TABLES` para que tabelas futuras
  também nasçam limpas.
- **EVIDENCE de que a segunda parte funciona:** verificado antes de escrever —
  ao contrário do caso de **funções** (onde a mesma construção é comprovadamente
  inócua, ver PASSO 3 de `20260824120000`), para **tabelas** ela funciona,
  porque aqui a concessão vem de entrada explícita de `pg_default_acl` e não do
  ACL padrão embutido. Tabela criada após a migration nasce sem grant algum para
  `anon`/`authenticated`.
- **REJECTED_APPROACH:** revogar apenas nas tabelas sensíveis conhecidas
  (`responses`, `user_roles`, `leads`) — deixaria 33 tabelas truncáveis e
  repetiria o erro de medir uma lista escolhida a dedo em vez do universo.
- **RESIDUAL_RISK:** tabela criada por `supabase_admin` (painel do Supabase ou
  agente da plataforma) usa a entrada de default privileges **daquele** papel.
  Ajustá-la exige ser membro de `supabase_admin`, o que não é garantido em todo
  ambiente — tentado sob guarda, com `RAISE NOTICE` em caso de falta de
  privilégio. Registrado como dívida.
- `service_role` intocado (decisão D1 da Wave A).

**Este defeito está vivo no backend Lovable remoto hoje.** O preflight anterior
já havia reportado "anon e authenticated ainda possuem privilégios table-level
amplos … TRUNCATE REFERENCES TRIGGER"; o que faltava era dimensionar o impacto.
Nada foi corrigido remotamente — proibido nesta wave.

## S.2 Contrato de ambiente — derivado, sem segunda fonte de verdade

Já existia contrato canônico (`VITE_PRODUCT_STAGE` + flags fail-closed em
`src/lib/flags.ts`). Em vez de introduzir `APP_ENVIRONMENT` e
`DATA_CLASSIFICATION` como variáveis independentes — que alguém poderia
configurar em contradição com o estágio —, o vocabulário do banco passou a ser
**derivado** do estágio:

```text
demo_sintetica → environment_class=DEMO       · data_classification=SYNTHETIC
piloto         → environment_class=TEST       · data_classification=REAL
producao       → environment_class=PRODUCTION · data_classification=REAL
```

`productStageFrom` já era fail-closed: valor ausente ou inválido resolve para
`demo_sintetica`, o estágio mais restritivo.

## S.3 Fronteira de efeitos colaterais reais

`src/lib/external-effects.ts` — ponto único para e-mail, SMS/WhatsApp, cobrança,
webhook de cliente e integração corporativa. Fail-closed em três níveis:
estágio ausente/inválido → DEMO → bloqueado; DEMO ou TEST → bloqueado;
PRODUCTION sem `FLAG_EXTERNAL_EFFECTS=true` → bloqueado.

`assertExternalEffectAllowed` **lança** em vez de retornar `false`,
deliberadamente: um call site que esqueça de checar o retorno não dispara o
efeito por omissão.

Complementa, não substitui, `assert_real_side_effect_allowed()` no banco. As duas
protegem coisas diferentes: a do banco impede que um **tenant** sintético origine
efeito real; esta impede que um **ambiente** de demonstração o origine, inclusive
por caminho que não passe pelo banco (um webhook recebido, um envio direto).

Ligado ao `/api/billing/webhook`, com checagem independente de `flags.billing` —
são dois controles distintos (ambiente vs. feature), e depender só do segundo já
se provou frágil.

## S.4 Terceiro tenant sintético

`20260827120000` acrescenta **Nexa Digital** (tecnologia, 2 unidades, 5 setores,
ciclo COPSOQ médio), completando os três cenários do Master Execution Document.

Com dois tenants a matriz de isolamento prova A↛B e B↛A; com três, prova também
que a coexistência de um terceiro não vaza para nenhum dos outros — que é a
forma real do problema num SaaS multi-tenant.

**Escopo limitado a domínio, não a ciência.** Organização, unidades, setores,
ciclo, usuário e papel. **Zero respostas, zero scores, zero risco.** Fabricar
resultado científico para preencher dashboard é o que o contrato proíbe; a
geração verdadeira (respostas sintéticas → submit real → scorer canônico →
agregação k-anônima) é da Wave B.

## S.5 Correção de infraestrutura de teste — encoding

A primeira asserção que comparou literal acentuado (`Aurora Logística…`) falhou.
O dado estava correto: o PowerShell converte texto para a codepage do console ao
escrever no stdin do `psql`, corrompendo acentos na entrada. Corrigido na origem
em `scripts/run-pgtap.ps1` (UTF-8 em `[Console]::OutputEncoding` e
`$OutputEncoding`, restaurados ao fim). O runner bash usado no CI não é afetado
(Linux é UTF-8 nativo).

Segunda correção de arnês: as asserções de catálogo do teste 16 mediam também as
views que a **própria pgTAP** cria em `public` dentro da transação
(`tap_funky`, `pg_all_foreign_keys`). Escopadas para tabelas da aplicação
(`relkind='r'`, excluindo relações de extensão) — mesma disciplina já usada em
`10_execute_allowlist` para funções.

## S.6 Migrations

```text
MIGRATIONS_BEFORE  38
MIGRATIONS_AFTER   40
```

| Arquivo | Propósito | SHA-256 (LF) |
|---|---|---|
| `20260827120000_track_s_synthetic_tenant_nexa.sql` | terceiro tenant sintético | `87cd7b2fac33012e1a0f9ce112e0c915af4ea90b5d2988ecad0c914516ef2417` |
| `20260827130000_revoke_truncate_references_trigger.sql` | **P0** TRUNCATE/REFERENCES/TRIGGER | `e0a160a249f7dde160573351be40baca87e69580d124c8005d24de3ba35fdb0a` |

## S.7 Testes executados

| Camada | Resultado |
|---|---|
| DB rebuild (40 migrations + seed) | PASS |
| pgTAP | **17 arquivos · 336 asserções · 0 falhas** (322 → +14) |
| Smoke de API | **28/28** PASS |
| Postflight Track S (read-only, contra o stack local) | **23/23** PASS |
| Typecheck | PASS |
| Lint | 0 erros · 41 warnings (baseline) |
| Unit | **270** PASS (22 arquivos, +13) |
| Build | PASS |

Testes novos: `15_track_s_readiness.test.sql` (23), `16_truncate_privilege.test.sql`
(14), `src/lib/external-effects.test.ts` (13).

Destaque de `15`: prova que o **caminho real de signup** (`create_sst_organization`,
usado por `src/lib/signup.ts`) também produz `SYNTHETIC/DEMO` num ambiente de
demonstração. Testar só o trigger com `INSERT` direto não bastava — sem isso, um
cadastro comum no RC1 público criaria tenant marcado como real.

## S.8 Pacote de provisionamento remoto (preparado, NÃO executado)

Arquivos: `.env.track-s.example`, `scripts/postflight-track-s.mjs`.

O script de postflight **não tem backend padrão por design** — sem
`TRACK_S_DB_URL` explícito ele se recusa a rodar, e recusa URL que aponte para o
projeto histórico. Somente-leitura imposta pelo servidor via
`PGOPTIONS=-c default_transaction_read_only=on`, garantia mais forte que confiar
no texto do SQL.

### Runbook

```bash
# 1. HUMANO: criar projeto Supabase novo (região BR), guardar a senha do DB
# 2. HUMANO: preencher .env a partir de .env.track-s.example
# 3. Vincular e aplicar a cadeia canônica
supabase link --project-ref <NOVO_REF>
supabase db push                      # 40 migrations

# 4. Declarar o ambiente e semear (uma instrução, atômica e fail-closed)
psql "$TRACK_S_DB_URL" -c "SELECT public.bootstrap_synthetic_environment();"

# 5. Postflight read-only
TRACK_S_DB_URL="postgresql://postgres:<senha>@<host>:5432/postgres" \
  node scripts/postflight-track-s.mjs      # espera 23/23 PASS

# 6. Build e deploy do frontend apontando para o novo backend
npm run build
```

Preflight antes do passo 3: confirmar que o projeto é **novo** (zero
organizações, zero usuários). Postflight: os 23 checks.
Rollback: o projeto é descartável — em caso de falha, recriar em vez de
consertar. É a vantagem principal do Track S sobre o Track P.

**`bootstrap_synthetic_environment()` nunca deve ser executada no backend
persistente atual.** Ela abortaria pelo preflight (as 2 organizações existentes
ficam `REAL`), mas a proibição é operacional, não apenas técnica.

## S.9 Dívida aberta

1. `RLS_HELPER_RPC_SURFACE=OPEN_DEBT_REAL_GATE` — `current_org`, `has_role`,
   `has_any_role`, `gate_enabled` precisam de `EXECUTE` para `authenticated`
   porque as policies os avaliam no contexto do chamador. Antes de dado real,
   revisar mover helpers para schema não exposto ou solução equivalente. Não
   bloqueia o Track S.
2. Default privileges de `supabase_admin` podem não ter sido ajustáveis (S.1).
3. Backend Lovable remoto continua com o defeito de TRUNCATE **e** com o defeito
   dos helpers de policy da Wave A.2.
4. Branch com prefixo histórico `fibt`; Wave B parkeada em `wip/wave-b-xl`.
5. `documents.organization_id` sem FK; `service_role` sem redução de privilégio;
   `compute_cycle_risk` aguardando Wave C.

## S.10 Estado ao fim do Track S

```text
WAVE                             TRACK-S-XL
STATUS                           STOP_REMOTE_GATE (tudo local concluído)
MIGRATIONS                       40
PGTAP                            17 arquivos · 336 asserções · PASS
POSTFLIGHT_SCRIPT                23 checks · PASS contra stack local
PRODUCTION_TOUCHED               false
LOVABLE_CURRENT_BACKEND_TOUCHED  false
MERGE_MAIN_EXECUTED              false
DEPLOY_EXECUTED                  false
NEXT                             TRACK_S_REMOTE_PROVISIONING
```

---

## TRACK S — S.11 Isolamento de credencial e mode `track-s`

**Timestamp:** 27/08/2026. Nenhuma credencial real envolvida nesta etapa.

### Auditoria de exposição de env no bundle

Inspeção de `node_modules/@lovable.dev/vite-tanstack-config/dist/index.js`:

```js
const loadedEnv = loadEnv(mode, process.cwd(), "VITE_");            // ~708
for (...) envDefine[`import.meta.env.${key}`] = JSON.stringify(value);
let config = { define: envDefine, ... };
if (options.vite) config = mergeConfig(config, options.vite);       //  741
```

**Conclusão 1 — não há injeção indiscriminada.** Somente variáveis com prefixo
`VITE_` são injetadas. `TRACK_S_DB_URL`, senha de banco e chave `service_role`
não têm esse prefixo e, por construção, não alcançam o bundle.

### DEFEITO ENCONTRADO — `define` do projeto sobrescrevia o env do mode

**Conclusão 2:** `options.vite.define` é mesclado **depois** de `envDefine`, e em
`mergeConfig` o segundo argumento vence. A versão anterior do `vite.config.ts`
resolvia `VITE_SUPABASE_URL` a partir de `process.env` apenas — e `process.env`
**não** é populado por arquivos `.env` (quem faz isso é o `loadEnv` do Vite).

Consequência: `vite build --mode track-s` carregaria `.env.track-s.local` e, em
seguida, o `define` do projeto substituiria a URL pelo **fallback codificado, que
é o backend Lovable de produção**. O bundle "de demonstração" apontaria
silenciosamente para o backend real, com usuários e leads persistentes.

**Comprovado na prática:** o primeiro `npm run build:track-s`, sem
`.env.track-s.local`, foi barrado pelo guard de projeto histórico — porque o
`.env` do repositório é carregado em **qualquer** mode pelo Vite e forneceu a URL
de produção.

### DECISION-S-2 — Origem única e fail-closed no Track S

- **SELECTED_APPROACH:** no mode `track-s`, as duas variáveis públicas são lidas
  **exclusivamente** de `.env.track-s.local`, com leitura direta do arquivo. Sem
  fallback, sem herança de `.env`. Ausência de qualquer uma → build falha.
  Guard adicional: URL apontando para o projeto histórico → build falha.
- **EVIDENCE do risco de mistura:** `loadEnv` mescla
  `.env` + `.env.local` + `.env.<mode>` + `.env.<mode>.local`. Com precedência,
  o arquivo do mode ganha — mas uma chave **omitida** nele seria herdada
  silenciosamente do `.env`, produzindo bundle misto (URL do Track S com key de
  produção, ou o inverso). Isso é pior que erro, porque parece funcionar.
- **REJECTED_APPROACH:** confiar na precedência do `loadEnv`. Resolve o caso
  completo e falha no caso parcial, que é o mais provável na prática.
- **Modes existentes:** resolução preservada, fallback preservado. `track-s` não
  é mode padrão de nada.

### Verificação executada

| Verificação | Resultado |
|---|---|
| `build:track-s` sem o arquivo | **FALHA** com mensagem de variável ausente (sem fallback) |
| `build:track-s` com URL do projeto histórico | **FALHA** com mensagem de projeto errado |
| `build` padrão | PASS (comportamento inalterado) |
| Typecheck / Lint | PASS · 0 erros, 41 warnings (baseline) |

Prova de bundle, com arquivo de valores **falsos** (`ref` fictício, senha
`SENHAFALSA`), inspecionando 180 arquivos de `.output`:

```text
ref do Track S no bundle          11 arquivos   (bundle aponta para o Track S)
ref de PRODUÇÃO no bundle          0 arquivos   (nenhum vazamento de fallback)
senha de banco no bundle           0
"postgresql://" no bundle          0
nome TRACK_S_DB_URL no bundle      0
chave sb_secret_ real no bundle    0
```

As 6 ocorrências de `sb_secret_` no bundle são o **literal de prefixo** em
`isNewSupabaseApiKey` (`src/integrations/supabase/client.ts`), não valores —
confirmado por busca de `sb_secret_` seguido de 8+ caracteres: zero.

Arquivo de teste e `.output` removidos ao fim. Nenhum valor foi impresso.

### Preflight mascarado

`scripts/preflight-track-s-env.mjs` (`npm run preflight:track-s`) reporta apenas
booleanos mais os **6 últimos caracteres** do project ref. Validado nos dois
sentidos:

```text
caso coerente     → todos true · RESULT=PASS
caso adversarial  → TRACK_S_DB_HOST_MATCH=false
                    NO_SERVICE_ROLE_IN_VITE=false
                    NO_DB_SECRET_IN_VITE=false
                    e lista os NOMES das chaves ofensoras (nunca os valores)
```

Também verifica se o arquivo está rastreado no index — um arquivo já rastreado
venceria o `.gitignore`, e só `check-ignore` não detectaria isso.

### Scripts

Seguindo a convenção existente (`build:dev`):

```text
npm run preflight:track-s    node scripts/preflight-track-s-env.mjs
npm run build:track-s        vite build --mode track-s
npm run dev:track-s          vite dev   --mode track-s
```

`npm run build -- --mode track-s` é equivalente e funciona (o script `build` é
`vite build`, e o npm repassa os argumentos).
