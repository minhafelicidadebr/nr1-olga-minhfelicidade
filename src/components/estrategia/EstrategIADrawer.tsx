import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useRouterState } from "@tanstack/react-router";
import { Sparkles, X, Send, Loader2, ExternalLink, Wand2 } from "lucide-react";
import { askContextual } from "@/lib/estrategia.functions";

type Source = { n: number; title: string; url: string };
type Turn = { role: "user" | "assistant"; content: string; sources?: Source[] };

// Quick-actions per route — ready-to-send prompts
const QUICK: Record<string, { label: string; prompt: string }[]> = {
  "/dashboard": [
    {
      label: "Explicar minha maturidade NR-1",
      prompt:
        "Explique o índice de maturidade NR-1 desta organização eixo a eixo (GRO, Participação, Ergonomia, Plano de ação, Monitoramento, Evidência) e diga o que priorizar nos próximos 30 dias.",
    },
    {
      label: "Explique meus KPIs",
      prompt: "Explique de forma executiva o que meus KPIs NR-1 revelam agora e o que priorizar.",
    },
    {
      label: "Próxima ação obrigatória",
      prompt: "Qual é a próxima ação obrigatória NR-1 que o gestor precisa tomar esta semana?",
    },
  ],
  "/executive": [
    {
      label: "Explicar heatmap ao board",
      prompt: "Explique o heatmap COPSOQ para um conselho executivo em 5 linhas, sem jargão.",
    },
    {
      label: "Dimensões críticas",
      prompt: "Quais dimensões estão em vermelho e o que a literatura NR-1/ISO 45003 recomenda?",
    },
  ],
  "/actions": [
    {
      label: "3 ações para reduzir risco",
      prompt:
        "Sugira 3 ações corretivas na hierarquia de controles (ISO 45003) para as dimensões mais críticas.",
    },
    { label: "Priorizar SLA", prompt: "Como priorizar ações atrasadas mantendo aderência à NR-1?" },
  ],
  "/controls": [
    {
      label: "Sugerir 3 controles faltantes",
      prompt:
        "Com base no meu catálogo atual de controles adotados, sugira 3 controles de maior evidência de eficácia que ainda faltam, agrupados por eixo (Governança, Comunicação, Saúde, Liderança, Desenvolvimento, Organização).",
    },
    {
      label: "Controles mais eficazes",
      prompt:
        "Quais controles têm maior evidência de eficácia para riscos psicossociais segundo ISO 45003 e MTE 2026?",
    },
    {
      label: "Hierarquia de controle",
      prompt:
        "Como classifico meus controles adotados na hierarquia eliminar > substituir > engenharia > administrativos > EPI aplicada a riscos psicossociais?",
    },
  ],
  "/cycles": [
    {
      label: "Quando reabrir ciclo?",
      prompt: "Segundo a NR-1 e o Guia MTE 2026, com que frequência devo reabrir o ciclo COPSOQ?",
    },
    {
      label: "Ciclo parado > 7 dias",
      prompt:
        "Tenho avaliações paradas há mais de 7 dias sem resposta. Qual roteiro de reativação recomendado pela NR-1 sem enviesar a coleta?",
    },
  ],
  "/risk": [
    {
      label: "Interpretar matriz PxS",
      prompt:
        "Interprete a matriz de risco Probabilidade × Severidade no contexto psicossocial NR-1.",
    },
  ],
  "/documents": [
    {
      label: "O que exigir no DRPS",
      prompt: "Quais evidências mínimas o DRPS precisa conter para auditoria NR-1?",
    },
  ],
  "/company": [
    {
      label: "Cadastrar unidades",
      prompt: "Como devo recortar unidades para preservar k-anonimato ≥ 5 na coleta?",
    },
  ],
  "/cockpit": [
    {
      label: "Interpretar meu cockpit",
      prompt:
        "Com base nos dados do Cockpit NR-1 (mapa de calor, inventário de riscos, distribuição por faixa), explique minha situação geral e o que priorizar nos próximos 15 dias.",
    },
    {
      label: "Dimensões críticas sem ação",
      prompt:
        "Quais dimensões estão com risco Substancial ou Intolerável e ainda não têm ação no plano? Sugira 3 ações corretivas na hierarquia de controles ISO 45003.",
    },
    {
      label: "Comparar com benchmark",
      prompt:
        "Como meus scores por dimensão se comparam com a média do setor (ISO 45003 / dados nacionais COPSOQ)? Onde estou abaixo da referência?",
    },
    {
      label: "Preparar para auditoria",
      prompt:
        "Olhando o cockpit, quais evidências NR-1 já estão documentadas e o que falta para passar numa eventual auditoria do MTE?",
    },
  ],
};

