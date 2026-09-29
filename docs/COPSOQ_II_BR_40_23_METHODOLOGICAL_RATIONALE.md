# COPSOQ II-Br SHORT (40/23) — methodological rationale

## Canonical identity

- `instrument_version_id`: `b2000000-0000-4000-8000-000000000002`
- `version`: `1.0.0`
- `locale`: `pt-BR`
- `release_hash` (SHA-256 of the source-locked item wording, see below): `6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97`

This document is the methodological rationale referenced by
`instrument_versions.methodological_rationale_document_id` for the identity
above. It is registered exclusively through
`register_methodological_rationale(...)`, which requires the caller to pass
this exact `instrument_version_id` and `release_hash` as an explicit
confirmation, not an assumption. This document does not itself grant, imply,
or record scientific approval, license status, benchmark status, or
production/real-worker eligibility. Those remain separate, independently
gated evidence types (`scientific_approvals`, `license_decisions`) enforced
by `is_instrument_promotion_eligible(...)`.

## Source basis (exclusive)

This rationale is based exclusively on the following two repository
artifacts and does not introduce any claim, reference, or benchmark beyond
what they already state:

- `docs/COPSOQ_II_BR_SHORT_EVIDENCE.md`
- `src/lib/instruments/copsoq2-br-short.ts`

No new scientific citation, approval, license grant, or benchmark is
asserted here. Where this document paraphrases the evidence file, the
paraphrase preserves the original meaning; it does not add or remove
governance boundaries.

## Foundation: 40 items / 23 operational dimensions

The canonical Brazilian short form fixes:

- **40 items**, each with fixed wording, order, and scale, as source-locked
  in `docs/COPSOQ_II_BR_SHORT_EVIDENCE.md` ("Wording source lock" and
  "Response-scale source lock" sections) and implemented item-for-item in
  `src/lib/instruments/copsoq2-br-short.ts` (`items` array, positions 1–40).
- **23 operational dimensions** (positions 1–23 in the `dimensions` array of
  `copsoq2-br-short.ts`), each dimension either:
  - a summed score over its member items with source-defined bands
    (dimensions 1–19), or
  - an occurrence-only indicator with no numeric score or semaphore
    (dimensions 20–23: atenção sexual indesejada, ameaças de violência,
    violência física, bullying).

Dimensions 1–19 use the exact raw sum of their member items over the source
range; bands are the source's own operational bands, not a Brazilian
national normative benchmark (none is claimed — see Limits below).
Dimensions 20–23 never receive a numeric score or risk semaphore: any
occurrence is treated by policy as requiring acolhimento and a safe,
non-retaliatory reporting channel, never a scored classification.

## Distinction between factor analysis and operational dimensions

The evidence base rests on two distinct scientific contributions that must
not be conflated:

