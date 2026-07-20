# ADR-0002 — Privacidade e anti-correlação

- Status: Aceito (Onda 0)
- Data: 2026-07-18

## Contexto

A resposta persistida mantém `invitation_id` referenciando o convite
(migration `20260512201741`, EVD-C-009), enquanto a UI afirma "100% anônimo" e
"não coletamos identificadores". Convites podem ser individualizáveis e o token
compartilhado não tem rate limit/anti-stuffing (EVD-C-011; Lente 13, P0 6–7).
A combinação torna o claim de anonimato absoluto tecnicamente insustentável.

## Decisão

1. **Linguagem corrigida agora (Onda 0):** substituir "100% anônimo" por
   "confidencial · resultados agregados (k-anonimato ≥ 5)" em toda a UI e PDFs.
   Página `/privacy` explicita que a anti-correlação está em desenvolvimento.
2. **Onda 2 (31–60 dias):**
   - remover `invitation_id` da resposta persistida ou usar identificador não
     reversível;
   - separar canal de convite e storage de resposta;
   - tokens coletivos/uso único sem link persistido ao respondente;
   - nenhum lookup por respondente; threat model documentado.
3. Consentimento versionado (notice, finalidade, controlador, operador, retenção,
   direitos, contato, retirada, timestamp, versão).

## Consequências

- Reduz risco jurídico/LGPD imediato via honestidade de linguagem.
- Exige refactor do data plane de coleta antes de qualquer operação real.
