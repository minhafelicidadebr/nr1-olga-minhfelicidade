import { motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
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

const LEVELS = [
  { n: 1, label: "Inicial", min: 0 },
  { n: 2, label: "Emergente", min: 30 },
  { n: 3, label: "Estruturado", min: 50 },
  { n: 4, label: "Gerenciado", min: 68 },
  { n: 5, label: "Otimizado", min: 85 },
];

/** Pedagogical interactive radar: zones, synced hover between list and vertices, level ladder. */
export function InteractiveMaturityRadar({ score, level, axes }: { score: number; level: number; axes: MaturityAxis[] }) {
  const reduce = useReducedMotion();
  const [active, setActive] = useState<string | null>(null);
  const size = 260, c = size / 2, r = size / 2 - 34;
  const pt = (i: number, f: number) => {
    const a = (Math.PI * 2 * i) / axes.length - Math.PI / 2;
    return [c + Math.cos(a) * r * f, c + Math.sin(a) * r * f] as const;
  };
  const ring = (f: number) => axes.map((_, i) => pt(i, f).join(",")).join(" ");
  const data = axes.map((a, i) => pt(i, a.score / 100).join(",")).join(" ");
  const weakest = [...axes].sort((a, b) => a.score - b.score)[0];
  const focus = axes.find((a) => a.key === active) ?? weakest;
  const [shown, setShown] = useState(reduce ? score : 0);
  useEffect(() => {
    if (reduce) { setShown(score); return; }
    let raf = 0; const t0 = performance.now();
    const step = (now: number) => { const k = Math.min(1, (now - t0) / 1200); setShown(Math.round(score * (1 - Math.pow(1 - k, 3)))); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [score, reduce]);
  const nextMin = level < 5 ? LEVELS[level].min / 100 : null;
  const t = (s: number) => (s >= 70 ? "var(--primary)" : s >= 40 ? "var(--gold)" : "var(--destructive)");

  return (
    <div className="grid gap-6 lg:grid-cols-[auto_1fr] lg:items-start">
      <div className="mx-auto w-full max-w-[340px]">
        <svg viewBox={`-36 0 ${size + 72} ${size}`} className="w-full" role="img" aria-label={`Radar de maturidade: ${score} de 100`}>
          <defs>
            <radialGradient id="mr-fill" cx="50%" cy="50%" r="60%">
              <stop offset="0%" stopColor="var(--gold)" stopOpacity="0.35" />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.22" />
            </radialGradient>
            <linearGradient id="mr-stroke" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="var(--primary)" />
              <stop offset="100%" stopColor="var(--gold)" />
            </linearGradient>
          </defs>
          {/* zones: prioridade / evolução / consolidado */}
          <polygon points={ring(1)} fill="color-mix(in oklab, var(--primary) 7%, transparent)" />
          <polygon points={ring(0.7)} fill="color-mix(in oklab, var(--gold) 9%, transparent)" />
          <polygon points={ring(0.4)} fill="color-mix(in oklab, var(--destructive) 8%, transparent)" />
          {[0.4, 0.7, 1].map((f) => (
            <polygon key={f} points={ring(f)} fill="none" stroke="var(--border)" strokeDasharray={f === 1 ? undefined : "3 3"} />
          ))}
          {axes.map((a, i) => {
            const [x, y] = pt(i, 1);
            const [lx, ly] = pt(i, 1.2);
            const on = focus?.key === a.key;
            return (
              <g key={a.key}>
                <line x1={c} y1={c} x2={x} y2={y} stroke={on ? t(a.score) : "var(--border)"} strokeWidth={on ? 1.5 : 0.75} />
                <text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" fontSize="9.5" fontWeight={on ? 700 : 500} className={on ? "fill-foreground" : "fill-muted-foreground"}>
                  {a.label.length > 14 ? a.label.slice(0, 13) + "…" : a.label}
                </text>
              </g>
            );
          })}
          {nextMin !== null && (
            <motion.polygon
              points={ring(nextMin)}
              fill="none"
              stroke="var(--gold)"
              strokeWidth={1.25}
              strokeDasharray="5 4"
              initial={{ opacity: 0 }}
              whileInView={{ opacity: 0.9 }}
              viewport={{ once: true }}
              transition={{ delay: reduce ? 0 : 1, duration: reduce ? 0 : 0.6 }}
            >
              <title>Meta do próximo nível</title>
            </motion.polygon>
          )}
          <motion.polygon
            points={data}
            fill="url(#mr-fill)"
            stroke="url(#mr-stroke)"
            strokeWidth={2.5}
            strokeLinejoin="round"
            style={{ transformOrigin: "50% 50%" }}
            initial={{ scale: reduce ? 1 : 0.2, opacity: reduce ? 1 : 0 }}
            whileInView={{ scale: 1, opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: reduce ? 0 : 1.2, ease: EASE }}
          />
          {axes.map((a, i) => {
            const [x, y] = pt(i, a.score / 100);
            const on = focus?.key === a.key;
            return (
              <g key={a.key} onMouseEnter={() => setActive(a.key)} onMouseLeave={() => setActive(null)} className="cursor-pointer">
                {on && !reduce && (
                  <motion.circle cx={x} cy={y} r={6} fill={t(a.score)} initial={{ opacity: 0.5, scale: 1 }} animate={{ opacity: 0, scale: 2.4 }} transition={{ duration: 1.6, repeat: Infinity }} style={{ transformOrigin: `${x}px ${y}px` }} />
                )}
                <circle cx={x} cy={y} r={on ? 5.5 : 3.5} fill={t(a.score)} stroke="var(--card)" strokeWidth={2} />
                <circle cx={x} cy={y} r={12} fill="transparent" />
                {on && (
                  <g>
                    <rect x={x - 15} y={y - 24} width={30} height={15} rx={7.5} fill="var(--ink)" />
                    <text x={x} y={y - 13.5} textAnchor="middle" fontSize="8.5" fontWeight={700} fill="var(--gold)">{a.score}%</text>
                  </g>
                )}
              </g>
            );
          })}
          <circle cx={c} cy={c} r={21} fill="var(--card)" stroke="var(--border)" strokeWidth={3} />
          <motion.circle cx={c} cy={c} r={21} fill="none" stroke="var(--gold)" strokeWidth={3} strokeLinecap="round" pathLength={1} transform={`rotate(-90 ${c} ${c})`} initial={{ pathLength: reduce ? score / 100 : 0 }} whileInView={{ pathLength: score / 100 }} viewport={{ once: true }} transition={{ duration: reduce ? 0 : 1.2, ease: EASE }} />
          <text x={c} y={c + 2} textAnchor="middle" fontSize="16" fontWeight={700} className="fill-foreground font-display">{shown}</text>
          <text x={c} y={c + 12} textAnchor="middle" fontSize="7" className="fill-muted-foreground">/100</text>
        </svg>
        <div className="mt-2 flex flex-wrap justify-center gap-3 text-[10px] text-muted-foreground">
          <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-destructive" />Prioridade &lt;40</span>
          <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-gold" />Em evolução 40–69</span>
          <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-primary" />Consolidado ≥70</span>
          {nextMin !== null && <span className="inline-flex items-center gap-1"><i className="h-0 w-3 border-t-2 border-dashed border-gold" />Meta do próximo nível</span>}
        </div>
      </div>

      <div className="min-w-0 space-y-4">
        {/* level ladder */}
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Escada de maturidade</p>
          <ol className="mt-2 grid grid-cols-5 gap-1">
            {LEVELS.map((l) => (
              <li key={l.n} className="min-w-0">
                <div className={`h-1.5 rounded-full ${l.n < level ? "bg-primary" : l.n === level ? "bg-gold" : "bg-secondary"}`} />
                <p className={`mt-1 truncate text-[10px] ${l.n === level ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{l.n}. {l.label}</p>
              </li>
            ))}
          </ol>
          {level < 5 && (
            <p className="mt-1 text-[11px] text-muted-foreground">
              Faltam <strong className="text-foreground">{Math.max(0, LEVELS[level].min - score)} pontos</strong> para o nível {level + 1} · {LEVELS[level].label}.
            </p>
          )}
        </div>

        {focus && (
          <div className="rounded-xl border border-gold/30 bg-gold/5 p-3" aria-live="polite">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
              {active ? "Eixo em leitura" : "Comece por aqui"}
            </p>
            <p className="mt-0.5 text-sm font-semibold text-foreground">{focus.label} · {focus.score}% <span className="font-normal text-muted-foreground">({tone(focus.score).label})</span></p>
            <p className="text-xs text-muted-foreground">{focus.hint} · peso {Math.round(focus.weight * 100)}% no índice</p>
          </div>
        )}

        <ul className="grid gap-2 sm:grid-cols-2">
          {axes.map((a) => {
            const on = focus?.key === a.key;
            return (
              <li key={a.key}>
                <button
                  type="button"
                  onMouseEnter={() => setActive(a.key)}
                  onMouseLeave={() => setActive(null)}
                  onFocus={() => setActive(a.key)}
                  onBlur={() => setActive(null)}
                  className={`w-full rounded-xl border p-3 text-left transition focus-ring ${on ? "border-primary/40 bg-surface-2 shadow-soft" : "border-transparent bg-surface-1"}`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-foreground">{a.label}</span>
                    <span className={`font-display text-sm font-semibold ${tone(a.score).text}`}>{a.score}%</span>
                  </div>
                  <div className="mt-1.5"><AnimatedBar value={a.score} className={tone(a.score).bar} /></div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
