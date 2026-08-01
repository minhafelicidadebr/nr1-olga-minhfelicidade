import { createFileRoute, Link } from "@tanstack/react-router";
import { WaitlistForm } from "@/components/WaitlistForm";

export const Route = createFileRoute("/como-funciona")({
    head: () => ({
        meta: [
            { title: "Como funciona · Instituto Felicidade Para Todos" },
            {
                name: "description",
                content:
                    "Metodologia, cadeia operacional e gates da plataforma de gestão NR-1. COPSOQ II, revisão humana, privacidade e limitações.",
            },
        ],
    }),
    component: ComoFuncionaPage,
});

const CHAIN = [
    { n: "1", t: "Promoção e lead", d: "Serviços promovidos com claims prudentes. Lead qualificado via formulário." },
    { n: "2", t: "Diagnóstico de prontidão", d: "Mapa de maturidade, gaps e plano 30/60/90 dias. Sem dados de trabalhadores." },
    { n: "3", t: "Governança e planejamento", d: "RACI, políticas, privacidade, plano de comunicação, readiness gate." },
    { n: "4", t: "Gate do instrumento", d: "Instrumento production_approved, licença verificada, scoring testado." },
    { n: "5", t: "Gate de coleta", d: "Anti-correlação, k-anonimato, staging, suporte, decisão formal." },
    { n: "6", t: "Campanha COPSOQ II", d: "Coleta real, agregação protegida, scoring por dimensão." },
    { n: "7", t: "Contextualização (AEP)", d: "Revisão técnica humana: P×S, inventário, plano de ação." },
    { n: "8", t: "Documentos e devolutiva", d: "Inventário, plano, devolutiva aos trabalhadores. Sem certificado de conformidade." },
    { n: "9", t: "Controles e eficácia", d: "Implementação de medidas, evidência de eficácia, risco residual." },
    { n: "10", t: "Reavaliação", d: "Novo ciclo, comparação temporal, QBR, renovação." },
];

const PRINCIPLES = [
    "O GRO é um processo contínuo e sistemático.",
    "Fatores psicossociais integram o GRO (NR-1 + NR-17).",
    "A AEP é a abordagem inicial. AET quando necessário.",
    "Participação dos trabalhadores durante todo o ciclo.",
    "Riscos evidentes recebem medida imediata.",
    "O questionário é uma fonte de evidência, não a gestão completa.",
    "O score do COPSOQ II não é o risco ocupacional final.",
    "Medida declarada não reduz risco sem evidência de eficácia.",
    "A organização mantém a responsabilidade pelo GRO.",
];

function ComoFuncionaPage() {
    return (
        <main className="mx-auto max-w-5xl px-6 py-16">
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">
                Metodologia e operação
            </p>
            <h1 className="mt-2 font-display text-3xl font-semibold text-foreground">Como funciona</h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
                Plataforma assistida para gestão dos fatores de riscos psicossociais relacionados ao
                trabalho. Cada etapa tem gates que impedem avanço sem os pré-requisitos comprovados.
            </p>

            {/* Princípios */}
            <section className="mt-12">
                <h2 className="font-display text-xl font-semibold text-foreground">
                    Fundamento operacional
                </h2>
                <ol className="mt-4 grid gap-2 sm:grid-cols-2">
                    {PRINCIPLES.map((p, i) => (
                        <li key={i} className="flex gap-2 text-sm text-muted-foreground">
                            <span className="font-bold text-primary">{i + 1}.</span>
                            {p}
                        </li>
                    ))}
                </ol>
            </section>

            {/* Cadeia */}
            <section className="mt-12">
                <h2 className="font-display text-xl font-semibold text-foreground">Cadeia operacional</h2>
                <p className="mt-2 text-sm text-muted-foreground">
                    O fluxo completo, do primeiro contato até a reavaliação. Os passos 4–10 dependem dos
                    gates de instrumento e coleta.
                </p>
                <ol className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-5">
                    {CHAIN.map((s) => (
                        <li
                            key={s.n}
                            className="rounded-xl border border-border/60 bg-card p-4 shadow-soft"
                        >
                            <span className="font-display text-2xl font-semibold text-primary/40">{s.n}</span>
                            <h3 className="mt-1 text-sm font-semibold text-foreground">{s.t}</h3>
                            <p className="mt-1 text-xs text-muted-foreground">{s.d}</p>
                        </li>
                    ))}
                </ol>
            </section>

            {/* Claims */}
            <section className="mt-12 rounded-2xl border border-border bg-muted/30 p-6">
                <h2 className="font-display text-lg font-semibold text-foreground">
                    O que afirmamos — e o que não
                </h2>
                <div className="mt-4 grid gap-6 sm:grid-cols-2">
                    <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-primary">Permitido</p>
                        <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                            <li>✓ Plataforma assistida para gestão de riscos psicossociais.</li>
                            <li>✓ Instrumento aprovado após gates metodológicos.</li>
                            <li>✓ Resultados agregados com controles de privacidade.</li>
                            <li>✓ Score contextualizado e revisado por profissional.</li>
                            <li>✓ Insumos versionados para integração ao GRO/PGR.</li>
                            <li>✓ Não substitui as responsabilidades da organização.</li>
                        </ul>
                    </div>
                    <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-destructive">Proibido</p>
                        <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                            <li>✗ Conformidade garantida.</li>
                            <li>✗ PGR automático completo.</li>
                            <li>✗ Certificado de conformidade.</li>
                            <li>✗ Anonimato absoluto.</li>
                            <li>✗ Risco calculado integralmente por IA.</li>
                            <li>✗ Dispensa AEP ou AET.</li>
                            <li>✗ COPSOQ II licenciado (sem recibo jurídico).</li>
                        </ul>
                    </div>
                </div>
            </section>

            {/* CTA */}
            <section className="mt-12 rounded-2xl border border-primary/20 bg-primary/5 p-6">
                <h2 className="font-display text-lg font-semibold text-foreground">Quer saber mais?</h2>
                <p className="mb-5 mt-2 text-sm text-muted-foreground">
                    Deixe seu interesse e conversamos sobre a jornada adequada para sua organização.
                </p>
                <WaitlistForm source="como_funciona" />
            </section>

            <div className="mt-10 flex flex-wrap gap-4 text-sm">
                <Link to="/" className="text-primary hover:underline">
                    ← Início
                </Link>
                <Link to="/services" className="text-muted-foreground hover:underline">
                    Serviços
                </Link>
                <Link to="/pricing" className="text-muted-foreground hover:underline">
                    Planos
                </Link>
            </div>
        </main>
    );
}
