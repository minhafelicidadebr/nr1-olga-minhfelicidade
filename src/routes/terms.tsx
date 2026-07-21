import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [{ title: "Termos de Uso · Instituto Felicidade Para Todos" }],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <p className="text-xs font-semibold uppercase tracking-widest text-amber-700">
        Documento preliminar · sujeito a revisão jurídica
      </p>
      <h1 className="mt-2 font-display text-3xl font-semibold text-foreground">Termos de Uso</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Última atualização: 21/07/2026 · Versão 0.2 (rascunho)
      </p>

      <div className="mt-8 space-y-6 text-sm leading-relaxed text-foreground">
        <section>
          <h2 className="font-display text-lg font-semibold">1. Estágio do produto</h2>
          <p className="mt-2">
            Esta plataforma encontra-se em fase de{" "}
            <strong>demonstração com dados sintéticos</strong>. Ela não deve ser utilizada para
            coletar, armazenar ou processar dados reais de trabalhadores, tampouco para produzir
            avaliações, laudos, PGR ou provas de conformidade com a NR-1.
          </p>
        </section>

        <section>
          <h2 className="font-display text-lg font-semibold">
            2. Ausência de garantia de conformidade
          </h2>
          <p className="mt-2">
            Os resultados, escores, classificações de risco e documentos gerados nesta etapa são
            ilustrativos. Não constituem parecer técnico, jurídico ou médico e não substituem
            avaliação profissional.
          </p>
        </section>

        <section>
          <h2 className="font-display text-lg font-semibold">3. Uso permitido</h2>
          <ul className="mt-2 list-disc pl-6 space-y-1">
            <li>Discovery e workshops de UX</li>
            <li>Codesign e prototipagem com dados sintéticos</li>
            <li>Demonstrações comerciais com dados fictícios</li>
          </ul>
          <p className="mt-2">
            O uso com dados reais de trabalhadores depende da conclusão dos requisitos de prontidão
            documentados internamente e da habilitação explícita de feature flags pelo time de
            engenharia.
          </p>
        </section>

        <section>
          <h2 className="font-display text-lg font-semibold">4. Cadastro e responsabilidade</h2>
          <p className="mt-2">
            O usuário é responsável pela veracidade das informações fornecidas no cadastro. Cada
            organização deve designar um administrador responsável pelo uso da plataforma dentro de
            sua empresa.
          </p>
        </section>

        <section>
          <h2 className="font-display text-lg font-semibold">5. Propriedade intelectual</h2>
          <p className="mt-2">
            O software, marca, design e metodologia são de propriedade do Instituto Felicidade Para
            Todos ou de seus licenciadores. O instrumento COPSOQ II, quando disponível, é utilizado
            sob licença do NRCWE (Dinamarca). O uso da plataforma não transfere direitos de
            propriedade intelectual ao usuário.
          </p>
        </section>

        <section>
          <h2 className="font-display text-lg font-semibold">6. Limitação de responsabilidade</h2>
          <p className="mt-2">
            Na máxima extensão permitida pela legislação aplicável, o Instituto não será responsável
            por danos indiretos, incidentais, consequenciais ou punitivos decorrentes do uso ou
            incapacidade de uso da plataforma em sua fase de demonstração.
          </p>
        </section>

        <section>
          <h2 className="font-display text-lg font-semibold">7. Modificações dos termos</h2>
          <p className="mt-2">
            Estes termos podem ser atualizados a qualquer momento. Alterações substanciais serão
            comunicadas com antecedência de 15 dias na plataforma. O uso continuado após a data de
            vigência implica aceitação dos novos termos.
          </p>
        </section>

        <section>
          <h2 className="font-display text-lg font-semibold">8. Foro e legislação</h2>
          <p className="mt-2">
            Estes termos são regidos pela legislação brasileira. Fica eleito o foro da comarca de
            São Paulo/SP para dirimir quaisquer controvérsias, com renúncia a qualquer outro, por
            mais privilegiado que seja.
          </p>
        </section>

        <section>
          <h2 className="font-display text-lg font-semibold">9. Contato</h2>
          <p className="mt-2">
            Dúvidas sobre estes termos:{" "}
            <a
              className="text-primary hover:underline"
              href="mailto:contato@felicidadeparatodos.org"
            >
              contato@felicidadeparatodos.org
            </a>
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
