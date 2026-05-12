import { createFileRoute } from "@tanstack/react-router";
import { useState, useRef, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/estrategia")({
  component: EstrategiaPage,
});

type Msg = { role: "user" | "assistant"; content: string; sources?: { title: string; url: string }[] };

const SUGGESTIONS = [
  "O que a NR-1 exige sobre riscos psicossociais em 2026?",
  "Como interpretar uma dimensão COPSOQ com média 28?",
  "Quais ações de eliminação eu priorizo para 'demandas emocionais'?",
  "Como manter k-anonimato em uma unidade pequena?",
];

function EstrategiaPage() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), [messages, streaming]);

  async function send(text: string) {
    if (!text.trim() || streaming) return;
    setError(null);
    const next: Msg[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    setInput("");
    setStreaming(true);
    setMessages((m) => [...m, { role: "assistant", content: "" }]);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/estrategia-chat`;
      const resp = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${session?.access_token ?? import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
        },
        body: JSON.stringify({ messages: next.map(({ role, content }) => ({ role, content })) }),
      });

      if (!resp.ok) {
        const j = await resp.json().catch(() => ({ error: resp.statusText }));
        throw new Error(j.error || "Falha no chat.");
      }

      const reader = resp.body!.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let assistantText = "";
      let sources: Msg["sources"] | undefined;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data:")) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === "[DONE]") continue;
          try {
            const json = JSON.parse(payload);
            if (json.sources) sources = json.sources;
            const delta = json.choices?.[0]?.delta?.content;
            if (delta) {
              assistantText += delta;
              setMessages((m) => {
                const copy = [...m];
                copy[copy.length - 1] = { role: "assistant", content: assistantText, sources };
                return copy;
              });
            }
          } catch {
            /* ignore partial */
          }
        }
      }
      setMessages((m) => {
        const copy = [...m];
        copy[copy.length - 1] = { role: "assistant", content: assistantText, sources };
        return copy;
      });
    } catch (e) {
      setError((e as Error).message);
      setMessages((m) => m.slice(0, -1));
    } finally {
      setStreaming(false);
    }
  }

  return (
    <div className="px-6 py-10 sm:px-10">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">RAG verificável</p>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight text-foreground">
          Sra. EstratégIA
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Mentora digital NR-1. Cada resposta com direto + fundamento + aplicação + limites + fontes.
        </p>
      </header>

      <section className="mt-6 rounded-3xl border border-border bg-gradient-to-br from-primary to-primary-glow p-1.5 shadow-elegant">
        <div className="rounded-[1.4rem] bg-card">
          <div className="flex items-center gap-3 border-b border-border px-5 py-3">
            <div className="grid h-9 w-9 place-items-center rounded-full bg-primary/10 font-display text-sm font-semibold text-primary">
              SE
            </div>
            <div>
              <p className="font-display text-sm font-semibold text-foreground">Sra. EstratégIA</p>
              <p className="text-[11px] text-muted-foreground">
                Corpus: Guia MTE 2026 · ISO 45003 · NR-1 · COPSOQ-PT 2013
              </p>
            </div>
          </div>

          <div className="max-h-[58vh] min-h-[40vh] space-y-4 overflow-y-auto px-5 py-6">
            {messages.length === 0 && (
              <div className="rounded-2xl border border-dashed border-border bg-background/60 p-6 text-center">
                <p className="font-display text-base font-semibold text-foreground">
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
                        Fontes
                      </p>
                      <ul className="mt-1.5 space-y-1">
                        {m.sources.map((s, j) => (
                          <li key={j}>
                            <a
                              href={s.url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs text-primary underline-offset-2 hover:underline"
                            >
                              {s.title}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </div>

          {error && (
            <p className="mx-5 mb-3 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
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
              {streaming ? "…" : "Enviar"}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
