import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [{ title: "Política de Privacidade · Instituto Felicidade Para Todos" }],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <p className="text-xs font-semibold uppercase tracking-widest text-amber-700">
        Documento preliminar · sujeito a revisão jurídica e do DPO
      </p>
      <h1 className="mt-2 font-display text-3xl font-semibold text-foreground">
        Política de Privacidade
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Última atualização: 21/07/2026 · Versão 0.2 (rascunho)
      </p>

      <div className="mt-8 space-y-6 text-sm leading-relaxed text-foreground">
        <section>
          <h2 className="font-display text-lg font-semibold">1. Controlador</h2>
          <p className="mt-2">
            <strong>Instituto Felicidade Para Todos</strong>
            <br />
            CNPJ: [a definir]
            <br />
            Encarregado (DPO):{" "}
            <a className="text-primary hover:underline" href="mailto:dpo@felicidadeparatodos.org">
              dpo@felicidadeparatodos.org
            </a>
          </p>
        </section>

        <section>
          <h2 className="font-display text-lg font-semibold">2. Dados tratados nesta etapa</h2>
          <p className="mt-2">
            Em modo de demonstração, tratamos apenas dados de cadastro de contas administrativas
            (nome, e-mail, organização).{" "}
            <strong>Não coletamos respostas reais de trabalhadores.</strong> Os fluxos de coleta
            operam com dados sintéticos.
          </p>
          <table className="mt-4 w-full text-xs border-collapse">
            <thead>
              <tr className="border-b">
                <th className="py-2 text-left font-semibold">Dado</th>
                <th className="py-2 text-left font-semibold">Finalidade</th>
                <th className="py-2 text-left font-semibold">Base legal (LGPD)</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              <tr>
                <td className="py-2">Nome, e-mail</td>
                <td className="py-2">Autenticação e comunicação</td>
                <td className="py-2">Execução de contrato (art. 7º, V)</td>
              </tr>
              <tr>
                <td className="py-2">Organização, cargo</td>
                <td className="py-2">Multitenancy e permissões</td>
                <td className="py-2">Execução de contrato (art. 7º, V)</td>
              </tr>
              <tr>
                <td className="py-2">
                  Respostas psicossociais <em>(fase futura)</em>
                </td>
                <td className="py-2">Avaliação NR-1</td>
                <td className="py-2">Consentimento (art. 7º, I) + Obrigação legal (art. 7º, II)</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section>
          <h2 className="font-display text-lg font-semibold">
            3. Confidencialidade e anti-correlação
          </h2>
          <p className="mt-2">
            A arquitetura separa o canal de convite do armazenamento de resposta (vide ADR-0002).
            Respostas são reportadas apenas de forma <strong>agregada</strong>, com célula mínima
            (k-anonimato ≥ 5 por unidade organizacional). Evitamos afirmar anonimato absoluto pois
            este depende de threat model em evolução.
          </p>
        </section>

        <section>
          <h2 className="font-display text-lg font-semibold">4. Compartilhamento</h2>
          <p className="mt-2">Não compartilhamos dados pessoais com terceiros, exceto:</p>
          <ul className="mt-2 list-disc pl-6 space-y-1">
            <li>
              <strong>Supabase Inc.</strong> (subprocessador de infraestrutura — hospedagem de banco
              de dados)
            </li>
            <li>
              <strong>Cloudflare Inc.</strong> (subprocessador — CDN e edge computing)
            </li>
            <li>Ordem judicial ou requisição legal fundamentada</li>
          </ul>
        </section>

        <section>
          <h2 className="font-display text-lg font-semibold">5. Retenção</h2>
          <p className="mt-2">
            Dados de cadastro: enquanto a conta estiver ativa + 6 meses após exclusão. Respostas de
            avaliação (fase futura): conforme prazo de retenção definido pelo contratante, limitado
            a 5 anos após o ciclo.
          </p>
        </section>

        <section>
          <h2 className="font-display text-lg font-semibold">
            6. Direitos do titular (LGPD art. 18)
          </h2>
          <ul className="mt-2 list-disc pl-6 space-y-1">
            <li>Confirmação e acesso aos dados</li>
            <li>Correção de dados incompletos ou inexatos</li>
            <li>Anonimização, bloqueio ou eliminação de dados desnecessários</li>
            <li>Portabilidade a outro fornecedor</li>
            <li>Eliminação dos dados tratados com consentimento</li>
            <li>Revogação do consentimento</li>
          </ul>
          <p className="mt-2">
            Solicitações:{" "}
            <a className="text-primary hover:underline" href="mailto:dpo@felicidadeparatodos.org">
              dpo@felicidadeparatodos.org
            </a>{" "}
            — prazo de resposta: 15 dias.
          </p>
        </section>

        <section>
          <h2 className="font-display text-lg font-semibold">7. Segurança</h2>
          <p className="mt-2">
            Adotamos medidas técnicas e organizacionais: criptografia em trânsito (TLS), Row Level
            Security (RLS) por organização, audit log com hash-chain, rate limiting, e feature flags
            fail-closed para funcionalidades em desenvolvimento.
          </p>
        </section>

        <section>
          <h2 className="font-display text-lg font-semibold">8. Cookies</h2>
          <p className="mt-2">
            Utilizamos apenas cookies estritamente necessários para autenticação de sessão. Não
            utilizamos cookies de rastreamento, analytics de terceiros ou publicidade.
          </p>
        </section>

        <section>
          <h2 className="font-display text-lg font-semibold">9. Transferência internacional</h2>
          <p className="mt-2">
            Os dados podem ser processados em servidores fora do Brasil (infraestrutura
            Supabase/Cloudflare). A transferência é respaldada pelas cláusulas contratuais padrão
            dos subprocessadores, em conformidade com o art. 33 da LGPD.
          </p>
        </section>

        <section>
          <h2 className="font-display text-lg font-semibold">10. Alterações desta política</h2>
          <p className="mt-2">
            Esta política pode ser atualizada. Alterações substanciais serão comunicadas com
            antecedência de 15 dias. A versão vigente estará sempre disponível em{" "}
            <Link to="/privacy" className="text-primary hover:underline">
              /privacy
            </Link>
            .
          </p>
        </section>
      </div>

      <div className="mt-10">
        <Link to="/" className="text-sm text-primary hover:underline">
          ← Voltar ao início
        </Link>
      </div>
    </main>
  );
}
