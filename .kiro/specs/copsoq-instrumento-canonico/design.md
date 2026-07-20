# Documento de Design

## Overview

Este design fecha o bloqueador P0 "Instrumento canônico governado" **sem
reescrever** a infraestrutura da Onda 1. Ele estende quatro camadas já
existentes:

1. **Schema** (`src/lib/instruments/types.ts`) — permanece intocado no shape;
   ganha uma camada de **validação adicional** (fora do Zod) específica para
   manifestos COPSOQ II.
2. **Registry** (`src/lib/instruments/registry.ts`) — ganha novas funções de
   validação de governança (licença, conteúdo não-placeholder, approvals
   distintos, invalidação por release hash) que se somam ao
   `assertUsableForRealCampaign` existente, sem alterar sua assinatura.
3. **Banco** (`cycles`, `instrument_*`) — ganha uma coluna aditiva
   `cycles.instrument_version_id` (nullable) e uma evolução do
   `submit_response` que passa a resolver a whitelist de itens a partir dessa
   coluna quando presente, com **fallback para o comportamento atual**
   (enum `cycle_instrument` + whitelist hardcoded) quando ausente. Isso
   preserva 100% dos ciclos existentes.
4. **Renderer** (`src/routes/respond.$token.tsx`) — para o fluxo COPSOQ, deixa
   de importar `DEMO_INSTRUMENT` diretamente e passa a resolver o manifesto a
   partir do `instrument_version_id` retornado por `invitation_lookup`. O
   fluxo SRQ-20 (`Srq20Flow`) **não é tocado** — continua com seu próprio
   caminho de dados, conforme já isolado pelo ADR de anti-correlação de
   instrumentos.

O conteúdo científico real do COPSOQ II (itens, enunciados, escalas) **não é
criado por este design**. O design define a estrutura, o pipeline de
validação e o processo de carregamento de um manifesto real quando a licença
estiver disponível. Onde exemplos de manifesto aparecem abaixo, eles são
apenas para ilustrar a forma dos dados — os valores concretos de
`license.holder`, `license.source`, textos de item etc. serão preenchidos
pelo curador do instrumento a partir da fonte licenciada, não pelo agente de
engenharia.

### Fora de escopo

- Conteúdo oficial do COPSOQ II (itens, enunciados, escalas, regras de
  scoring publicadas) — depende de licença legal, fora do repositório.
- Alteração do `InstrumentManifestSchema` — Requirement 2.1 exige que o
  manifesto real valide contra o schema **existente**, sem modificá-lo.
- UI de administração para gerenciar aprovações/licenças — os Approval_Records
  e License_Evidence são fornecidos via manifesto (código) nesta fase; uma UI
  de curadoria fica para trabalho futuro.
- Migração de dados de ciclos `srq20` para o Instrument Registry — Requirement
  7.3 e o whitelist SRQ-20 permanecem no caminho hardcoded existente.

## Architecture

```mermaid
flowchart TD
    subgraph Curadoria["Curadoria (fora do agente de engenharia)"]
        LIC["Licença COPSOQ II\n(evidência formal)"]
        CONTEUDO["Conteúdo oficial\n(itens/escalas/dimensões)"]
    end

    LIC --> MANIFEST
    CONTEUDO --> MANIFEST["COPSOQ_II_Manifest\n(InstrumentManifest)"]

    MANIFEST --> SCHEMA["InstrumentManifestSchema.parse\n(types.ts, inalterado)"]
    SCHEMA --> GOV["assertCopsoqGovernanceRules\n(NOVO, registry.ts)"]
    GOV -->|"draft → in_review → production_approved"| STATUSFLOW["Máquina de status\n(assertStatusTransition, NOVO)"]

    STATUSFLOW --> HASH["computeReleaseHash\n(releaseHash.ts, inalterado)"]
    HASH --> APPROV["Approval_Records\n(≥2 revisores distintos\napós hash atual)"]

    APPROV -->|"production_approved"| MIRROR["Espelho no banco\ninstrument_definitions/versions/..."]
    MIRROR --> BINDING["cycles.instrument_version_id\n(NOVO, coluna aditiva)"]

    BINDING --> REALGATE["assertUsableForRealCampaign\n(inalterado, chamado na abertura do ciclo)"]
    BINDING --> LOOKUP["invitation_lookup\n(estendido: retorna instrument_version_id)"]
    LOOKUP --> RENDERER["Respondent_Renderer\nresolve manifesto pelo version_id"]
    RENDERER --> SUBMIT["submit_response\n(whitelist por instrument_version_id\ncom fallback legado)"]

    style Curadoria fill:#fef3c7,stroke:#d97706
```

