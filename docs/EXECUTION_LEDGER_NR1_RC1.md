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
