# Matriz de claims comerciais e evidências

**Status:** controle de publicação desta jornada; não é autorização científica, jurídica ou operacional.
**Fonte regulatória para validação humana:** [NR-1 vigente no Ministério do Trabalho e Emprego](https://www.gov.br/trabalho-e-emprego/pt-br/acesso-a-informacao/participacao-social/conselhos-e-orgaos-colegiados/comissao-tripartite-partitaria-permanente/normas-regulamentadora/normas-regulamentadoras-vigentes/nr-1) (o caminho do gov.br grafa “partitaria” e “normas-regulamentadora”; verificado em 2026-10-19, reconfirmado em 2026-10-20 e em 2026-10-28, quando as grafias “paritaria” e “normas-regulamentadoras” respondiam 404). Não há snapshot versionado dessa página no repositório e nenhuma obrigação, data ou orientação nova foi promovida para a copy pública nesta entrega.

## Verificação da fonte oficial (2026-10-28)

A página do MTE, consultada em 2026-10-28 pelo link acima, registra em resumo:

- A Portaria MTE nº 1.419, de 27/08/2024, aprovou a nova redação do capítulo 1.5 da NR-1 e incluiu expressamente os fatores de risco psicossociais relacionados ao trabalho no GRO.
- Depois da prorrogação feita pela Portaria MTE nº 765, de 15/05/2025, a nova redação do capítulo 1.5 entrou em vigor em 26/05/2026.
- O PGR é formalizado, no mínimo, pelo inventário de riscos ocupacionais e pelo plano de ação.
- O MTE disponibiliza instrumentos de orientação: as Perguntas frequentes sobre o GRO e o PGR (2022), o Guia de Informações sobre os Fatores de Riscos Psicossociais Relacionados ao Trabalho (2025), o Manual de Interpretação e Aplicação do Capítulo 1.5 da NR-1 (2026) e a ferramenta dinâmica Perguntas e Respostas sobre o Capítulo 1.5 (2026). A própria página os descreve como orientativos, sem substituir o texto normativo vigente.

Consequências para a copy: nenhuma obrigação ou prazo foi promovido à superfície pública, e orientação não é apresentada como norma. O rótulo “Guia MTE 2026” é impreciso, porque o Guia de fatores psicossociais é de 2025 e o instrumento de 2026 é o Manual. Ele não aparece na copy pública. Persiste em textos do produto autenticado (dashboard, mapa de maturidade, EstratégIA), que esta entrega não altera: fica como item de governança do dono do produto.

## Regra

Somente `verified_scoped` pode aparecer na superfície pública, e ainda com a qualificação indicada. `needs_validation`, `remove` e `prohibited` ficam fora da conversão. Uma ressalva negativa não libera uma afirmação positiva pendente.

| Família | Fonte verificável no repositório | Estado | Texto permitido nesta entrega | Owner para mudança |
| --- | --- | --- | --- | --- |
| A1, A2, A3 e seus valores de referência | `src/lib/services-catalog.ts` | `verified_scoped` | “a partir”, com confirmação de escopo; limite de referência derivado do catálogo | Produto/comercial |
| A2 após A1 ou evidência equivalente | catálogo e design aprovado | `verified_scoped` | Equivalência somente em qualificação assistida | Produto/comercial |
| A3 para procurement, jurídico e compliance | catálogo | `verified_scoped` | Apoio documental; não certificação, auditoria independente ou parecer jurídico | Produto/comercial |
| A1–A3 disponíveis agora | autorização e receipt históricos são de outros SHAs/janelas | `needs_validation` | `CURRENT_AUTHORIZATION=null`; registrar interesse e confirmar disponibilidade | Release/comercial |
| B1–B4, coleta e scoring | `docs/PILOT_GATE.md`, `docs/COPSOQ_II_BR_SHORT_EVIDENCE.md` | `prohibited` publicamente nesta etapa | Gates operacionais/científicos, dados sintéticos e proibição de dados reais | Científico/operacional |
| COPSOQ, licença e aprovação científica | `docs/COPSOQ_II_BR_SHORT_EVIDENCE.md` (`LICENSE_STATUS=GOVERNANCE_PENDING`) | `needs_validation` | Não promover licença ou aprovação; manter pendência/gate | Científico/licenciamento |
| Exibição de instrumentos | Manifestos versionados e `DEMO_INSTRUMENT` | `verified_scoped` | Separar especificação nominal, formulário vinculado e amostra sintética de 16 itens; não exibir duração sem fonte metodológica versionada | Produto/ciência |
| ISO 45003 e o rótulo “Guia MTE 2026” (impreciso: ver verificação de 2026-10-28) | ausência de evidência primária versionada para esta copy | `remove` | Não mencionar na conversão | Jurídico/regulatório |
| NR-1, datas, obrigação, fiscalização e multa | página MTE consultada acima, sem snapshot versionado no repositório | `needs_validation` / `prohibited` como medo | Não converter orientação em obrigação nem usar urgência, multa ou medo | Jurídico/regulatório |
| LGPD, bases legais e transferência | Política preliminar e ADR; revisão jurídica pendente | `needs_validation` | Descrever finalidade e pendência; não afirmar conformidade jurídica | Jurídico/DPO |
| Privacidade, RLS e subprocessadores | migrations, ADR e documentação interna | `verified_scoped` | Limites e documentação existentes; não promessa de risco zero ou anonimato absoluto | Segurança/DPO |
| Dados sintéticos | `StageBanner`, flags e evidências | `verified_scoped` | Demonstração somente sintética; não inserir dados reais de trabalhadores | Produto/segurança |
| Profissionais responsáveis, assinatura e AEP/AET | gates/documentos internos, sem credencial pública comprovada | `needs_validation` | Responsabilidade profissional permanece fora da promessa da jornada | Jurídico/SST |
| ROI, economia, retorno, clientes e credenciais | sem evidência de custos/retorno/credenciais nesta entrega | `prohibited` | Remover da conversão; benchmark fica somente no relatório | Comercial |
| SaaS, planos, SLA e billing | `src/lib/saas/plans.ts` declara ilustrativos e billing inativo | `prohibited` publicamente | `/pricing` redireciona para `/services#investimento`; planos ficam internos | Produto/engenharia |
| Chat público, RAG e fontes | implementação pública aposentada localmente com 410; estado remoto não verificado | `remove` | Handoff estático ao formulário; não declarar aposentadoria remota | Segurança/engenharia |

## Distinção operacional

Permitido: “não garante conformidade”, “não substitui avaliação profissional”, “dados sintéticos”, “não inserir dados reais de trabalhadores”, “depende de gates” e “sujeito à confirmação de escopo”.

Proibido: afirmar conformidade, anonimato absoluto, auditoria/fiscalização pronta, resultado garantido, ROI/economia, licença/aprovação não documentada, RAG público, credenciais institucionais ou disponibilidade SaaS contratável.

## Disponibilidade e autorização futura

`CURRENT_AUTHORIZATION` permanece `null`. Para uma mudança futura, `AuthorizationRecord` exige versão do registro, `authorizationId`, owner, `issuedAt`, SHA do commit, hash do manifesto, janela de validade e snapshot de capacidade com fonte, observação, validade, limites e contadores. O estado positivo só pode ser emitido quando todos esses dados forem válidos e compatíveis com a build.

## Limitações

A função remota antiga de chat não foi consultada, listada, removida ou publicada nesta entrega. O tombstone local e o teste do handler (executado pelo Vitest em `npm test`) não provam o estado remoto. A ativação de coleta real, promoção científica, alteração de banco e deploy continuam fora do escopo.