### Decisões-chave

**D1 — Validação de governança fica FORA do `InstrumentManifestSchema`
compartilhado.** O schema Zod é usado tanto pelo `DEMO_INSTRUMENT` quanto por
qualquer manifesto real. Regras como "license.holder não pode ser o
placeholder de demo" ou "exigir ≥2 approvals distintos para
production_approved" são específicas de manifestos COPSOQ II (ou de qualquer
manifesto não-demo) e comparam contra valores de _outro_ objeto
(`DEMO_INSTRUMENT`) ou envolvem lógica de transição de estado — algo que
`superRefine` não expressa bem de forma reutilizável. Design: uma função pura
`assertGovernanceRules(manifest, opts)` em `registry.ts`, chamada
explicitamente pelo fluxo de promoção de status, não pelo `validateManifest`
genérico (que continua validando **apenas** a forma estrutural, para não
quebrar o uso do schema pelo `DEMO_INSTRUMENT`).

**D2 — `cycles.instrument_version_id` é aditiva e nullable.** Não se altera o
enum `cycle_instrument` nem se remove a coluna `instrument`. Ciclos existentes
continuam funcionando exatamente como hoje (instrument_version_id = NULL). Um
ciclo só passa a apontar para um manifesto real do Registry quando
explicitamente vinculado. `submit_response` e `invitation_lookup` passam a
checar `instrument_version_id IS NOT NULL` primeiro; se nulo, caem no
comportamento legado (enum + whitelist hardcoded). Isso satisfaz
Requirement 5.4 sem quebrar nada.

**D3 — Fallback explícito e não-silencioso no Renderer.** Requirement 5.2
exige que, se a versão vinculada não for encontrada no Registry, o
`Respondent_Renderer` mostre erro em vez de renderizar `DEMO_INSTRUMENT`. Como
hoje o fluxo COPSOQ _é_ literalmente `DEMO_INSTRUMENT`, a migração é: quando
`instrument_version_id` é NULL (ciclos legados/demo), o renderer usa
`DEMO_INSTRUMENT` explicitamente (comportamento atual, preservado). Quando
`instrument_version_id` está presente mas não resolve no Registry, é erro
duro. Isso é uma distinção de dois casos diferentes (ausência intencional de
binding vs. binding quebrado), não um fallback silencioso.

**D4 — Golden tests de paridade manifesto↔banco usam introspecção via RPC de
leitura, não acesso direto à função SQL do `submit_response`.** Para testar
que a whitelist do banco corresponde aos ids de item do manifesto (Requirement
4.4) sem duplicar a lógica de parsing de `pg_get_functiondef`, adiciona-se uma
função de leitura `instrument_version_item_ids(_version_id uuid) RETURNS
text[]` que lê os ids de `instrument_items` para uma versão. O golden test
compara esse array com `manifest.items.map(i => i.id)`. Isso testa a
paridade "dados no banco ↔ manifesto", que é o que a Onda de produção
(promoção) realmente popula — evitando parsear SQL dinamicamente em teste.

## Components and Interfaces

### 1. `src/lib/instruments/copsoqGovernance.ts` (NOVO)

Módulo dedicado à governança específica de manifestos não-demo (COPSOQ II e
qualquer manifesto real futuro), mantendo `types.ts` e `registry.ts`
enxutos.

