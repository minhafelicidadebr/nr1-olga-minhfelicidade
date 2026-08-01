# EVIDENCE_LEDGER

## Onda 0 — 31/07/2026

| # | Evidência | Resultado |
|---|---|---|
| E-001 | `npx tsc --noEmit` | exit 0 |
| E-002 | `npx vitest run` | 17 files, 228 tests passed |
| E-003 | `npx eslint . --max-warnings 0` | 0 errors, 41 warnings (pré-existentes `no-explicit-any`) |
| E-004 | `npx vite build` (3 stages) | ✓ built in 9.26s + 9.26s + 20.24s |
| E-005 | Migrations restantes | 26 (13 duplicatas removidas) |
| E-006 | `isCopsoqIIManifest("copsoq2_curto_pt_v1")` | true (test 228) |
| E-007 | `isCopsoqIIManifest("copsoq2_medio_pt_v1")` | true (test 228) |
| E-008 | Landing não contém "Certificado de Conformidade" | git diff confirma remoção |
| E-009 | `vite.config.ts` sem fallback remoto | throw on missing env |
| E-010 | Manifestos COPSOQ `license.name` contêm "NÃO VERIFICADA" | git diff confirma |
