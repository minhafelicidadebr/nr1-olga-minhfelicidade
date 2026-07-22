# MVP Go-To-Market — o que dá para promover agora

## Decisão (Tree of Thoughts)

Avaliados 3 caminhos para começar a promover o SaaS:

| Caminho | Bloqueio | Veredito |
| --- | --- | --- |
| Billing real (Stripe) | Conta de gateway + secrets + decisão comercial | Adiado (Onda 6) |
| **Marketing + captação de leads** | Nenhum | **Escolhido — MVP promovível hoje** |
| Demo self-service polida | — | Complementar |

Racional: só o caminho de marketing/captação é executável sem bloqueio externo e
sem créditos. Permite anunciar a proposta, medir demanda e validar planos ANTES
de investir na cobrança real.

## O que o MVP promove (honestamente)

**É:** uma camada de apoio à gestão de fatores psicossociais — organiza
diagnóstico, apoia plano de ação e documentação, com revisão humana.
Demonstração com dados sintéticos.

**Não é (ainda):** avaliação psicossocial real, laudo, PGR ou prova de
conformidade NR-1. Isso depende de instrumento licenciado (COPSOQ II) + revisão
científica — ver `docs/COPSOQ_ONBOARDING.md`.

## O que foi entregue para promover

- **/pricing**: página de planos (reusa `src/lib/saas/plans.ts`), preços
  ilustrativos, CTA de captação por e-mail (zero backend, funciona hoje).
- **Lista de espera**: CTA mailto para capturar interesse enquanto o
  self-service não abre.
- **SEO honesto**: removidos os claims "Execução completa" / "provar
  conformidade" dos meta tags da landing (alinhado à Onda 0).

## Funil MVP (sem backend de cobrança)

1. Tráfego → landing → **/pricing**
2. Lead clica "Solicitar acesso" / "Lista de espera" → e-mail para
   `contato@felicidadeparatodos.org`
3. Time comercial qualifica e agenda demo (dados sintéticos)
4. Codesign / design partner em ambiente sintético

## Próximos passos (quando houver créditos/decisão)

- [x] Substituir mailto por tabela `leads` no Supabase + form (captura estruturada)
      — migration `20260721100000_leads_capture.sql` (RLS fail-closed, RPC
      `submit_lead` com rate limit) + `src/components/WaitlistForm.tsx` na /pricing.
      Backoffice lê `leads` via service_role. mailto permanece como fallback.
- [ ] Integrar gateway de cobrança (Onda 6) — scaffold em `src/lib/saas/billing.ts`
- [ ] Habilitar `VITE_FLAG_BILLING` após gates
- [ ] Instrumento COPSOQ real para desbloquear avaliação com dados reais