```ts
import type { InstrumentManifest, InstrumentStatus, Approval } from "./types";
import { DEMO_INSTRUMENT } from "./demo-instrument";
import { computeReleaseHash } from "./releaseHash";

/** Valores placeholder do manifesto de demonstração — nunca válidos para um
 * manifesto real em status != "draft". */
export const DEMO_LICENSE_PLACEHOLDERS = {
  holder: DEMO_INSTRUMENT.license.holder, // "Instituto Felicidade Para Todos"
  source: DEMO_INSTRUMENT.license.source, // texto autoral de demo
  name: DEMO_INSTRUMENT.license.name, // "Autoral — demonstração"
};

/** Papéis operacionais do sistema que NÃO contam como revisão científica. */
export const NON_SCIENTIFIC_ROLES = ["admin", "manager", "owner", "viewer", "dpo"] as const;

export class GovernanceViolation extends Error {
  constructor(
    message: string,
    public readonly code: string,
  ) {
    super(message);
  }
}

/** Requirement 1: evidência de licença estruturada e não-placeholder. */
export function assertLicenseEvidence(m: InstrumentManifest): void;

/** Requirement 2.2/2.3: rejeita reuso de conteúdo do DEMO_INSTRUMENT e texto
 * autogerado no padrão "{label}: {help}". */
export function assertNotDemoContent(m: InstrumentManifest): void;

/** Requirement 2.4: toda entrada nova do changelog deve referenciar a fonte
 * licenciada (comparado à entrada anterior de changelog para o mesmo manifesto). */
export function assertChangelogReferencesLicense(
  manifest: InstrumentManifest,
  newEntry: string,
): void;

/** Requirement 3.1/3.3/3.5: valida approvals suficientes e com papel científico
 * para permitir transição a "production_approved". */
export function assertApprovalsSufficient(m: InstrumentManifest): void;

/** Requirement 3.4: approvals cujo `date` é anterior ao momento em que o
 * releaseHash atual passou a existir são considerados inválidos. Como o
 * manifesto não armazena "hash no momento da aprovação" nativamente, este
 * módulo mantém esse dado no changelog (ver Data Models) e o valida aqui. */
export async function assertApprovalsMatchCurrentHash(m: InstrumentManifest): Promise<void>;

/** Função de alto nível chamada antes de qualquer transição de status.
 * Lança GovernanceViolation com código específico em caso de falha. */
export async function assertStatusTransitionAllowed(
  manifest: InstrumentManifest,
  from: InstrumentStatus,
  to: InstrumentStatus,
): Promise<void>;
```

Nenhuma dessas funções é chamada implicitamente por `validateManifest` (que
continua sendo apenas o `InstrumentManifestSchema.parse`). Elas são chamadas
explicitamente pelo processo de promoção de status (script/rotina de
curadoria) e pelos testes de governança.

### 2. `src/lib/instruments/registry.ts` (ESTENDIDO, sem breaking changes)

```ts
// Assinatura existente preservada:
export function assertUsableForRealCampaign(code: string): InstrumentManifest;

// NOVO — resolve por instrument_version_id em vez de code, usado pelo
// binding ciclo→versão (Requirement 5.5). Reusa a mesma lógica de gate.
export function assertVersionUsableForRealCampaign(versionId: string): InstrumentManifest;

// NOVO — resolve um manifesto pelo id de versão (id do InstrumentManifest.id
// OU, quando o manifesto vier do banco, o instrument_versions.id espelhado).
export function getInstrumentByVersionId(versionId: string): InstrumentManifest | undefined;

// NOVO — registra manifestos adicionais no registry in-memory (usado para
// registrar o COPSOQ_II_Manifest quando o conteúdo real estiver disponível,
// sem alterar o array MANIFESTS diretamente em código de produção espalhado).
export function registerInstrument(m: InstrumentManifest): void;
```

`MANIFESTS` deixa de ser um array fixo de 1 elemento; passa a ser mutável via
`registerInstrument`, mas ainda inicializado só com `DEMO_INSTRUMENT`. Isso
permite que um futuro `copsoq-ii-manifest.ts` (análogo a
`demo-instrument.ts`, populado pelo curador quando a licença existir) se
registre no Registry sem alterar `registry.ts` a cada nova versão.

### 3. Migration `cycles.instrument_version_id` (NOVA, aditiva)

Nova migration `supabase/migrations/<timestamp>_cycle_instrument_version_binding.sql`:

- `ALTER TABLE public.cycles ADD COLUMN instrument_version_id uuid REFERENCES public.instrument_versions(id) ON DELETE SET NULL;`
- Índice `idx_cycles_instrument_version`.
- Função `public.instrument_version_item_ids(_version_id uuid) RETURNS text[]`
  para paridade banco↔manifesto em golden tests (D4).
- Função `public.instrument_version_status(_version_id uuid) RETURNS
instrument_status` — leitura auxiliar usada pelo `submit_response`
  estendido (Requirement 7.4) para checar se o status mudou após a abertura
  do ciclo.

### 4. `submit_response` (ESTENDIDO, com fallback legado)

