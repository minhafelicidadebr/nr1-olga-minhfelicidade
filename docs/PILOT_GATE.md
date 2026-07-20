# PILOT GATE — Critérios para Piloto Controlado (Onda 5)

Documento executável. A parte automática roda com:

```bash
npm run pilot-gate
```

O piloto só é autorizado quando **(A) gates automáticos** e **(B) gate humano G3**
estiverem satisfeitos. Referência: PLANO §13 e §17.

---

## A. Gates automáticos (script `scripts/pilot-gate.mjs`)

Verifica, sem intervenção:

1. Migrations das Ondas 0–4 presentes (contenção, instrument registry,
   anti-correlação, audit hardening, risk governance, control plane).
2. Documentos de governança presentes (readiness, runbook, ADRs).
3. Módulos-núcleo presentes (flags, instruments, risk, saas, observability).
4. **Fail-closed:** nenhuma flag de operação real ligada no `.env`; estágio não é
   `producao`.

Saída não-zero **bloqueia** o piloto.

---

## B. Gate humano G3 (não automatizável)

Checklist de revisão obrigatória antes do piloto (marque manualmente):

### Ciência

- [ ] Instrumento usado no piloto está `production_approved` no Instrument Registry
      (o `demo_percepcao_v1` **não** serve para piloto real).
- [ ] Golden tests de scoring 100% verdes; paridade UI ↔ manifesto ↔ relatório.
- [ ] Licença/fonte e revisão científica independente registradas.

### Privacidade e segurança

- [ ] Threat model de anti-correlação revisado.
- [ ] Teste de tenant/RLS verde; teste de correlação; fuzz de payload.
- [ ] Consentimento versionado ativo; termos/privacidade aprovados juridicamente.
- [ ] `.env` fora do versionamento; credenciais rotacionadas.

### Risco (NR-1)

- [ ] Contextual Risk Review obrigatória; nenhum laudo automático.
- [ ] Critérios versionados; revisão independente; AEP/AET com trigger definido.
- [ ] Documentos com status/responsável/limitações; "não substitui PGR".

### Operação

- [ ] Observabilidade (logs estruturados, métricas) instrumentada nos fluxos críticos.
- [ ] Runbook publicado; on-call definido; RPO/RTO acordados e game day feito.
- [ ] Rollback testado; kill switches (flags) validados.
- [ ] Suporte, export e termination testados.

### Escopo do piloto

- [ ] 1–3 design partners; poucos estabelecimentos.
- [ ] Consentimento dos stakeholders; escopo e comunicação definidos.
- [ ] Review board e QBR agendados; decisão formal de go/no-go registrada.

---

## Critérios de saída do piloto (para escalar — Onda 6)

- Zero P0 aberto.
- E2E verde; RLS/tenant verde; privacy review; golden scoring; risk review.
- Suporte, export e termination exercitados.
- Dossiê de evidências completo.
