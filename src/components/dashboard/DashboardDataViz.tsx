import { motion, useReducedMotion } from "motion/react";
import type { MaturityAxis } from "@/lib/maturity";

const EASE = [0.16, 1, 0.3, 1] as const;

function tone(score: number) {
  if (score >= 70) return { bar: "bg-primary", text: "text-primary", label: "Consolidado" };
  if (score >= 40) return { bar: "bg-gold", text: "text-foreground", label: "Em evolução" };
  return { bar: "bg-destructive", text: "text-destructive", label: "Prioridade" };
}

/** Animated progress bar — transform only, respects reduced motion. */
export function AnimatedBar({ value, className = "bg-primary" }: { value: number; className?: string }) {
  const reduce = useReducedMotion();
  const v = Math.min(100, Math.max(0, value)) / 100;
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
      <motion.div
        className={`h-full w-full origin-left rounded-full ${className}`}
        initial={{ scaleX: reduce ? v : 0 }}
        whileInView={{ scaleX: v }}
        viewport={{ once: true }}
        transition={{ duration: reduce ? 0 : 1.1, ease: EASE }}
      />
    </div>
  );
}

/** Sector quartile track: P25–P75 band, mean tick and animated gold needle for "you". */
export function QuartileTrack({ score, mean, p25, p75 }: { score: number; mean: number; p25: number; p75: number }) {
  const reduce = useReducedMotion();
  const clamp = (n: number) => Math.min(100, Math.max(0, n));
  return (
    <div className="relative h-3 rounded-full bg-secondary" aria-hidden>
      <motion.div
        className="absolute inset-y-0 origin-left rounded-full bg-gradient-to-r from-primary/15 to-primary/30"
        style={{ left: `${clamp(p25)}%`, width: `${Math.max(2, p75 - p25)}%` }}
        initial={{ scaleX: reduce ? 1 : 0 }}
        whileInView={{ scaleX: 1 }}
        viewport={{ once: true }}
        transition={{ duration: reduce ? 0 : 0.8, ease: EASE }}
      />
      <div className="absolute -top-0.5 h-4 w-px bg-muted-foreground/70" style={{ left: `${clamp(mean)}%` }} />
      <motion.div
        className="absolute -top-1 h-5 w-5 -translate-x-1/2"
        initial={{ left: reduce ? `${clamp(score)}%` : "0%", opacity: reduce ? 1 : 0 }}
        whileInView={{ left: `${clamp(score)}%`, opacity: 1 }}
        viewport={{ once: true }}
        transition={{ duration: reduce ? 0 : 1.2, ease: EASE, delay: reduce ? 0 : 0.2 }}
      >
        <span className="absolute inset-0 rounded-full bg-gold/25" />
        <span className="absolute inset-[5px] rounded-full border-2 border-card bg-gold shadow-soft" />
      </motion.div>
    </div>
  );
}

/** Radial gauge + per-axis animated bars for the six NR-1 maturity axes. */
export function MaturityPulse({ axes }: { axes: MaturityAxis[] }) {
  const reduce = useReducedMotion();
  const overall = Math.round(axes.reduce((s, a) => s + a.score * a.weight, 0));
  const weakest = [...axes].sort((a, b) => a.score - b.score)[0];
  const R = 52;
  const C = 2 * Math.PI * R;

  return (
    <section
      aria-labelledby="maturity-pulse-title"
      className="relative overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-soft sm:p-6"
    >
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary via-gold to-primary" />
      <div className="flex flex-col gap-6 md:flex-row md:items-center">
        <div className="relative mx-auto grid h-36 w-36 shrink-0 place-items-center">
          <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden>
            <circle cx="60" cy="60" r={R} fill="none" strokeWidth="10" className="stroke-secondary" />
            <motion.circle
              cx="60" cy="60" r={R} fill="none" strokeWidth="10" strokeLinecap="round"
              className="stroke-primary"
              strokeDasharray={C}
              initial={{ strokeDashoffset: reduce ? C * (1 - overall / 100) : C }}
              whileInView={{ strokeDashoffset: C * (1 - overall / 100) }}
              viewport={{ once: true }}
              transition={{ duration: reduce ? 0 : 1.4, ease: EASE }}
            />
          </svg>
          <div className="absolute text-center">
            <p className="font-display text-3xl font-semibold tabular-nums text-foreground">{overall}</p>
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground">índice ponderado</p>
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Pulso de maturidade</p>
          <h2 id="maturity-pulse-title" className="mt-1 font-display text-xl font-semibold text-foreground">
            Onde a gestão está forte — e onde agir primeiro
          </h2>
          {weakest && (
            <p className="mt-1 text-sm text-muted-foreground">
              Eixo mais frágil: <strong className="text-foreground">{weakest.label}</strong> ({Math.round(weakest.score)}/100). {weakest.hint}
            </p>
          )}
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {axes.map((a, i) => {
              const t = tone(a.score);
              return (
                <motion.li
                  key={a.key}
                  initial={{ opacity: reduce ? 1 : 0, y: reduce ? 0 : 6 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: reduce ? 0 : i * 0.07, duration: 0.5, ease: EASE }}
                  className="min-w-0"
                >
                  <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-foreground">{a.label}</span>
                    <span className={`shrink-0 tabular-nums ${t.text}`}>{Math.round(a.score)} · {t.label}</span>
                  </div>
                  <AnimatedBar value={a.score} className={t.bar} />
                </motion.li>
              );
            })}
          </ul>
          <p className="mt-3 text-[11px] text-muted-foreground">
            Indicador de gestão, não diagnóstico individual. Pesos conforme o roteiro NR-1 do painel.
          </p>
        </div>
      </div>
    </section>
  );
}