Pseudocódigo da nova lógica de resolução de whitelist (substitui apenas o
bloco de resolução de `allowed_keys`, mantendo rate limit, validação
estrutural e insert intactos):

```
SELECT id, instrument, instrument_version_id INTO cyc FROM cycles WHERE id = inv.cycle_id;

IF cyc.instrument_version_id IS NOT NULL THEN
  -- Caminho novo: instrumento governado.
  SELECT status INTO v_status FROM instrument_versions WHERE id = cyc.instrument_version_id;
  IF v_status IS DISTINCT FROM 'production_approved' THEN
    RAISE EXCEPTION 'instrument_not_approved: versão vinculada não está aprovada para produção';
  END IF;
  allowed_keys := ARRAY(SELECT item_id FROM instrument_items WHERE version_id = cyc.instrument_version_id);
  -- valores validados contra normalizedRange do manifesto (0..100 hoje; genérico
  -- via instrument_versions.scoring->>'normalizedRange' se necessário).
ELSE
  -- Caminho legado (comportamento atual, inalterado):
  is_srq := (cyc.instrument::text = 'srq20');
  allowed_keys := CASE WHEN is_srq THEN srq_keys ELSE demo_keys END;
END IF;
```

Isso implementa Requirement 7.3 (whitelist pelo `instrument_version_id`) e
Requirement 7.4 (rejeita submissões se o status da versão mudou para algo
diferente de `production_approved` após a abertura), **sem** alterar o
comportamento para nenhum ciclo hoje existente (todos têm
`instrument_version_id NULL`).

### 5. `invitation_lookup` (ESTENDIDO)

Adiciona a coluna `instrument_version_id uuid` ao `RETURNS TABLE` (via
`c.instrument_version_id`). Campo adicional, não remove nenhum campo
existente — chamadas atuais do cliente que fazem destructuring posicional ou
por nome continuam funcionando (Supabase RPC retorna objeto por nome de
coluna).

### 6. `src/routes/respond.$token.tsx` (MODIFICADO — apenas fluxo COPSOQ)

```ts
type Lookup = {
  // ...campos existentes...
  instrument_version_id: string | null; // NOVO
};

function RespondPage() {
  // ...
  if (lookup.instrument === "srq20") {
    return <Srq20Flow ... />; // INTOCADO
  }

  // NOVO: resolve o manifesto a partir do binding, com distinção clara
  // entre "sem binding" (usa demo, comportamento atual) e "binding quebrado"
  // (erro duro — Requirement 5.2).
  if (lookup.instrument_version_id) {
    const manifest = getInstrumentByVersionId(lookup.instrument_version_id);
    if (!manifest) {
      return <Centered tone="error">
        O instrumento vinculado a esta avaliação não foi encontrado.
        Contate o administrador da organização.
      </Centered>;
    }
    return <CopsoqFlow lookup={lookup} token={token} manifest={manifest} onDone={...} />;
  }

  // Sem binding: comportamento atual (demo sintética).
  return <CopsoqFlow lookup={lookup} token={token} manifest={DEMO_INSTRUMENT} onDone={...} />;
}
```

`CopsoqFlow` passa a receber `manifest: InstrumentManifest` como prop em vez
de importar `DEMO_INSTRUMENT` no topo do módulo. `DIMENSIONS`, `INVERTED_KEYS`
e `SCALE` (hoje constantes de módulo) tornam-se derivadas de `manifest` dentro
do componente (`useMemo`). Isso satisfaz Requirement 5.1 e 5.3 e mantém 100%
de compatibilidade visual/funcional quando `manifest === DEMO_INSTRUMENT`
(caso hoje universal).

> Nota de fetch: como o manifesto real pode não estar disponível apenas via
> import estático (pode vir do banco quando `getInstrumentByVersionId` for
> estendido para consultar `instrument_versions.manifest` jsonb), a assinatura
> de `getInstrumentByVersionId` é `Promise`-compatível no design, mas para o
> caso `demo`/in-memory atual retorna síncrono. O componente trata ambos via
> `useEffect` + estado de carregamento, análogo ao `invitation_lookup` atual.

## Data Models

### Extensão do `InstrumentManifest` (nenhuma mudança de schema)

Nenhum campo novo é adicionado ao `InstrumentManifestSchema`. Os dados de
governança adicionais necessários (Requirement 3.4 — hash no momento de cada
aprovação) são derivados, não armazenados como novo campo solto:

