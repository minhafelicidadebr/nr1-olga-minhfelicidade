# CURRENT_STATE — Onda 0 Baseline

**Snapshot:** 31/07/2026  
**SHA:** `3899091` (main antes da Onda 0)  
**Branch ativa:** `fix/onda0-baseline-integrity`

## Identidade

| Campo | Valor |
|---|---|
| Produto canônico | Felicidade NR-1 |
| Short name | NR-1 Olga |
| Repositório | `minhafelicidadebr/nr1-olga-minhfelicidade` |
| Owner | Instituto Felicidade Para Todos |
| Aliases (a eliminar) | APP-C, PulsoLab NR-1 |

## Migrations

- 26 arquivos canônicos (13 duplicatas do agente Lovable removidas).
- Todas aplicadas no banco `taoxjkinvloceuoqewci` via SQL Editor.
- `runtime_gates` ativo com `risk_engine = true`.

## Instrumento

| Manifesto | Status | Licença |
|---|---|---|
| `copsoq2_curto_pt_v1` | `in_review` | UNVERIFIED |
| `copsoq2_medio_pt_v1` | `in_review` | UNVERIFIED |
| `demo_percepcao_v1` | `demo` | N/A (sintético) |

Nenhum instrumento está `production_approved`. Coleta real **bloqueada**.

## Coleta

**Bloqueada.** Gate `GO_FOR_COLLECTION` não existe formalmente. A UI renderiza
apenas o `DEMO_INSTRUMENT` (16 itens) para qualquer ciclo.

## Billing

**Scaffold.** Webhook retorna 200 sem persistir. Entitlement não é concedido.

## CI

Typecheck + lint + test (228) + build → verde localmente.
GitHub Actions CI: typecheck, lint, unit, build.

## P0 corrigidos nesta onda

1. ~~P0-1 Migrations duplicadas~~ → 13 removidas.
2. ~~P0-2 Bug `isCopsoqIIManifest`~~ → prefixo `copsoq2_` aceito, testes com manifestos reais.
3. ~~P0-3 Contradição de licença~~ → rebaixada para "UNVERIFIED", sem "licença de uso comercial".
4. P0-4 Billing sem persistência → scaffold documentado, não operacional. Fora do escopo Onda 0.

## P1 corrigidos nesta onda

- ~~P1-1 Backend remoto como fallback~~ → `vite.config.ts` faz `throw` quando variáveis ausentes.
- ~~P1-6 Overclaims na landing~~ → "COPSOQ II adaptado MTE" → "(em revisão)", "10 docs" → "9", "Certificado de Conformidade" removido.

## Release status

**NO-GO para produção e coleta real.** GO para demonstração sintética local.
