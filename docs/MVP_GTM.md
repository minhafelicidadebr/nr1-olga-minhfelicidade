# MVP Go-To-Market — o que dá para promover agora

## Decisão (Tree of Thoughts)

Avaliados 3 caminhos para começar a promover o SaaS:

| Caminho                           | Bloqueio                                       | Veredito                            |
| --------------------------------- | ---------------------------------------------- | ----------------------------------- |
| Billing real (Stripe)             | Conta de gateway + secrets + decisão comercial | Adiado (Onda 6)                     |
| **Marketing + captação de leads** | Nenhum                                         | **Escolhido — MVP promovível hoje** |
| Demo self-service polida          | —                                              | Complementar                        |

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
- [x] Integrar gateway de cobrança (Onda 6) — provider Stripe em
      `src/lib/saas/billing-stripe.ts` (checkout via API, verificação de
      assinatura de webhook via Web Crypto, mapeamento de eventos testado).
      `getBillingProvider()` só ativa o Stripe com `FLAG_BILLING=true` **E**
      `STRIPE_SECRET_KEY` configurado (fail-closed). Falta: criar a rota de
      webhook (`/api/billing/webhook`) que chama `verifyStripeWebhookSignature` + `parseStripeEvent` + `processWebhook`, e a rota de checkout.
- [ ] Habilitar `FLAG_BILLING` + configurar secrets após gates da Onda 6

### Variáveis de ambiente do billing (configurar no Lovable Cloud → Secrets)

| Variável                                   | Descrição                                            |
| ------------------------------------------ | ---------------------------------------------------- |
| `FLAG_BILLING`                             | `true` para ativar cobrança (fail-closed por padrão) |
| `STRIPE_SECRET_KEY`                        | chave secreta do Stripe (`sk_live_...`)              |
| `STRIPE_WEBHOOK_SECRET`                    | secret do endpoint de webhook (`whsec_...`)          |
| `STRIPE_PRICE_ESSENCIAL`                   | price id do plano Essencial                          |
| `STRIPE_PRICE_PROFISSIONAL`                | price id do plano Profissional                       |
| `STRIPE_PRICE_ENTERPRISE`                  | price id do plano Enterprise                         |
| `STRIPE_SUCCESS_URL` / `STRIPE_CANCEL_URL` | URLs de retorno do checkout                          |

- [ ] Instrumento COPSOQ real para desbloquear avaliação com dados reais