- Cada `Approval_Record` (`ApprovalSchema`) já tem `date`. A regra de
  invalidação por mudança de hash (3.4) é resolvida comparando a **posição do
  approval no array** com entradas de `changelog` que registram o
  `Release_Hash` vigente em cada ponto no tempo (Requirement 6.1 já exige
  isso: toda transição para `production_approved` registra o release hash no
  changelog). Convenção adotada: toda vez que o núcleo científico mudar
  (nova versão/hash), a primeira entrada do changelog daquela mudança deve
  ter o formato `"<version> — release_hash:<hash> — ..."`. `
assertApprovalsMatchCurrentHash` computa o hash atual via
  `computeReleaseHash(m)` e verifica que existe uma entrada de changelog com
  esse hash cuja posição no array é **anterior** a todos os approvals sendo
  considerados válidos; approvals cujo `date` precede a entrada de changelog
  do hash atual são tratados como inválidos para fins de contagem do gate de
  2 revisores (Requirement 3.1).
- Isso evita adicionar um campo `approvals[].releaseHashAtApproval` que
  quebraria a forma do `ApprovalSchema` compartilhado com o `DEMO_INSTRUMENT`
  — usa apenas os campos que já existem (`date`, `changelog: string[]`).

### `COPSOQ_II_Manifest` — forma esperada (ilustrativa, sem conteúdo real)

```ts
// src/lib/instruments/copsoq-ii-manifest.ts (arquivo NOVO, populado pelo
// curador quando a licença e o conteúdo oficial estiverem disponíveis — NÃO
// escrito com conteúdo inventado por este design).
export const COPSOQ_II_MANIFEST_PLACEHOLDER_SHAPE = {
  id: "copsoq_ii_brasil",
  code: "copsoq_ii_v1", // prefixo "copsoq_ii_" aciona Requirement 1.1
  status: "draft", // nunca nasce production_approved
  license: {
    name: "<preenchido pelo curador>",
    holder: "<preenchido pelo curador — distinto do placeholder de demo>",
    source: "<documento/identificador oficial de licença>",
    url: "<opcional>",
    adaptationNotes: "<notas de adaptação PT-BR, se houver>",
  },
  // scales/dimensions/items/scoring: estrutura idêntica ao types.ts,
  // conteúdo vem exclusivamente da fonte licenciada.
} satisfies Partial<InstrumentManifest>;
```

Este arquivo é um contêiner estrutural; seu conteúdo real é responsabilidade
do processo de curadoria descrito no Requirement 1, fora do escopo deste
design.

### Esquema de banco — diff aditivo

```sql
-- cycles: nova coluna nullable, sem default que force um valor.
ALTER TABLE public.cycles
  ADD COLUMN IF NOT EXISTS instrument_version_id uuid
    REFERENCES public.instrument_versions(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_cycles_instrument_version
  ON public.cycles(instrument_version_id);
```

Nenhuma tabela existente (`instrument_definitions`, `instrument_versions`,
`instrument_scales`, `instrument_dimensions`, `instrument_items`,
`instrument_approvals`) muda de shape. `instrument_versions.status` já é o
enum `instrument_status` e já suporta o ciclo de vida completo
(`draft`→`in_review`→`production_approved`→`retired`) exigido pelo
Requirement 6.3.

### Modelo de "código detecta COPSOQ II" (Requirement 1.1)

```ts
export function isCopsoqIIManifest(m: InstrumentManifest): boolean {
  return m.code.startsWith("copsoq_ii_");
}
```

Convenção simples e explícita, testável, sem heurística ambígua.

## Correctness Properties

_A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees._

As properties abaixo cobrem exclusivamente as funções puras de governança
(`copsoqGovernance.ts`, extensões de `registry.ts`) e as funções puras de
derivação UI↔manifesto. Regras que dependem de infraestrutura real (RPC SQL,
Postgres, persistência do espelho no banco) são tratadas como testes de
integração com exemplos fixos na Testing Strategy, não como property-based
tests — ver prework de classificação acima.

### Property 1: Evidência de licença exige campos não vazios e distintos do placeholder de demo

_Para qualquer_ manifesto com `code` no padrão `copsoq_ii_*` e `status`
diferente de `"draft"`, e _para qualquer_ combinação de valores de
`license.name`, `license.holder` e `license.source` (vazios, iguais aos
placeholders do `DEMO_INSTRUMENT`, ou valores distintos e não vazios),
`assertLicenseEvidence` SHALL lançar `GovernanceViolation` se e somente se ao
menos um desses três campos estiver vazio ou for igual ao valor placeholder
correspondente do `DEMO_INSTRUMENT`.

