import { createFileRoute, Link } from "@tanstack/react-router";
import { LEGAL_DOCUMENTS, legalVersionNumber } from "@/lib/legal-documents";
import { absoluteUrl } from "@/lib/seo";

const CANONICAL_URL = absoluteUrl("/terms");

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Termos de Uso · Instituto Felicidade Para Todos" },
      {
        name: "description",
        content: "Termos preliminares para a demonstração sintética e para a jornada assistida.",
      },
      { property: "og:url", content: CANONICAL_URL },
    ],
    links: [{ rel: "canonical", href: CANONICAL_URL }],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-14 sm:px-8 sm:py-20">
      <p className="text-xs font-semibold uppercase tracking-widest text-amber-700">
        Documento preliminar · sujeito a revisão jurídica
      </p>
      <h1 className="mt-3 font-display text-4xl font-semibold">Termos de Uso</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Última atualização: {LEGAL_DOCUMENTS.terms.updatedAt} · Versão{" "}
        {legalVersionNumber(LEGAL_DOCUMENTS.terms.version)} (rascunho)
      </p>

      <div className="mt-8 space-y-8 text-sm leading-relaxed">
        <section>
          <h2 className="font-display text-xl font-semibold">
            1. Demonstração e jornada assistida
          </h2>
          <p className="mt-2">
            A plataforma pública e a demonstração trabalham com dados sintéticos. Não insira dados
            reais de trabalhadores. A Jornada de Prontidão e Governança NR-1 é uma oferta assistida
            de escopo confirmado em conversa institucional; não há checkout ou assinatura
            self-service nesta superfície.
          </p>
        </section>
        <section>
          <h2 className="font-display text-xl font-semibold">2. Limites</h2>
          <p className="mt-2">
            Os materiais e resultados da demonstração não constituem parecer técnico, jurídico ou
            médico, não produzem diagnóstico individual, laudo ou PGR e não substituem avaliação ou
            responsabilidade profissional. Nenhum conteúdo garante conformidade, resultado
            financeiro ou aceitação por autoridade.
          </p>
        </section>
        <section>
          <h2 className="font-display text-xl font-semibold">3. Fases condicionadas</h2>
          <p className="mt-2">
            B1–B4 dependem de gates operacionais e científicos documentados. A presença de uma
            descrição de arquitetura não é autorização para coleta ou uso real. Qualquer
            demonstração futura continua limitada a dados sintéticos até liberação formal.
          </p>
        </section>
        <section>
          <h2 className="font-display text-xl font-semibold">4. Materiais e direitos</h2>
          <p className="mt-2">
            Software, marca, design e materiais pertencem ao Instituto ou a seus respectivos
            titulares. A disponibilidade e as condições de qualquer instrumento ou material de
            terceiros dependem de autorização documentada e não são afirmadas por esta página.
          </p>
        </section>
        <section>
          <h2 className="font-display text-xl font-semibold">5. Responsabilidade do usuário</h2>
          <p className="mt-2">
            O usuário deve fornecer apenas informações necessárias para o contato e não inserir
            dados de trabalhadores. O escopo, os responsáveis e as condições de qualquer trabalho
            serão confirmados separadamente.
          </p>
        </section>
        <section>
          <h2 className="font-display text-xl font-semibold">6. Atualizações e contato</h2>
          <p className="mt-2">
            Estes termos são preliminares e podem ser atualizados após revisão documentada. Dúvidas
            podem ser encaminhadas a{" "}
            <a className="text-primary underline" href="mailto:contato@felicidadeparatodos.org">
              contato@felicidadeparatodos.org
            </a>
            .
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
        <Link to="/privacy" className="text-muted-foreground hover:underline">
          Privacidade
        </Link>
      </div>
    </main>
  );
}
