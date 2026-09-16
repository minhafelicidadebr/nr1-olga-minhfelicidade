import { ArrowRight, Check, MessageCircleMore, Sparkles, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

export const ESTRATEGIA_OPEN_EVENT = "estrategia:open";

export function askEstrategia(prompt?: string) {
  window.dispatchEvent(new CustomEvent(ESTRATEGIA_OPEN_EVENT, { detail: { prompt } }));
}

/** 1. Barra de progresso de leitura — orienta o visitante e reduz abandono. */
export function ReadingProgress() {
  const [ratio, setRatio] = useState(0);

  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setRatio(max > 0 ? Math.min(1, window.scrollY / max) : 0);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <div className="fixed inset-x-0 top-0 z-[60] h-0.5 bg-transparent" aria-hidden>
      <div
        className="h-full bg-gradient-brand transition-[width] duration-150"
        style={{ width: `${(ratio * 100).toFixed(2)}%` }}
      />
    </div>
  );
}

/** 2. Botão contextual por seção: leva a dúvida daquela seção direto para a IA. */
export function AskEstrategiaInline({
  prompt,
  label = "Perguntar à Sra. EstratégIA",
  invert = false,
}: {
  prompt: string;
  label?: string;
  invert?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={() => askEstrategia(prompt)}
      className={`group inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition ${
        invert
          ? "border-gold/40 bg-ink-2/60 text-ink-foreground hover:bg-ink-2"
          : "border-border bg-card text-foreground hover:border-primary/40 hover:bg-secondary"
      }`}
    >
      <Sparkles className="h-3.5 w-3.5 text-gold" />
      {label}
      <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
    </button>
  );
}

/** 3. CTA persistente que aparece após engajamento real (não intrusivo no topo). */
export function StickyConversionBar() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > window.innerHeight * 1.2);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (!visible) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-ink-border bg-ink/95 px-4 py-3 backdrop-blur md:hidden">
      <div className="flex items-center gap-3">
        <p className="min-w-0 flex-1 text-[11px] leading-snug text-ink-muted">
          Diagnóstico de prontidão NR-1 psicossocial com evidências auditáveis.
        </p>
        <a
          href="#contato"
          className="shrink-0 rounded-full bg-gold px-4 py-2 text-xs font-semibold text-gold-foreground"
        >
          Falar com o Instituto
        </a>
      </div>
    </div>
  );
}

const QUIZ = [
  {
    q: "Sua empresa já mapeou fatores psicossociais com instrumento validado?",
    hint: "COPSOQ II ou equivalente, com agregação protegida.",
  },
  {
    q: "Existe plano de ação com responsáveis, prazos e hierarquia de controles?",
    hint: "Registro vivo, não apenas apresentação.",
  },
  {
    q: "As decisões e evidências ficam documentadas para auditoria e fiscalização?",
    hint: "Trilha rastreável de quem decidiu o quê e quando.",
  },
  {
    q: "O tema é acompanhado por conselho ou diretoria em ciclo definido?",
    hint: "Governança recorrente, com indicadores.",
  },
];