**Validates: Requirements 1.1, 1.2**

### Property 2: Transição draft → in_review exige identificador de licença, não texto genérico

_Para qualquer_ manifesto e _para qualquer_ valor de `license.url` e
`license.source` (incluindo textos puramente descritivos sem identificador,
como frases livres, e valores que contenham um identificador reconhecível de
documento/acordo/URL), a verificação de transição `draft → in_review` SHALL
aceitar a transição se e somente se `license.url` ou `license.source`
contiver um identificador de documento distinto de texto descritivo genérico.

**Validates: Requirements 1.4**

### Property 3: Rejeição de reuso de conteúdo do instrumento de demonstração

_Para qualquer_ manifesto cujos ids de item, chaves de dimensão ou textos de
item tenham interseção não vazia com os do `DEMO_INSTRUMENT`,
`assertNotDemoContent` SHALL lançar `GovernanceViolation`; e _para qualquer_
manifesto cujos ids de item, chaves de dimensão e textos de item sejam
completamente disjuntos dos do `DEMO_INSTRUMENT`, `assertNotDemoContent` SHALL
não lançar exceção por esse motivo.

**Validates: Requirements 2.2**

### Property 4: Rejeição de texto de item vazio ou no padrão autogerado de demo

_Para qualquer_ item cujo `text` seja a string vazia ou siga exatamente o
padrão `` `${dimensionLabel}: ${dimensionHelp}` `` da dimensão à qual pertence,
a verificação de conteúdo suficiente SHALL rejeitar o manifesto; e _para
qualquer_ item cujo `text` seja não vazio e não siga esse padrão, a mesma
verificação SHALL aceitar o item por esse critério.

**Validates: Requirements 2.3**

### Property 5: Entrada de changelog deve referenciar a fonte licenciada

_Para qualquer_ valor de `license.source` e _para qualquer_ string de nova
entrada de changelog, `assertChangelogReferencesLicense` SHALL lançar
`GovernanceViolation` se e somente se a nova entrada não contiver uma
referência identificável à fonte licenciada registrada em `license.source`.

**Validates: Requirements 2.4**

### Property 6: Suficiência de approvals científicos distintos para production_approved

_Para qualquer_ lista de `Approval_Records` (variando em tamanho de 0 a N,
com `reviewer` e `role` aleatórios, incluindo repetições de `reviewer` e
papéis operacionais não-científicos como `"admin"`/`"manager"`/`"owner"`/
`"viewer"`/`"dpo"`), `assertApprovalsSufficient` SHALL permitir a transição
para `"production_approved"` se e somente se existirem ao menos 2
`Approval_Records` com `reviewer` distintos entre si e cujo `role` não
pertença a `NON_SCIENTIFIC_ROLES`.

**Validates: Requirements 3.1, 3.3, 3.5**

### Property 7: Mudança de release hash invalida approvals anteriores

_Para qualquer_ manifesto com um conjunto de `Approval_Records` registrados
antes de uma mudança no núcleo científico (refletida por um `Release_Hash`
diferente do hash vigente no momento dos approvals, conforme a convenção de
changelog `"<version> — release_hash:<hash> — ..."`),
`assertApprovalsMatchCurrentHash` SHALL considerar inválidos, para fins de
contagem do gate de produção, todos os `Approval_Records` cuja `date` seja
anterior à entrada de changelog que registra o `Release_Hash` atualmente
computado por `computeReleaseHash(manifest)`.

**Validates: Requirements 3.4**

### Property 8: Paridade de estrutura entre manifesto e dados derivados para a UI

_Para qualquer_ `InstrumentManifest` válido (variando número de escalas,
dimensões, itens e pontos de escala), a função pura de derivação de dados de
UI (`deriveRendererModel(manifest)`, usada tanto pelo `Respondent_Renderer`
quanto pelo `Golden_Test_Suite`) SHALL produzir um número de dimensões igual
a `manifest.dimensions.length`, um número de itens por dimensão igual ao
número de itens daquela `dimensionKey` em `manifest.items`, e um número de
pontos de escala por escala igual a `manifest.scales[i].points.length`.

**Validates: Requirements 4.3, 5.3**

