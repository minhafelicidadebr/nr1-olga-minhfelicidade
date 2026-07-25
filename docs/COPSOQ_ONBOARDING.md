# Onboarding do Instrumento COPSOQ II Real

## Pré-requisitos

1. **Licença obtida** do NRCWE (National Research Centre for the Working Environment, Dinamarca)
   - Contato: copsoq@nfa.dk
   - Tipo de licença: uso comercial em plataforma SaaS
   - Documentar: número de licença, data, condições, restrições

2. **Dois revisores científicos distintos** identificados e disponíveis
   - Critérios: familiaridade com COPSOQ II, sem conflito de interesse entre si
   - Papel: validar que o manifesto digital reproduz fielmente o instrumento licenciado

## Processo de registro (passo a passo)

### Etapa 1: Preencher o manifesto

Criar arquivo `src/lib/instruments/copsoq2-real.ts` seguindo o schema em
`src/lib/instruments/types.ts` (tipo `InstrumentManifest`).

Campos obrigatórios:

- `id`: `"copsoq2_br_v1"` (ou similar)
- `version`: semver
- `status`: iniciar como `"draft"`
- `license`: objeto com `identifier`, `holder`, `expiry`, `evidence_url`
- `dimensions`: array com as dimensões reais do COPSOQ II
- `items`: array com os itens reais (texto, escala, polaridade, dimensão)
- `scoring`: regras de scoring por dimensão (reversão, aggregação)
- `missing_data_strategy`: política para itens não respondidos

### Etapa 2: Submeter para revisão

```typescript
import { assertLicenseEvidence, assertNotDemoContent } from "./copsoqGovernance";

// O sistema exige:
// 1. assertLicenseEvidence(manifest) — licença válida
// 2. assertNotDemoContent(manifest) — conteúdo não é placeholder
// 3. Dois approvals distintos antes de transição para production_approved
```

### Etapa 3: Revisão científica

Cada revisor:

1. Recebe o manifesto digital + instrumento original licenciado
2. Verifica correspondência item-a-item (texto, escala, polaridade)
3. Verifica scoring (reversão, aggregação, interpretação)
4. Registra aprovação no sistema (hash do manifesto vinculado)

### Etapa 4: Ativação

Após 2 aprovações:

- `status` transiciona para `"production_approved"` via `assertStatusTransitionAllowed`
- Versões anteriores são aposentadas (`retirePreviousApprovedVersions`)
- Ciclos reais podem ser criados vinculando `instrument_version_id`

## Checklist de validação

- [ ] Licença NRCWE obtida e documentada
- [ ] Manifesto preenchido com itens reais (não placeholders)
- [ ] Golden tests escritos contra gabarito oficial
- [ ] Revisor 1 aprovou (nome, data, hash)
- [ ] Revisor 2 aprovou (nome, data, hash)
- [ ] Status transicionado para `production_approved`
- [ ] Flag `VITE_FLAG_REAL_CAMPAIGNS` pode ser habilitada

## Referências

- COPSOQ International Network: https://www.copsoq-network.org/
- NRCWE (licenciamento): https://nfa.dk/
- ADR-0001: `docs/adr/ADR-0001-instrumento-canonico.md`
- Governance code: `src/lib/instruments/copsoqGovernance.ts`
- Registry: `src/lib/instruments/registry.ts`
