# RUNBOOK — Resposta a Incidentes (App Base NR-1)

Estágio atual: **DEMO SINTÉTICA**. Este runbook prepara o piloto (Onda 5).
Ajuste contatos e severidades antes do go-live.

## Severidades

| Sev  | Definição                                                             | Resposta          | Comunicação             |
| ---- | --------------------------------------------------------------------- | ----------------- | ----------------------- |
| SEV1 | Vazamento de dados, quebra de anti-correlação, exposição de respostas | Imediata, on-call | DPO + liderança em ≤ 1h |
| SEV2 | Indisponibilidade total, falha de auth, corrupção de audit chain      | ≤ 30 min          | Time + cliente afetado  |
| SEV3 | Degradação parcial, erro em geração de documento                      | ≤ 4h úteis        | Time                    |
| SEV4 | Bug cosmético, melhoria                                               | Backlog           | —                       |

## Papéis

- **Incident Commander (IC):** coordena, decide, comunica.
- **Operador técnico:** investiga e mitiga.
- **DPO/Privacidade:** avalia impacto LGPD (obrigatório em SEV1).
- **Comunicação:** cliente/stakeholders.

## Fluxo geral

1. **Detectar** — alerta, log estruturado (`src/lib/observability`), relato.
2. **Declarar** — abrir incidente, definir severidade e IC.
3. **Conter** — usar feature flags fail-closed para desligar o recurso afetado
   (ver abaixo). Preferir contenção reversível.
4. **Erradicar** — corrigir causa raiz.
5. **Recuperar** — restaurar operação; validar com testes/health.
6. **Post-mortem** — sem culpados, com ações e prazos.

## Botões de contenção (kill switches)

Todas as operações reais são governadas por flags fail-closed. Em incidente,
**desligar** (setar != "true") e reimplantar:

| Recurso             | Flag                                                   | Efeito ao desligar       |
| ------------------- | ------------------------------------------------------ | ------------------------ |
| Campanhas reais     | `VITE_FLAG_REAL_CAMPAIGNS`                             | bloqueia abertura/coleta |
| Motor de risco      | `VITE_FLAG_RISK_ENGINE` + `runtime_gates.risk_engine` | bloqueia classificação   |
| Documentos oficiais | `VITE_FLAG_OFFICIAL_DOCUMENTS`                         | só rascunhos demo        |
| Billing             | `VITE_FLAG_BILLING`                                    | desabilita cobrança      |

No banco, `compute_cycle_risk` já é fail-closed (exige o gate `risk_engine`
habilitado em `public.runtime_gates`). Para conter em incidente:

```sql
UPDATE public.runtime_gates SET enabled = false WHERE key = 'risk_engine';
```

Efeito imediato, sem republicar o app — a função consulta a tabela a cada
chamada. `updated_by`/`updated_at` registram a ação.

## Playbooks específicos

### Suspeita de quebra de anti-correlação (SEV1)

1. Desligar `VITE_FLAG_REAL_CAMPAIGNS`.
2. Confirmar que `responses` não possui coluna/vínculo com `invitations`
   (removido na migration `20260718140000`).
3. DPO avalia notificação ANPD/titulares conforme LGPD.

### Audit chain quebrada (SEV2)

1. Rodar `verify_audit_chain()` para localizar o ponto de quebra.
2. Verificar concorrência/locks (advisory lock por org em `append_audit_event`).
3. Nunca "corrigir" hashes manualmente; documentar e preservar evidência.

### Abuso/stuffing de convite (SEV2/3)

1. Confirmar rate limit em `submit_response` (30/min por token).
2. Reduzir `max_uses` ou expirar o token do convite afetado.

## Backups e DR

- Definir RPO/RTO com o provedor (Supabase) antes do piloto.
- Testar restauração em ambiente isolado (game day) — pendente.