1. A **2021 Brazilian validation study**
   ([DOI 10.11606/s1518-8787.2021055003123](https://doi.org/10.11606/s1518-8787.2021055003123),
   CC BY 4.0) that performed an **exploratory factor analysis**, identifying
   a seven-domain / eleven-aggregated-factor structure for the Brazilian
   adaptation.
2. A **2026 operational article**
   ([DOI 10.1590/2317-6369/30925pt2026v51e21](https://doi.org/10.1590/2317-6369/30925pt2026v51e21),
   CC BY 4.0) that explicitly **operationalizes** the instrument into the 40
   items and 23 dimensions implemented here, including response values,
   score ranges, and cutoffs.

The 2021 exploratory factor structure is **not** represented in this
instrument, in this rationale, or anywhere in the codebase as replacing,
superseding, or being equivalent to the 23 operational dimensions. The 23
dimensions implemented in `copsoq2-br-short.ts` come from the 2026
operational authority, which is the one that defines dimension membership,
scoring, and bands used here. Exact item wording, independent of either
analysis, is source-locked to printed pages 78–81 of the
[2019 UFSCar doctoral thesis](https://repositorio.ufscar.br/handle/ufscar/11763).

Content in this section was rephrased for compliance with licensing
restrictions; it does not alter the substance of either source.

## Source-lock

- Item wording, item order, and scale coding are frozen and hashed. The
  canonical serialization is: UTF-8, canonical item order, each row as
  `item-id<TAB>wording`, joined by LF with no trailing LF
  (`COPSOQ2_BR_SHORT_WORDING_SERIALIZATION` in `copsoq2-br-short.ts`).
- SHA-256 of that serialization: `6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97`
  (`COPSOQ2_BR_SHORT_WORDING_SHA256` in `copsoq2-br-short.ts`; also the
  canonical `instrument_versions.release_hash` for
  `b2000000-0000-4000-8000-000000000002`).
- A prior transcription value, `d6eb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97`,
  was a documented transcription error in an earlier report. It was never a
  valid source-lock value and does not represent, and never represented, a
  wording change.
- `register_methodological_rationale(...)` fail-closes if the
  `instrument_versions.release_hash` at call time does not equal both the
  caller-supplied `expected_release_hash` and the canonical hash above. This
  rationale document can never be silently bound to a different or stale
  item set.

## Limits of interpretation

- Operational bands (seguro / atenção / risco) are **instrument signals
  only**. They do not establish diagnosis, legal conclusion, causal
  attribution, or a probability/severity classification in an AIHA-style
  matrix.
- **No Brazilian national normative benchmark is claimed.** The bands used
  are the source's own operational bands from the 2026 operational article,
  not a population norm.
- All 40 items are required for a complete response
  (`scoring.missingData.policy = "require_complete"`
  in `copsoq2-br-short.ts`). An incomplete response remains incomplete —
  there is no imputation and no inferred answer.
- Product analytics consuming this instrument's output must preserve
  cycle-level aggregation with `k >= 5`, must block individual drill-down
  and filter differencing, and must require human contextual review, per
  `docs/COPSOQ_II_BR_SHORT_EVIDENCE.md` ("Product interpretation boundary").
  This methodological rationale does not change, weaken, or reinterpret
  that boundary.

## No automatic conversion to GRO/PGR risk

A COPSOQ signal produced by this instrument must **not** be converted
automatically into a final GRO/PGR risk classification.
`scoring.finalGroRisk = false` and `governance.automaticGroConversion =
false` in `copsoq2-br-short.ts` are the codified form of this rule; this
rationale restates it without weakening or narrowing it. Human contextual
review outside the synthetic-only gate remains mandatory
(`risk_engine=false` at the platform level, per the evidence file's
governance boundary).

## Scientific reference

- Kristensen TS et al., Brazilian validation and factor-analytic study,
  2021: [DOI 10.11606/s1518-8787.2021055003123](https://doi.org/10.11606/s1518-8787.2021055003123)
  (CC BY 4.0).
- Doctoral thesis, item wording source (UFSCar, 2019), printed pages 78–81:
  [repositorio.ufscar.br/handle/ufscar/11763](https://repositorio.ufscar.br/handle/ufscar/11763).
- Operational 40-item/23-dimension scoring article, 2026:
  [DOI 10.1590/2317-6369/30925pt2026v51e21](https://doi.org/10.1590/2317-6369/30925pt2026v51e21)
  (CC BY 4.0).

## What this rationale does not do

- Does not approve the instrument for production or real-worker use.
- Does not record, infer, or imply any license decision. License status is
  recorded exclusively via `record_license_decision(...)` and remains
  `GOVERNANCE_PENDING` until an explicit, evidenced decision is made.
- Does not create or count as a scientific approval. Scientific approvals
  are recorded exclusively via `record_scientific_approval(...)` /
  the scientific-review-link flow (SRL-1), independent of this document.
- Does not alter the 40-item/23-dimension structure, scoring, k-anonymity
  threshold, or GRO/PGR review process defined elsewhere in the platform.
- Does not claim or imply a Brazilian national normative benchmark.

## Release hash

`6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97`
