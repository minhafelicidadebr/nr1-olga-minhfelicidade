import { createFileRoute, Link } from "@tanstack/react-router";
import { LEGAL_DOCUMENTS, legalVersionNumber } from "@/lib/legal-documents";
import { absoluteUrl } from "@/lib/seo";

const CANONICAL_URL = absoluteUrl("/privacy");

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Política de Privacidade · Instituto Felicidade Para Todos" },
      {
        name: "description",
        content:
          "Documento preliminar sobre dados tratados nesta demonstração e no formulário de contato.",
      },
      { property: "og:url", content: CANONICAL_URL },
    ],
    links: [{ rel: "canonical", href: CANONICAL_URL }],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-14 sm:px-8 sm:py-20">
      <p className="text-xs font-semibold uppercase tracking-widest text-amber-700">
        Documento preliminar · sujeito a revisão jurídica e do DPO
      </p>
      <h1 className="mt-3 font-display text-4xl font-semibold">Política de Privacidade</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Última atualização: {LEGAL_DOCUMENTS.privacy.updatedAt} · Versão{" "}
        {legalVersionNumber(LEGAL_DOCUMENTS.privacy.version)} (rascunho)
      </p>

      <div className="mt-8 space-y-8 text-sm leading-relaxed">
        <section>
          <h2 className="font-display text-xl font-semibold">1. Responsável e contato</h2>
          <p className="mt-2">
            Instituto Felicidade Para Todos. O contato para dúvidas sobre dados é{" "}
            <a className="text-primary underline" href="mailto:dpo@felicidadeparatodos.org">
              dpo@felicidadeparatodos.org
            </a>
            . O cadastro institucional ainda precisa ser complementado e revisado.
          </p>
        </section>
        <section>
          <h2 className="font-display text-xl font-semibold">2. Dados desta etapa</h2>
          <p className="mt-2">
            O formulário de contato pode receber e-mail, organização, porte informado e setor. A
            finalidade é registrar interesse e permitir contato institucional sobre a jornada. Não
            envie respostas, dados de saúde ou identificadores de trabalhadores.
          </p>
          <p className="mt-2 font-medium">
            A demonstração usa dados sintéticos e não deve receber dados reais de trabalhadores.
          </p>
        </section>
        <section>
          <h2 className="font-display text-xl font-semibold">3. Compartilhamento e provedores</h2>
          <p className="mt-2">
            Para operar o formulário e a aplicação, os dados podem ser processados por provedores de
            infraestrutura configurados para o projeto, incluindo Supabase e Cloudflare, além de
            situações exigidas por autoridade competente. A lista, os papéis e as condições
            contratuais permanecem sujeitos à revisão jurídica e do DPO.
          </p>
        </section>
        <section>
          <h2 className="font-display text-xl font-semibold">4. Retenção e segurança</h2>
          <p className="mt-2">
            O prazo de retenção e os procedimentos de eliminação serão definidos na revisão desta
            política e no escopo institucional aplicável. O repositório documenta controles técnicos
            e organizacionais, mas esta página não constitui certificação, garantia jurídica ou
            promessa de risco zero.
          </p>
        </section>
        <section>
          <h2 className="font-display text-xl font-semibold">5. Direitos e solicitações</h2>
          <p className="mt-2">
            Solicitações relacionadas aos dados enviados podem ser encaminhadas ao contato acima. O
            atendimento, a identificação necessária e os prazos serão confirmados conforme a versão
            revisada desta política.
          </p>
        </section>
        <section>
          <h2 className="font-display text-xl font-semibold">6. Transferências e alterações</h2>
          <p className="mt-2">
            A infraestrutura pode envolver processamento fora do Brasil. Esta versão preliminar não
            afirma uma conclusão jurídica sobre transferência internacional; a análise específica
            permanece pendente. Esta política pode ser atualizada após revisão documentada.
          </p>
        </section>
      </div>

      <div className="mt-10 flex gap-4 text-sm">
        <Link to="/" className="text-primary hover:underline">
          ← Início
        </Link>
        <Link to="/services" className="text-primary hover:underline">
          Jornada de serviços
        </Link>
        <Link to="/terms" className="text-muted-foreground hover:underline">
          Termos
        </Link>
      </div>
    </main>
  );
}
