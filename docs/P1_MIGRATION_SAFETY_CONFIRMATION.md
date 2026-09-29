# Confirmação: migrations não são aplicadas automaticamente em produção

Data desta confirmação: macro-onda P1 (promotion readiness factory), base `main` `81bf9b4`.

## O que foi verificado

1. `.github/workflows/ci.yml` — único workflow do repositório (confirmado por
   busca; não existe outro arquivo em `.github/workflows/`). O job `database`
   executa exatamente:
   - `supabase start` — inicia uma pilha Postgres local efêmera via Docker.
   - `supabase db reset --local` — aplica todas as migrations de
     `supabase/migrations/` e o seed sintético **somente nessa instância
     local**, descartada ao final do job.
   - `bash supabase/tests/run-local.sh` — pgTAP contra a mesma instância local.
   - `node scripts/smoke-wave-a.mjs` — smoke funcional contra a mesma
     instância local.

   Não há, em nenhum passo, `supabase db push`, `supabase link`,
   `--project-ref`, ou qualquer variável de ambiente com token de acesso a um
   projeto Supabase remoto/real. O job `verify` (typecheck/lint/test/build)
   não toca banco de dados algum.

2. `package.json` — nenhum script chama a CLI do Supabase (`grep` por
   `supabase` nos scripts não retornou nenhuma ocorrência).

3. Todo o repositório (`grep` por `supabase db push` e `supabase link`) só
   contém essas strings em um único lugar:
   `docs/EXECUTION_LEDGER_NR1_RC1.md`, seção "S.8 Pacote de provisionamento
   remoto (**preparado, NÃO executado**)" — um runbook manual, operado por um
   humano, contra um projeto Supabase descartável e separado ("Track S"),
   explicitamente documentado como nunca devendo ser executado contra o
   backend persistente/produção. Não há automação, hook, ou script que
   dispare esse runbook.

## Conclusão

Não existe, nesta base de código, nenhum caminho automático que aplique uma
migration a um banco de dados público/produção em push, merge, ou qualquer
outro evento de CI/CD. A única forma de aplicar uma migration fora do
ambiente local efêmero de CI é uma ação manual e deliberada de um operador
humano, fora deste repositório de automação.

Esta confirmação não substitui uma auditoria de configuração de qualquer
plataforma de hospedagem/deploy externa (ex.: variáveis de ambiente
configuradas fora do repositório, hooks de deploy configurados no painel do
provedor). Ela cobre exclusivamente o que está codificado neste repositório.