const DEFAULT_QUICK = [
  {
    label: "O que é NR-1 psicossocial?",
    prompt: "Resuma a NR-1 psicossocial e as obrigações do empregador em 2026.",
  },
  {
    label: "Passo a passo COPSOQ",
    prompt: "Como conduzir um ciclo COPSOQ II completo e auditável?",
  },
];

function routeLabel(path: string): string {
  if (path.startsWith("/dashboard")) return "Visão geral";
  if (path.startsWith("/executive")) return "Executivo 180°";
  if (path.startsWith("/actions")) return "Plano de ação";
  if (path.startsWith("/controls")) return "Controles NR-1";
  if (path.startsWith("/cycles")) return "Ciclos COPSOQ";
  if (path.startsWith("/risk")) return "Matriz de risco";
  if (path.startsWith("/documents")) return "Documentos";
  if (path.startsWith("/company")) return "Empresa";
  return "Painel";
}

export function EstrategIADrawer() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const ask = useServerFn(askContextual);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Do not render on the full Estratégia page — the drawer would duplicate it
  const suppressed = path.startsWith("/estrategia");

  const quick = useMemo(() => {
    const key = Object.keys(QUICK).find((k) => path.startsWith(k));
    return key ? QUICK[key] : DEFAULT_QUICK;
  }, [path]);

  // Contextual guidance prepares a question; only an explicit send calls AI.
  useEffect(() => {
    const onHelp = (event: Event) => {
      if (!(event instanceof CustomEvent)) return;
      const prompt = event.detail?.prompt;
      if (typeof prompt !== "string") return;
      setQ(prompt.slice(0, 1800));
      setOpen(true);
    };
    window.addEventListener("dashboard-estrategia-help", onHelp);
    return () => window.removeEventListener("dashboard-estrategia-help", onHelp);
  }, []);

  // ⌘K / Ctrl+K toggle
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 40);
  }, [open]);

  useEffect(() => {
    scrollerRef.current?.scrollTo({ top: scrollerRef.current.scrollHeight, behavior: "smooth" });
  }, [turns, busy]);

  async function submit(prompt: string) {
    const question = prompt.trim();
    if (!question || busy) return;
    setErr(null);
    setBusy(true);
    setTurns((t) => [...t, { role: "user", content: question }]);
    setQ("");
    try {
      const res = await ask({
        data: {
          question,
          route: routeLabel(path),
          context: `URL atual: ${path}. Use este contexto para tornar a resposta prática.`,
        },
      });
      setTurns((t) => [...t, { role: "assistant", content: res.answer, sources: res.sources }]);
    } catch (e: any) {
      setErr(e?.message ?? "Falha ao consultar Sra. EstratégIA.");
    } finally {
      setBusy(false);
    }
  }

  if (suppressed) return null;

  return (
    <>
      {/* Floating trigger */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 z-40 inline-flex items-center gap-2 rounded-full bg-gradient-primary px-4 py-3 text-sm font-semibold text-primary-foreground shadow-elegant transition hover:scale-105 focus-ring"
        aria-label="Abrir Sra. EstratégIA (⌘K)"
        title="Sra. EstratégIA · ⌘K"
      >
        <Sparkles className="h-4 w-4" aria-hidden />
        <span className="hidden sm:inline">EstratégIA</span>
        <kbd className="hidden rounded bg-black/20 px-1.5 py-0.5 text-[10px] font-mono sm:inline">
          ⌘K
        </kbd>
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-40 bg-background/60 backdrop-blur-sm animate-fade-in"
            onClick={() => setOpen(false)}
            aria-hidden
          />
          <aside
            role="dialog"
            aria-label="Sra. EstratégIA — copiloto contextual"
            className="fixed right-0 top-0 z-50 flex h-screen w-full max-w-md flex-col border-l border-border bg-card shadow-elegant animate-fade-in"
          >
            <header className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
              <div>
                <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-primary">
                  <Sparkles className="h-3 w-3" aria-hidden /> Copiloto RAG · NR-1
                </p>
                <h2 className="mt-1 font-display text-lg font-semibold text-foreground">
                  Sra. EstratégIA
                </h2>
                <p className="text-xs text-muted-foreground">
                  Contexto atual:{" "}
                  <span className="font-medium text-foreground">{routeLabel(path)}</span>
                </p>
              </div>
              <button
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-secondary hover:text-foreground focus-ring"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            <div ref={scrollerRef} className="flex-1 overflow-y-auto px-5 py-4">
              {turns.length === 0 && (
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    Pergunte qualquer coisa sobre NR-1, COPSOQ ou ISO 45003. As respostas usam
                    apenas o corpus normativo indexado.
                  </p>
                  <div>
                    <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                      Ações rápidas para esta tela
                    </p>
                    <div className="flex flex-col gap-1.5">
                      {quick.map((qa) => (
                        <button
                          key={qa.label}
                          onClick={() => submit(qa.prompt)}
                          className="group flex items-start gap-2 rounded-xl border border-border bg-surface-1 px-3 py-2 text-left text-xs text-foreground transition hover:border-primary hover:bg-surface-2 focus-ring"
                        >
                          <Wand2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                          <span className="flex-1">{qa.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <ul className="space-y-4">
                {turns.map((t, i) => (
                  <li key={i} className="animate-fade-in">
                    {t.role === "user" ? (
                      <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-3.5 py-2 text-sm text-primary-foreground">
                        {t.content}
                      </div>
                    ) : (
                      <div className="max-w-[95%] space-y-2">
                        <div className="whitespace-pre-wrap rounded-2xl rounded-bl-sm bg-surface-1 px-3.5 py-2.5 text-sm leading-relaxed text-foreground">
                          {t.content}
                        </div>
                        {t.sources && t.sources.length > 0 && (
                          <ul className="space-y-1 pl-2">
                            {t.sources.map((s) => (
                              <li key={s.n} className="text-[11px] text-muted-foreground">
                                <a
                                  href={s.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 hover:text-primary hover:underline"
                                >
                                  [{s.n}] {s.title} <ExternalLink className="h-3 w-3" aria-hidden />
                                </a>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </li>
                ))}
                {busy && (
                  <li className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                    Consultando corpus normativo…
                  </li>
                )}
                {err && (
                  <li
                    className="rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive"
                    role="alert"
                  >
                    {err}
                  </li>
                )}
              </ul>
            </div>

            <form
              className="border-t border-border p-3"
              onSubmit={(e) => {
                e.preventDefault();
                submit(q);
              }}
            >
              <div className="flex items-end gap-2 rounded-2xl border border-border bg-background p-2 focus-within:border-primary">
                <textarea
                  ref={inputRef}
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      submit(q);
                    }
                  }}
                  rows={1}
                  placeholder="Pergunte à Sra. EstratégIA…"
                  className="flex-1 resize-none bg-transparent px-2 py-1.5 text-sm outline-none placeholder:text-muted-foreground"
                  disabled={busy}
                />
                <button
                  type="submit"
                  disabled={busy || !q.trim()}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-primary text-primary-foreground shadow-soft transition hover:opacity-95 disabled:opacity-40 focus-ring"
                  aria-label="Enviar"
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </button>
              </div>
              <p className="mt-1.5 px-1 text-[10px] text-muted-foreground">
                ⌘K abre/fecha · Esc fecha · Enter envia · Shift+Enter quebra linha
              </p>
            </form>
          </aside>
        </>
      )}
    </>
  );
}
