# COPSOQ II-Br SHORT — evidence and source lock

## Governance boundary

- Canonical scope: Brazilian Portuguese, SHORT, 40 questions, 23 operational dimensions, seven domains.
- `LICENSE_STATUS=GOVERNANCE_PENDING`.
- `PRODUCT_POLICY_PENDING_EXTERNAL_SCIENTIFIC_CONFIRMATION`.
- Usage is synthetic-only. Real-worker, public, or commercial collection remains blocked.
- No Brazilian national normative benchmark is claimed.
- A COPSOQ signal must not be converted automatically into a final GRO risk. Human contextual review remains mandatory and `risk_engine=false`.
- Missing data: all 40 items are required; an incomplete response remains incomplete; there is no imputation or inferred answer.

## Primary authorities

1. The Brazilian validation is documented in the [2021 article (DOI 10.11606/s1518-8787.2021055003123)](https://doi.org/10.11606/s1518-8787.2021055003123), available under CC BY 4.0.
2. Exact final questionnaire wording is source-locked to printed pages 78–81 of the [2019 UFSCar doctoral thesis](https://repositorio.ufscar.br/handle/ufscar/11763).
3. The 40-item/23-dimension operational scoring, response values, ranges, and cutoffs are source-locked to the [2026 operational article (DOI 10.1590/2317-6369/30925pt2026v51e21)](https://doi.org/10.1590/2317-6369/30925pt2026v51e21), available under CC BY 4.0.

The 2021 exploratory seven-domain/11-aggregated-factor analysis is not represented as replacing the 23 operational dimensions. The 2026 authority explicitly operationalizes 23 dimensions and 40 questions. Content outside the literal locked questionnaire wording below is rephrased for compliance with licensing restrictions.

## Wording source lock

Serialization: UTF-8, canonical item order, each row as `item-id<TAB>wording`, joined by LF with no trailing LF.

- Item count: `40`
- SHA-256: `6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97`
- `d6eb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97`: `PREVIOUS_REPORT_TRANSCRIPTION_ERROR`; it was never a source-lock value and does not represent a wording change.

| Item | Validated Brazilian wording                                                                                              |
| ---- | ------------------------------------------------------------------------------------------------------------------------ |
| 1A   | Você atrasa a entrega do seu trabalho?                                                                                   |
| 1B   | O tempo para realizar as suas tarefas no trabalho é suficiente?                                                          |
| 2A   | É necessário manter um ritmo acelerado no trabalho?                                                                      |
| 2B   | Você trabalha em ritmo acelerado ao longo de toda jornada?                                                               |
| 3A   | Seu trabalho coloca você em situações emocionalmente desgastantes?                                                       |
| 3B   | Você tem que lidar com os problemas pessoais de outras pessoas como parte do seu trabalho?                               |
| 4A   | Você tem um alto grau de influência nas decisões sobre o seu trabalho?                                                   |
| 4B   | Você pode interferir na quantidade de trabalho atribuída a você?                                                         |
| 5A   | Você tem a possibilidade de aprender coisas novas através do seu trabalho?                                               |
| 5B   | O seu trabalho exige que você tome iniciativas?                                                                          |
| 6A   | O seu trabalho é significativo?                                                                                          |
| 6B   | Você sente que o trabalho que você faz é importante?                                                                     |
| 7A   | Você sente que o seu local de trabalho é muito importante para você?                                                     |
| 7B   | Você recomendaria a um amigo que se candidatasse a uma vaga no seu local de trabalho?                                    |
| 8A   | No seu local de trabalho, você é informado antecipadamente sobre decisões importantes, mudanças ou planos para o futuro? |
| 8B   | Você recebe toda a informação necessária para fazer bem o seu trabalho?                                                  |
| 9A   | O seu trabalho é reconhecido e valorizado pelos seus superiores?                                                         |
| 9B   | Você é tratado de forma justa no seu local de trabalho?                                                                  |
| 10A  | O seu trabalho tem objetivos/metas claros(as)?                                                                           |
| 10B  | Você sabe exatamente o que se espera de você no trabalho?                                                                |
| 11A  | Você diria que o seu superior imediato dá alta prioridade para a satisfação com trabalho?                                |
| 11B  | Você diria que o seu superior imediato é bom no planejamento do trabalho?                                                |
| 12A  | Com que frequência o seu superior imediato está disposto a ouvir os seus problemas no trabalho?                          |
| 12B  | Com que frequência você recebe ajuda e suporte do seu superior imediato?                                                 |
| 13   | Qual o seu nível de satisfação com o seu trabalho como um todo, considerando todos os aspectos?                          |
| 14A  | Você sente que o seu trabalho consome tanto sua energia que ele tem um efeito negativo na sua vida particular?           |
| 14B  | Você sente que o seu trabalho ocupa tanto tempo que ele tem um efeito negativo na sua vida particular?                   |
| 15A  | Você pode confiar nas informações que vêm dos seus superiores?                                                           |
| 15B  | Os seus superiores confiam que os funcionários farão bem seu trabalho?                                                   |
| 16A  | Os conflitos são resolvidos de forma justa?                                                                              |
| 16B  | O trabalho é distribuído de forma justa?                                                                                 |
| 17   | Em geral, você diria que a sua saúde é:                                                                                  |
| 18A  | Com que frequência você tem se sentido fisicamente esgotado?                                                             |
| 18B  | Com que frequência você tem se sentido emocionalmente esgotado?                                                          |
| 19A  | Com que frequência você tem se sentido estressado?                                                                       |
| 19B  | Com que frequência você tem se sentido irritado?                                                                         |
| 20   | Você foi exposto a atenção sexual indesejada no seu local de trabalho durante os últimos 12 meses?                       |
| 21   | Você foi exposto a ameaças de violência no seu local de trabalho nos últimos 12 meses?                                   |
| 22   | Você foi exposto a violência física em seu local de trabalho durante os últimos 12 meses?                                |
| 23   | Você foi exposto a “bullying” no seu local de trabalho nos últimos 12 meses?                                             |

## Response-scale source lock

Values below are source-coded values submitted and summed directly. Item 1B already carries the published reversed coding in its own scale and must not be reversed a second time. Offensive-item values are category identifiers only, not numeric scores.

| Scale                                                   | Items              | Ordered coded options                                                                    |
| ------------------------------------------------------- | ------------------ | ---------------------------------------------------------------------------------------- |
| Frequency, greater value means greater exposure         | 1A, 2A–3B, 18A–19B | 4 Sempre; 3 Frequentemente; 2 Às vezes; 1 Raramente; 0 Nunca                             |
| Published reverse coding                                | 1B                 | 0 Sempre; 1 Frequentemente; 2 Às vezes; 3 Raramente; 4 Nunca                             |
| Frequency, greater value means more favorable condition | 4A–4B, 12A–12B     | 4 Sempre; 3 Frequentemente; 2 Às vezes; 1 Raramente; 0 Nunca                             |
| Extent, greater value means more favorable condition    | 5A–11B, 15A–16B    | 4 Em grande parte; 3 Em boa parte; 2 De certa forma; 1 Pouco; 0 Muito pouco              |
| Job satisfaction                                        | 13                 | 3 Muito satisfeito; 2 Satisfeito; 1 Insatisfeito; 0 Muito insatisfeito                   |
| Work-family conflict                                    | 14A–14B            | 3 Sim, com certeza; 2 Sim, até certo ponto; 1 Sim, mas muito pouco; 0 Não, realmente não |
| General health                                          | 17                 | 4 Excelente; 3 Muito boa; 2 Boa; 1 Razoável; 0 Ruim                                      |
| Occurrence in the last 12 months                        | 20–23              | 4 Sim, diariamente; 3 Sim, semanalmente; 2 Sim, mensalmente; 1 Sim, poucas vezes; 0 Não  |

## Operational dimension contract

Dimensions 1–19 use the exact raw sum of their member items. Bands are source operational bands, not a Brazilian national normative benchmark. Dimensions 20–23 are occurrence-only: they have no numeric score or semaphore.

|   # | Dimension                        | Items    | Source range | Operational bands                                                   |
| --: | -------------------------------- | -------- | -----------: | ------------------------------------------------------------------- |
|   1 | Demandas quantitativas           | 1A, 1B   |          0–8 | seguro 0–3; atenção 4; risco 5–8                                    |
|   2 | Ritmo de trabalho                | 2A, 2B   |          0–8 | seguro 0–3; atenção 4–5; risco 6–8                                  |
|   3 | Demandas emocionais              | 3A, 3B   |          0–8 | seguro 0–3; atenção 4; risco 5–8                                    |
|   4 | Influência no trabalho           | 4A, 4B   |          0–8 | risco 0–3; atenção 4; seguro 5–8                                    |
|   5 | Possibilidade de desenvolvimento | 5A, 5B   |          0–8 | risco 0–3; atenção 4; seguro 5–8                                    |
|   6 | Significado do trabalho          | 6A, 6B   |          0–8 | risco 0–4; atenção 5; seguro 6–8                                    |
|   7 | Comprometimento com o trabalho   | 7A, 7B   |          0–8 | risco 0–3; atenção 4; seguro 5–8                                    |
|   8 | Previsibilidade                  | 8A, 8B   |          0–8 | risco 0–3; atenção 4; seguro 5–8                                    |
|   9 | Reconhecimento                   | 9A, 9B   |          0–8 | risco 0–3; atenção 4; seguro 5–8                                    |
|  10 | Clareza do papel                 | 10A, 10B |          0–8 | risco 0–3; atenção 4–5; seguro 6–8                                  |
|  11 | Qualidade da liderança           | 11A, 11B |          0–8 | risco 0–3; atenção 4; seguro 5–8                                    |
|  12 | Suporte social                   | 12A, 12B |          0–8 | risco 0–3; atenção 4–5; seguro 6–8                                  |
|  13 | Satisfação no trabalho           | 13       |          0–3 | risco 0–1; seguro 2–3                                               |
|  14 | Conflitos trabalho e família     | 14A, 14B |          0–6 | seguro 0–2; atenção 3; risco 4–6                                    |
|  15 | Confiança na gestão              | 15A, 15B |          0–8 | risco 0–3; atenção 4; seguro 5–8                                    |
|  16 | Justiça                          | 16A, 16B |          0–8 | risco 0–3; atenção 4; seguro 5–8                                    |
|  17 | Saúde geral                      | 17       |          0–4 | risco 0–1; atenção 2; seguro 3–4                                    |
|  18 | Sintomas de burnout              | 18A, 18B |          0–8 | seguro 0–2; atenção 3; risco 4–8                                    |
|  19 | Sintomas de estresse             | 19A, 19B |          0–8 | seguro 0–2; atenção 3; risco 4–8                                    |
|  20 | Atenção sexual indesejada        | 20       |            — | ocorrência apenas; qualquer ocorrência requer acolhimento e suporte |
|  21 | Ameaças de violência             | 21       |            — | ocorrência apenas; qualquer ocorrência requer acolhimento e suporte |
|  22 | Violência física                 | 22       |            — | ocorrência apenas; qualquer ocorrência requer acolhimento e suporte |
|  23 | Bullying                         | 23       |            — | ocorrência apenas; qualquer ocorrência requer acolhimento e suporte |

## Product interpretation boundary

The operational bands are instrument signals only. They do not establish diagnosis, legal conclusion, causal attribution, probability/severity in an AIHA matrix, or final GRO risk. Product analytics must preserve cycle-level aggregation with `k >= 5`, block individual drill-down and filter differencing, and require human contextual review outside this synthetic-only gate.
