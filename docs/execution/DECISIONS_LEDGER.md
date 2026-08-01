# DECISIONS_LEDGER

## 2026-07-31 · Onda 0

### DL-001: Identidade do produto

**Decisão:** O nome canônico é "Felicidade NR-1". Referências internas a APP-C e
PulsoLab devem ser tratadas como aliases legados e removidas progressivamente.
Um ADR formal de linhagem será produzido na Onda 1.

### DL-002: Remoção das migrations duplicadas

**Decisão:** As 13 migrations UUID geradas pelo agente Lovable são semanticamente
idênticas às 13 nomeadas (Ondas 0-4) e já foram aplicadas no banco via SQL
Editor. Removê-las do repositório elimina colisão em `supabase db reset`.

### DL-003: Licença rebaixada para unverified

**Decisão:** Até haver documento jurídico verificável do NRCWE ou da Universidade
de Aveiro, os manifestos COPSOQ declaram `license.name` como "licença NÃO
VERIFICADA". A UI e a landing NÃO devem afirmar "licenciado".

### DL-004: Fallback de backend removido

**Decisão:** O `vite.config.ts` não mais fornece URL/key hardcoded como fallback.
Build falha (fail-closed) sem `.env` configurado, impedindo conexão acidental ao
banco de produção em ambientes não configurados.

### DL-005: Overclaims corrigidos na landing

**Decisão:** "COPSOQ II adaptado MTE" → "COPSOQ II (em revisão)"; "10 documentos"
→ "9"; "Certificado de Conformidade" removido da lista de documentos. Nenhuma
versão do instrumento pode ser promovida como disponível até o gate.
