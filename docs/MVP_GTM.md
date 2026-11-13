# Histórico de Go-To-Market — substituído pela jornada única

> **HISTÓRICO — NÃO PUBLICAR COMO OFERTA ATUAL.**

Este documento registra decisões anteriores sobre marketing, planos SaaS, lista de espera e billing. A proposta pública vigente é a **Jornada de Prontidão e Governança NR-1** em `/services`; a rota `/pricing` é compatibilidade e redireciona para `/services#investimento`.

## Estado atual

- A1 — Compreender é o ponto de entrada recomendado.
- A2 — Preparar exige A1 ou evidência equivalente validada em qualificação assistida.
- A3 — Comprovar é complemento opcional para procurement, jurídico e compliance.
- B1–B4 continuam condicionados a gates operacionais e científicos.
- A demonstração usa dados sintéticos; não inserir dados reais de trabalhadores.
- `CURRENT_AUTHORIZATION=null`; o público registra interesse e confirma escopo/disponibilidade.
- O billing SaaS permanece inativo e `src/lib/saas/plans.ts` é somente fonte interna de entitlements.

Nenhuma tabela de planos, preço mensal, checkout, SLA ou disponibilidade self-service deve ser copiada deste histórico para a superfície pública.

## Variáveis de ambiente do billing (referência operacional)

> **O billing permanece inativo e fechado por padrão (fail-closed). Nada nesta PR o ativa.** A tabela restaura, do histórico de `origin/main`, apenas os **nomes** das variáveis lidas por `src/lib/saas/billing-stripe.ts` e por `src/lib/flags.ts`. Ela não autoriza cobrança, não cria rota de checkout nem de webhook e não define valores.

Configure os valores somente nos secrets do ambiente (Lovable Cloud → Secrets). Nunca os registre no repositório, em arquivos `.env` versionados, em logs ou em tickets. Ativar o billing depende dos gates da Onda 6 e de decisão comercial, jurídica e de capacidade registrada fora deste repositório.

`getBillingProvider()` só usa o Stripe quando `FLAG_BILLING` é exatamente `true` **e** `STRIPE_SECRET_KEY` está configurada. Em qualquer outro caso o provider desabilitado responde e toda operação de cobrança falha.

| Variável                                   | Descrição                                                                                                       |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| `FLAG_BILLING`                             | `true` ativa a cobrança; qualquer outro valor ou ausência mantém desligada. `VITE_FLAG_BILLING` tem precedência |
| `STRIPE_SECRET_KEY`                        | chave secreta do Stripe; sem ela o provider Stripe não é criado                                                 |
| `STRIPE_WEBHOOK_SECRET`                    | secret do endpoint de webhook                                                                                   |
| `STRIPE_PRICE_ESSENCIAL`                   | price id do plano Essencial                                                                                     |
| `STRIPE_PRICE_PROFISSIONAL`                | price id do plano Profissional                                                                                  |
| `STRIPE_PRICE_ENTERPRISE`                  | price id do plano Enterprise                                                                                    |
| `STRIPE_SUCCESS_URL` / `STRIPE_CANCEL_URL` | URLs de retorno do checkout; sem valor, o código usa endereços de exemplo (`app.example.com`)                   |
