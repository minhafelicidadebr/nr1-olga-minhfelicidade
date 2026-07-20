import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState, useRef, useEffect } from "react";
import { Database, Loader2, Send, Sparkles, Copy, Trash2, Check } from "lucide-react";
import { streamEstrategia, ingestCorpus } from "@/lib/estrategia.functions";
import estrategiaAvatar from "@/assets/estrategia-avatar.png";

export const Route = createFileRoute("/_authenticated/estrategia")({
  head: () => ({ meta: [{ title: "Sra. EstratégIA · RAG NR-1" }] }),
  component: EstrategiaPage,
});

type Source = { n: number; title: string; url: string };
type Msg = { role: "user" | "assistant"; content: string; sources?: Source[] };

const SUGGESTIONS = [
  "O que a NR-1 exige sobre riscos psicossociais em 2026?",
  "Como interpretar uma dimensão COPSOQ com média 28?",
  "Quais ações de eliminação eu priorizo para 'demandas emocionais'?",
  "Como manter k-anonimato em uma unidade pequena?",
];

function EstrategiaPage() {
  const stream = useServerFn(streamEstrategia);
  const ingest = useServerFn(ingestCorpus);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [ingesting, setIngesting] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), [messages, streaming]);

  async function copyMessage(idx: number, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1500);
    } catch {
      // Falha ao copiar (ex.: permissao de clipboard negada) - nao-fatal, ignorado intencionalmente.
    }
  }
  function clearChat() {
    if (streaming) return;
    setMessages([]);
    setError(null);
    setInfo(null);
  }

  async function send(text: string) {
    if (!text.trim() || streaming) return;
    setError(null);
    const next: Msg[] = [...messages, { role: "user", content: text }];
    setMessages([...next, { role: "assistant", content: "" }]);
    setInput("");
    setStreaming(true);

    try {
      const gen = await stream({
        data: { messages: next.map(({ role, content }) => ({ role, content })) },
      });
      let assistantText = "";
      let sources: Source[] | undefined;
      for await (const chunk of gen as AsyncIterable<{ delta?: string; sources?: Source[] }>) {
        if (chunk.sources) sources = chunk.sources;
        if (chunk.delta) {
          assistantText += chunk.delta;
          setMessages((m) => {
            const copy = [...m];
            copy[copy.length - 1] = { role: "assistant", content: assistantText, sources };
            return copy;
          });
        }
      }
    } catch (e) {
      setError((e as Error).message);
      setMessages((m) => m.slice(0, -1));
    } finally {
      setStreaming(false);
    }
  }

  async function runIngest() {
    setIngesting(true);
    setInfo(null);
    setError(null);
    try {
      const r = await ingest();
      setInfo(
        `Corpus indexado: ${r.embedded}/${r.processed} passagens vetorizadas${r.failed ? ` · ${r.failed} falhas` : ""}.`,
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setIngesting(false);
    }
  }

  return (
    <div className="px-6 py-10 sm:px-10">
      {/* Hero avatar */}
      <section className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-primary via-primary-glow to-accent p-6 sm:p-8 shadow-elegant">
        <div className="grid gap-6 sm:grid-cols-[auto_1fr] sm:items-center">
          <div className="relative mx-auto sm:mx-0">
            <div className="absolute inset-0 -m-2 rounded-full bg-white/20 blur-2xl" aria-hidden />
            <div className="relative h-32 w-32 sm:h-40 sm:w-40 overflow-hidden rounded-full ring-4 ring-white/40 shadow-2xl">
              <img
                src={estrategiaAvatar}
                alt="Sra. EstratégIA — mentora digital NR-1"
                width={320}
                height={320}
                className="h-full w-full object-cover"
              />
            </div>
            <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-success px-2 py-0.5 text-[10px] font-bold text-white shadow ring-2 ring-white">
              <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" /> online
            </span>
          </div>
          <div className="text-white">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-white/80">
              RAG vetorial · pgvector · NR-1 / ISO 45003
            </p>
            <h1 className="mt-2 font-display text-3xl sm:text-4xl font-semibold tracking-tight">
              Olá, sou a Sra. EstratégIA
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-white/85">
              Sua mentora digital sênior em riscos psicossociais. Cada resposta cita o trecho-fonte
              do corpus oficial (NR-1, ISO 45003, COPSOQ-PT, MTE 2026).
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                onClick={runIngest}
                disabled={ingesting}
                className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-xs font-semibold text-white backdrop-blur transition hover:bg-white/25 disabled:opacity-60"
              >
                {ingesting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Database className="h-3.5 w-3.5" />
                )}
                {ingesting ? "Indexando…" : "Indexar corpus"}
              </button>
              <button
                onClick={clearChat}
                disabled={streaming || messages.length === 0}
                className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-xs font-semibold text-white backdrop-blur transition hover:bg-white/20 disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" /> Nova conversa
              </button>
            </div>
          </div>
        </div>
      </section>

      {info && (
        <p className="mt-4 rounded-xl border border-success/40 bg-success/5 px-4 py-2 text-sm text-success">
          {info}
        </p>
      )}

      <section className="mt-6 rounded-3xl border border-border bg-gradient-to-br from-primary to-primary-glow p-1.5 shadow-elegant">
        <div className="rounded-[1.4rem] bg-card">
          <div className="flex items-center gap-3 border-b border-border px-5 py-3">
            <img
              src={estrategiaAvatar}
              alt=""
              width={36}
              height={36}
              loading="lazy"
              className="h-9 w-9 rounded-full object-cover ring-2 ring-primary/30"
            />
            <div className="flex-1">
              <p className="font-display text-sm font-semibold text-foreground">Sra. EstratégIA</p>
              <p className="text-[11px] text-muted-foreground">
                Corpus: NR-1 · ISO 45003 · MTE 2026 · COPSOQ-PT
              </p>
            </div>
            {streaming && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-semibold text-primary">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" /> pensando
              </span>
            )}
          </div>

          <div className="max-h-[58vh] min-h-[40vh] space-y-4 overflow-y-auto px-5 py-6">
            {messages.length === 0 && (
              <div className="rounded-2xl border border-dashed border-border bg-background/60 p-6 text-center">
                <Sparkles className="mx-auto h-5 w-5 text-primary" />
                <p className="mt-2 font-display text-base font-semibold text-foreground">
                  Pergunte qualquer coisa sobre NR-1 psicossocial
                </p>
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      onClick={() => send(s)}
                      className="rounded-xl border border-border bg-card p-3 text-left text-xs text-muted-foreground transition hover:border-primary/40 hover:text-foreground"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m, i) => (
              <div
                key={i}
                className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                    m.role === "user"
                      ? "bg-gradient-primary text-primary-foreground shadow-soft"
                      : "border border-border bg-background text-foreground"
                  }`}
                >
                  <pre className="whitespace-pre-wrap font-sans">{m.content || "…"}</pre>
                  {m.sources && m.sources.length > 0 && (
                    <div className="mt-3 border-t border-border pt-3">
                      <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                        Fontes recuperadas
                      </p>
                      <ul className="mt-1.5 space-y-1">
                        {m.sources.map((s) => (
                          <li key={s.n}>
                            <a
                              href={s.url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs text-primary underline-offset-2 hover:underline"
                            >
                              [{s.n}] {s.title}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {m.role === "assistant" && m.content && (
                    <div className="mt-2 flex justify-end">
                      <button
                        onClick={() => copyMessage(i, m.content)}
                        className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[10px] font-semibold text-muted-foreground transition hover:border-primary/40 hover:text-foreground"
                        title="Copiar resposta"
                      >
                        {copiedIdx === i ? (
                          <Check className="h-3 w-3 text-success" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        {copiedIdx === i ? "Copiado" : "Copiar"}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </div>

          {error && (
            <p className="mx-5 mb-3 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}

          <form
            className="flex gap-2 border-t border-border px-5 py-4"
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Pergunte sobre NR-1, COPSOQ, ISO 45003…"
              disabled={streaming}
              className="flex-1 rounded-full border border-border bg-background px-4 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
            />
            <button
              type="submit"
              disabled={streaming || !input.trim()}
              className="inline-flex items-center gap-1 rounded-full bg-gradient-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-elegant disabled:opacity-50"
            >
              {streaming ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
