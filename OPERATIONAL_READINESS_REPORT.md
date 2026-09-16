# O-XL operational readiness report

Date: 2026-09-03

## Decision

**Synthetic release candidate only. Real-worker, public, commercial, and production operation remain blocked.** `risk_engine=false`, `LICENSE_STATUS=GOVERNANCE_PENDING`, and the canonical COPSOQ II-Br SHORT remains `synthetic_only`.

## Evidence completed

- Local reset/replay from zero through migration 43 using the ephemeral Supabase CLI; final pristine state: 43 migrations, 3 synthetic organizations, 7 units, 3 cycles, 0 responses, 0 frozen signals, and 0 risk scores.
- Full local pgTAP: 20 files, 493/493 assertions.
- Local API smoke: 28/28.
- Local O-XL API rehearsal: 49/49. It used real PostgREST and RPC paths for a canonical cycle, five responses, consent and payload validation, invitation expiry, closed-cycle rejection, k-anonymity suppression, freeze, human review, governed action, implementation evidence, effectiveness, closure, reassessment, lineage, stale versions, and tenant isolation. The rehearsal fixture was removed by the final local reset.
- Remote Track S evidence: migration 43 is now promoted; read-only postflight passed 30/30 at migration 43, and the remote O-XL rehearsal passed 31/31 through the persistent synthetic cycle. It covered consent/payload negatives, k-anonymity freeze/idempotency, raw aggregate revocation, tenant isolation, versioned human review, stale versions, governed action, evidence, effectiveness, closure, reassessment, lineage, health, and zero risk scores.
- Dependency gate: `npm audit --omit=dev` is 0 vulnerabilities; six high findings remain only in the dev graph and are recorded in `docs/ORC-1_DEPENDENCY_RISK_MATRIX.md`.
- Operational flow audit: cycle invitation generation is available from `/cycles`; nominal membership invitation creation/listing is available from `/company`; `/audit` now exposes the hash-chain event browser and signal-to-effectiveness lineage; route-level persona guards redirect unauthorized direct paths while preserving RLS as the security boundary; the action/effectiveness flow no longer depends on browser prompts. Unsupported spreadsheet import is explicitly unavailable; executive summary links to the operational dashboard; QR/logo remain intentionally disabled.
- Typecheck, unit tests (286/286 baseline; focused ORC-1 tests 16/16 after the UI convergence), production build, Track S build, full ESLint (0 errors; warnings accepted), `npm audit --omit=dev` (0 vulnerabilities), release check (14/14), secret/index checks, and `git diff --check` pass after the final post-edit validation.

## Remaining blockers

1. The six full-audit/dev-only findings require a separate dependency-maintenance batch before any real-worker gate. They do not block the synthetic production graph because `npm audit --omit=dev` is zero.
2. QR/logo and spreadsheet import remain intentionally unavailable pending validated privacy, provenance, idempotency, delivery, and tenant-isolation contracts.
3. No real-worker or public deployment gate is authorized. No merge to main, publish, or deployment occurred.

## Reproduction commands

```powershell
npm run rehearsal:oxl:local
# Carregue a URL/chave públicas aprovadas do Track S no ambiente; nunca use service_role.
$env:SUPABASE_URL = "https://fvpsqsoscxcorrtjbode.supabase.co"
$env:VITE_SUPABASE_PUBLISHABLE_KEY = "<track-s-publishable-key>"
npm run rehearsal:oxl:track-s
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/run-pgtap.ps1
npm run release:check
```

The rehearsal refuses remote URLs and existing fixture IDs; reset the local database before rerunning it.
