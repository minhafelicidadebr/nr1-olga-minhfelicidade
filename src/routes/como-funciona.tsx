import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, LockKeyhole } from "lucide-react";
import { WaitlistForm } from "@/components/WaitlistForm";
import { getConditionalServices, getDefinedLayerAServices } from "@/lib/services-catalog";
import { absoluteUrl } from "@/lib/seo";

const CANONICAL_URL = absoluteUrl("/como-funciona");

export const Route = createFileRoute("/como-funciona")({
  head: () => ({
    meta: [
      { title: "Como funciona · Instituto Felicidade Para Todos" },
      {
        name: "description",
        content:
          "Conheça a sequência assistida da jornada, os pré-requisitos, os limites e os gates para fases futuras.",
      },
      { property: "og:url", content: CANONICAL_URL },
    ],
    links: [{ rel: "canonical", href: CANONICAL_URL }],
  }),
  component: ComoFuncionaPage,
});

function ComoFuncionaPage() {
  const available = getDefinedLayerAServices();
  const conditional = getConditionalServices();

  return (
    <main className="mx-auto max-w-5xl px-5 py-14 sm:px-8 sm:py-20">
      <p className="text-xs font-semibold uppercase tracking-widest text-primary">Método e gates</p>
      <h1 className="mt-3 font-display text-4xl font-semibold sm:text-5xl">
        Uma sequência assistida, não um salto para a ferramenta.
      </h1>
      <p className="mt-5 max-w-3xl text-base leading-7 text-muted-foreground">
        A jornada começa por compreensão, passa por preparação e só então pode considerar fases
        condicionadas. Cada etapa tem escopo e limites próprios.
      </p>

      <section className="mt-12" aria-labelledby="sequence-title">
        <h2 id="sequence-title" className="font-display text-2xl font-semibold">
          A1 → A2 → A3
        </h2>
        <ol className="mt-5 grid gap-4 md:grid-cols-3">
          {available.map((service, index) => (
            <li
              key={service.code}
              className="rounded-xl border border-border bg-card p-5 shadow-soft"
            >
              <span className="font-display text-3xl text-primary/40">0{index + 1}</span>
              <p className="mt-4 text-xs font-semibold uppercase tracking-widest text-primary">
                {service.code}
              </p>
              <h3 className="mt-1 text-xl font-semibold">{service.title}</h3>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">{service.description}</p>
              <p className="mt-4 text-sm font-medium">{service.selectionCue}</p>
            </li>
          ))}
        </ol>
      </section>

      <section
        className="mt-12 rounded-xl border border-border bg-secondary/50 p-6"
        aria-labelledby="guardrails-title"
      >
        <div className="flex items-start gap-3">
          <LockKeyhole className="mt-1 size-5 shrink-0 text-primary" aria-hidden="true" />
          <div>
            <h2 id="guardrails-title" className="font-display text-2xl font-semibold">
              Guardrails que permanecem explícitos
            </h2>
            <ul className="mt-4 grid gap-3 text-sm leading-6 text-muted-foreground sm:grid-cols-2">
              <li className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
                A1–A3 não coletam dados reais de trabalhadores.
              </li>
              <li className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
                A2 exige A1 ou evidência equivalente validada em qualificação assistida.
              </li>
              <li className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
                A3 apoia diligência de procurement, jurídico e compliance.
              </li>
              <li className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
                B1–B4 dependem de gates operacionais e científicos documentados.
              </li>
              <li className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />A
                jornada não garante conformidade nem substitui avaliação profissional.
              </li>
              <li className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />A
                demonstração usa apenas dados sintéticos.
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section className="mt-12" aria-labelledby="future-title">
        <h2 id="future-title" className="font-display text-2xl font-semibold">
          O que depende de gate
        </h2>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          {conditional.map((service) => service.code).join(", ")} são continuidade possível, não
          oferta comercial pública nesta etapa. Seus critérios precisam ser documentados e revisados
          antes de qualquer liberação.
        </p>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2">
          {conditional.map((service) => (
            <li key={service.code} className="rounded-lg border border-border p-4">
              <strong>
                {service.code} · {service.title}
              </strong>
              <p className="mt-1 text-sm text-muted-foreground">{service.gateNote}</p>
            </li>
          ))}
        </ul>
      </section>

      <section
        className="mt-12 rounded-xl border border-primary/20 bg-primary/5 p-6"
        aria-labelledby="contact-title"
      >
        <h2 id="contact-title" className="font-display text-2xl font-semibold">
          Quer confirmar o ponto de partida?
        </h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Use o formulário da jornada para registrar interesse. O contato institucional confirma
          contexto, escopo e disponibilidade.
        </p>
        <div className="mt-5">
          <WaitlistForm
            source="como_funciona"
            serviceInterest="jornada-prontidao-nr1"
            contextNote="Interesse informado na página Como funciona."
          />
        </div>
      </section>

      <div className="mt-10 flex flex-wrap gap-4 text-sm">
        <Link to="/" className="text-primary hover:underline">
          ← Início
        </Link>
        <Link to="/services" className="text-primary hover:underline">
          Ver jornada e investimento
        </Link>
        <Link to="/services" hash="contato" className="text-muted-foreground hover:underline">
          Conversar sobre o ponto de partida
        </Link>
      </div>
    </main>
  );
}