### Property 9: Resolução por instrument_version_id nunca retorna fallback silencioso

_Para qualquer_ string de `instrument_version_id` que não corresponda a
nenhum manifesto registrado no Registry, `getInstrumentByVersionId` SHALL
retornar `undefined` e SHALL NOT retornar `DEMO_INSTRUMENT` nem qualquer
outro manifesto registrado; e _para qualquer_ `instrument_version_id` que
corresponda a um manifesto registrado, `getInstrumentByVersionId` SHALL
retornar exatamente aquele manifesto.

**Validates: Requirements 5.2**

### Property 10: Gate de campanha real é function de status e da flag, para qualquer versão

_Para qualquer_ manifesto registrado (variando `status` entre todos os
valores de `InstrumentStatus`, incluindo `"demo"`) e _para qualquer_ valor
booleano da flag `realCampaigns`, `assertVersionUsableForRealCampaign` SHALL
lançar erro a menos que `status === "production_approved"` E
`flags.realCampaigns === true`; nesse único caso, SHALL retornar o manifesto
sem lançar erro.

**Validates: Requirements 5.5, 7.1, 7.2**

### Property 11: Entrada de changelog de aprovação contém versão, data e release hash

_Para qualquer_ combinação de número de versão, data e `Release_Hash`, a
função que constrói a entrada de changelog de promoção a
`"production_approved"` SHALL produzir uma string que contém os três valores
fornecidos.

**Validates: Requirements 6.1**

### Property 12: Retirada de versão anterior nunca remove histórico

_Para qualquer_ lista de versões existentes de uma mesma `Instrument_Definition`
e uma nova versão promovida a `"production_approved"`, a função de transição
de versões SHALL preservar todas as versões anteriores no conjunto resultante
(nenhuma é removida), alterando apenas o `status` de toda versão anterior que
estivesse em `"production_approved"` para `"retired"`.

**Validates: Requirements 6.3**

## Error Handling

### Camada de governança (`copsoqGovernance.ts`)

Todas as funções `assert*` lançam `GovernanceViolation` (subclasse de
`Error`) com um `code` estável e legível por máquina (ex.:
`license_placeholder_reused`, `insufficient_approvals`,
`approvals_stale_release_hash`, `demo_content_reused`,
`non_scientific_reviewer_role`, `changelog_missing_license_reference`,
`ambiguous_license_reference`). Isso permite que o processo de curadoria (fora
deste repositório) e os testes distingam o motivo exato da rejeição sem
depender de parsing de mensagem. Nenhuma dessas funções captura ou silencia
erros — falha explícita é o comportamento correto (fail-closed, consistente
com `assertUsableForRealCampaign` existente).

### Registry (`registry.ts`)

- `getInstrumentByVersionId` **não lança** — retorna `undefined` quando não
  encontrado. Quem decide se isso é um erro é o chamador (o Renderer, que
  trata `undefined` como erro duro; ver D3).
- `assertVersionUsableForRealCampaign` segue o mesmo padrão fail-closed de
  `assertUsableForRealCampaign`: lança `Error` com mensagem prefixada por
  código (`instrument_not_found`, `instrument_not_approved`,
  `real_campaigns_disabled`) em vez de retornar `false`/`null`, para que
  chamadas não verificadas nunca prossigam silenciosamente.

### `submit_response` (banco)

Mantém o padrão já existente de `RAISE EXCEPTION '<code>: <detalhe>'`. Os
novos códigos introduzidos pelo caminho governado são:
`instrument_not_approved` (versão vinculada não está `production_approved` no
momento da submissão — Requirement 7.4) e reaproveita `invalid_payload: item
"%" nao pertence ao instrumento do ciclo` para a whitelist derivada de
`instrument_items` (Requirement 7.3). Nenhum erro é convertido em sucesso
parcial: a função permanece transacional (todo o bloco falha e nenhuma
resposta é persistida).

### `Respondent_Renderer` (`respond.$token.tsx`)

Dois casos são explicitamente diferentes (D3) e **não podem ser
colapsados em um único tratamento de erro**:

1. `lookup.instrument_version_id === null` → ciclo legado/demo. Usa
   `DEMO_INSTRUMENT` diretamente. Não é um erro.
