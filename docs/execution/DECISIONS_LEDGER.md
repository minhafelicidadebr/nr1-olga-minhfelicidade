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


### DL-008: Deploy automático no Lovable Cloud

**Investigação (04/08/2026):** O Lovable Cloud faz deploy automático em push
para `main`. O `.lovable/project.json` configura o vínculo com o projeto
Lovable e qualquer commit na branch `main` trigga um build+deploy na
infraestrutura Lovable (Cloudflare Workers). Isto significa que **merge em
`main` = ativação pública imediata**. Não há ambiente de staging separado.

**Decisão:** O merge do PR #15 em `main` provocará deploy público. O merge
NÃO deve ser feito até que os itens pendentes do Gate 1 estejam resolvidos
(termos, privacidade, owners). O PR permanece aberto como checkpoint.

### DL-009: Pendentes organizacionais do Gate 1

Os seguintes itens permanecem **NO-GO** por serem decisões organizacionais/jurídicas:

| # | Item | Natureza | Ação necessária |
|---|---|---|---|
| 1 | Termos de Uso (`/terms`) | Jurídico | Revisão por advogado. Versão atual: v0.2 (rascunho). |
| 2 | Política de Privacidade (`/privacy`) | Jurídico | Idem. Versão atual: v0.2 (rascunho). |
| 3 | Owner comercial | Organizacional | Definir pessoa/equipe que qualifica leads e emite propostas. |
| 4 | Owner de entrega | Organizacional | Definir pessoa/equipe que executa A1 (Diagnóstico). |
| 5 | Capacidade de entrega | Organizacional | Confirmar disponibilidade para iniciar primeiros diagnósticos. |

**Conclusão:** O código está pronto para promoção. A ativação pública depende
exclusivamente de decisões externas ao repositório.