/** 4. Diagnóstico rápido de prontidão: microcompromisso que gera clareza e contexto. */
export function ReadinessQuiz() {
  const [answers, setAnswers] = useState<(boolean | null)[]>(() => QUIZ.map(() => null));
  const answered = answers.filter((a) => a !== null).length;
  const score = answers.filter((a) => a === true).length;
  const done = answered === QUIZ.length;

  const verdict = useMemo(() => {
    if (score <= 1)
      return {
        label: "Base inicial",
        text: "O caminho começa por diagnóstico e desenho de governança antes de qualquer documento.",
      };
    if (score <= 2)
      return {
        label: "Em construção",
        text: "Há iniciativas isoladas. O ganho está em conectar diagnóstico, plano e evidência.",
      };
    if (score === 3)
      return {
        label: "Estruturado",
        text: "Falta pouco para uma trilha auditável completa. Vale revisar consistência e cadência.",
      };
    return {
      label: "Avançado",
      text: "Estrutura madura. O foco passa a ser sustentar cadência, revisão humana e comparabilidade.",
    };
  }, [score]);

  return (
    <div className="rounded-3xl border border-border bg-card p-6 shadow-soft sm:p-8">
      <p className="text-[11px] font-semibold uppercase tracking-widest text-primary">
        Diagnóstico rápido · 4 perguntas
      </p>
      <h3 className="mt-2 font-display text-2xl font-semibold text-foreground">
        Onde sua empresa está hoje?
      </h3>
      <p className="mt-2 text-sm text-muted-foreground">
        Nenhum dado é enviado. O resultado é uma leitura orientativa, não uma avaliação NR-1.
      </p>

      <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden>
        <div
          className="h-full bg-gradient-brand transition-all duration-500"
          style={{ width: `${(answered / QUIZ.length) * 100}%` }}
        />
      </div>

      <ul className="mt-6 space-y-4">
        {QUIZ.map((item, index) => (
          <li key={item.q} className="border-b border-border pb-4 last:border-0 last:pb-0">
            <p className="text-sm font-medium text-foreground">{item.q}</p>
            <p className="mt-1 text-xs text-muted-foreground">{item.hint}</p>
            <div className="mt-3 flex gap-2">
              {[
                { value: true, label: "Sim" },
                { value: false, label: "Ainda não" },
              ].map((option) => {
                const active = answers[index] === option.value;
                return (
                  <button
                    key={option.label}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setAnswers((prev) =>
                        prev.map((value, i) => (i === index ? option.value : value)),
                      )
                    }
                    className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background text-muted-foreground hover:border-primary/40"
                    }`}
                  >
                    {active && <Check className="h-3 w-3" />}
                    {option.label}
                  </button>
                );
              })}
            </div>
          </li>
        ))}
      </ul>

      {done && (
        <div className="mt-6 rounded-2xl border border-primary/25 bg-primary/5 p-5">
          <div className="flex items-baseline gap-3">
            <span className="font-display text-3xl font-semibold text-primary">{score}/4</span>
            <span className="text-sm font-semibold text-foreground">{verdict.label}</span>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{verdict.text}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                askEstrategia(
                  `Fiz o diagnóstico rápido e minha empresa marcou ${score} de 4 (${verdict.label}). Quais seriam os próximos passos prioritários no meu caso?`,
                )
              }
              className="inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-xs font-semibold text-ink-foreground transition hover:bg-ink-2"
            >
              <MessageCircleMore className="h-4 w-4" />
              Interpretar com a Sra. EstratégIA
            </button>
            <a
              href="#contato"
              className="inline-flex items-center gap-2 rounded-full border border-border px-5 py-2.5 text-xs font-semibold text-foreground transition hover:bg-secondary"
            >
              Falar com o Instituto <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      )}
    </div>
  );
}

const INVITE_KEY = "ifpt-exit-invite-shown";

/** 5. Convite de saída (uma vez por visitante), com escolha clara e sem pressão. */
export function ExitInvite() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (window.localStorage.getItem(INVITE_KEY)) return;
    let done = false;
    const trigger = () => {
      if (done) return;
      done = true;
      window.localStorage.setItem(INVITE_KEY, "1");
      setOpen(true);
    };
    const onMouseOut = (event: MouseEvent) => {
      if (event.clientY <= 4 && !event.relatedTarget) trigger();
    };
    const timer = window.setTimeout(() => {
      if (window.scrollY > window.innerHeight * 2.5) trigger();
    }, 45000);
    document.addEventListener("mouseout", onMouseOut);
    return () => {
      document.removeEventListener("mouseout", onMouseOut);
      window.clearTimeout(timer);
    };
  }, []);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] grid place-items-center bg-ink/60 p-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(event) => event.target === event.currentTarget && setOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Convite para orientação"
        className="relative w-full max-w-md rounded-3xl border border-border bg-card p-7 shadow-elegant"
      >
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Fechar convite"
          className="absolute right-4 top-4 text-muted-foreground transition hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
        <p className="text-[11px] font-semibold uppercase tracking-widest text-primary">
          Antes de sair
        </p>
        <h3 className="mt-2 font-display text-2xl font-semibold text-foreground">
          Leve uma orientação, não só informação
        </h3>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Em dois minutos a Sra. EstratégIA transforma sua dúvida sobre riscos psicossociais em um
          primeiro passo concreto para RH, SST e conselho. Sem cadastro para começar.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              askEstrategia(
                "Quero entender o primeiro passo para minha empresa na NR-1 psicossocial.",
              );
            }}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-gold px-5 py-2.5 text-sm font-semibold text-gold-foreground transition hover:bg-gold/90"
          >
            Conversar agora <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-full border border-border px-5 py-2.5 text-sm font-semibold text-muted-foreground transition hover:bg-secondary"
          >
            Continuar lendo
          </button>
        </div>
      </div>
    </div>
  );
}