2. `lookup.instrument_version_id !== null` e `getInstrumentByVersionId`
   retorna `undefined` → binding quebrado. Renderiza tela de erro
   (`<Centered tone="error">`) e **não** renderiza `CopsoqFlow` com nenhum
   manifesto. Nenhum retry automático ou substituição por outro instrumento.

O fluxo `Srq20Flow` não é alterado e continua com seu tratamento de erro
atual (`translate(error.message)` vindo do RPC).

## Testing Strategy

### Abordagem dual

- **Testes de propriedade** (`vitest`, já usado pelo projeto, + `fast-check`,
  que precisa ser adicionada como nova devDependency — não está presente hoje
  em `package.json`) cobrem as 12 properties acima, cada uma como um único
  teste com no mínimo 100 execuções (`fc.assert(fc.property(...), { numRuns:
100 })`).
- **Testes unitários/exemplo** cobrem: os casos de não-regressão do
  `DEMO_INSTRUMENT` (Requirement 7.5 — permanece `demo` e inelegível mesmo
  variando a flag, como caso fixo além da Property 10), a resolução do
  Renderer a partir do `Cycle_Instrument_Binding` (Requirement 5.1, exemplo de
  integração de componente), e os casos estruturais já cobertos por schema
  (Requirements 1.3, 2.1, 2.5, 3.2, 5.4) que não precisam de PBT.
- **Testes de integração** (com Supabase local/mock de `postgres-js` ou
  ambiente de teste já usado pelo projeto para migrations) cobrem os itens
  classificados como `INTEGRATION` no prework: paridade whitelist do banco ↔
  manifesto (Requirement 4.4, via `instrument_version_item_ids`), rejeição de
  payload fora da whitelist pelo `submit_response` (Requirement 7.3, 2-3
  exemplos: chave válida, chave estranha, payload misto), e bloqueio de
  submissão após retirada de status (Requirement 7.4, 1-2 exemplos:
  submissão antes/depois de mudar `instrument_versions.status` para
  `retired`). Persistência do espelho no banco (Requirement 6.2) é validada
  por 1-2 exemplos de integração, não por PBT.
- **Golden tests fixos** (extensão de `scoring.test.ts`) cobrem Requirement
  4.1/4.2 com um manifesto e conjunto de respostas fixos assim que o
  `COPSOQ_II_Manifest` real existir — propositalmente **não** são PBT, pois o
  objetivo é justamente fixar um valor esperado conhecido, não variar input.

### Convenção de tags

Cada teste de propriedade é anotado com um comentário no formato:

```ts
// Feature: copsoq-instrumento-canonico, Property N: <título da property>
```

### Configuração de PBT

- Biblioteca: `fast-check` (TypeScript, integra nativamente com `vitest`).
- Mínimo de 100 execuções por teste de propriedade
  (`{ numRuns: 100 }` explícito em cada `fc.assert`).
- Geradores (`fc.record`, `fc.array`, `fc.string`, `fc.constantFrom`) usados
  para produzir manifestos, approvals e valores de licença sintéticos —
  nunca conteúdo real do COPSOQ II (consistente com a restrição de não
  inventar conteúdo científico; os geradores produzem apenas strings/valores
  estruturais arbitrários para exercitar a lógica de validação, não itens
  reais do instrumento).
- Cada teste de propriedade referencia explicitamente o número da property no
  design (comentário de tag acima) e o(s) requisito(s) validado(s).

### Cobertura por módulo (resumo)

| Módulo/arquivo                                                 | Property tests          | Unit/exemplo                                                       | Integração                      |
| -------------------------------------------------------------- | ----------------------- | ------------------------------------------------------------------ | ------------------------------- |
| `copsoqGovernance.ts`                                          | Properties 1–7, 11      | Requirement 1.3, 2.1, 2.5, 3.2 (redundantes com schema)            | —                               |
| `registry.ts` (extensões)                                      | Properties 9, 10        | Requirement 7.5 (regressão DEMO)                                   | —                               |
| `deriveRendererModel` (novo, extraído de `respond.$token.tsx`) | Property 8              | Requirement 5.1                                                    | —                               |
| Transição de versões (`retired`)                               | Property 12             | —                                                                  | —                               |
| `submit_response` (SQL)                                        | —                       | —                                                                  | Requirements 4.4, 7.3, 7.4, 6.2 |
| `scoring.ts`                                                   | (já cobertas na Onda 1) | Requirements 4.1, 4.2 (golden fixo, quando manifesto real existir) | —                               |
