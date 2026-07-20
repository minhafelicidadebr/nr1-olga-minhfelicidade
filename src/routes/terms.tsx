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
        Última atualização: 18/07/2026 · Versão 0.1 (rascunho)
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
          <p className="mt-2">
            Discovery, workshops de UX, codesign e demonstrações com dados sintéticos. O uso com
            dados reais depende da conclusão dos requisitos de prontidão descritos na documentação
            de engenharia.
          </p>
        </section>
        <section>
          <h2 className="font-display text-lg font-semibold">4. Contato</h2>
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
