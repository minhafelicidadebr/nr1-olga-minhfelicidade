import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useRouterState } from "@tanstack/react-router";
import { ExternalLink, MessageSquareText, Gauge, ListChecks, ShieldCheck } from "lucide-react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Button } from "@/components/ui/button";
import { AssistantIdentity, ASSISTANT_WINDOW } from "./AssistantIdentity";
import avatar from "@/assets/estrategia-avatar.png";
import { Conversation, ConversationContent, ConversationScrollButton } from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { PromptInput, PromptInputTextarea, PromptInputFooter, PromptInputSubmit } from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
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
  const [tab, setTab] = useState("conversation");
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
      setTab("conversation");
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

  const tabs = [
    { id: "conversation", label: "Conversa", icon: MessageSquareText },
    { id: "diagnosis", label: "Diagnóstico", icon: Gauge },
    { id: "plan", label: "Plano", icon: ListChecks },
    { id: "sources", label: "Fontes", icon: ShieldCheck },
  ];
  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Trigger asChild>
        <Button className="fixed bottom-6 right-6 z-40 h-14 gap-3 rounded-full bg-ink px-3 text-ink-foreground shadow-elegant hover:bg-ink-2" aria-label="Abrir Sra. EstratégIA (⌘K)">
          <img src={avatar} alt="" className="h-10 w-10 rounded-full border border-gold/50 object-cover" />
          <span className="hidden sm:inline">Sra. EstratégIA</span>
        </Button>
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-ink/60 backdrop-blur-sm" />
        <DialogPrimitive.Content aria-describedby="assistant-context" className={`${ASSISTANT_WINDOW} fixed z-50`}>
          <DialogPrimitive.Title className="sr-only">Sra. EstratégIA — orientação contextual</DialogPrimitive.Title>
          <DialogPrimitive.Description id="assistant-context" className="sr-only">Orientação sobre {routeLabel(path)} com referências normativas.</DialogPrimitive.Description>
          <AssistantIdentity subtitle={`Consultora digital do Instituto · ${routeLabel(path)}`} tags={[routeLabel(path), "NR-1", "COPSOQ II", "Evidências normativas"]} onClose={() => setOpen(false)} />
          <nav className="grid shrink-0 grid-cols-4 border-b border-border bg-card px-2" aria-label="Seções da Sra. EstratégIA">
            {tabs.map(item => <Button key={item.id} variant="ghost" onClick={() => setTab(item.id)} aria-pressed={tab === item.id} className={`h-14 rounded-none border-b-2 px-1 text-[11px] sm:text-xs ${tab === item.id ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}><item.icon className="h-4 w-4" />{item.label}</Button>)}
          </nav>
          {tab === "conversation" ? <>
            <Conversation className="min-h-0 bg-background">
              <ConversationContent className="gap-5 px-4 py-5">
                {turns.length === 0 && <div className="space-y-5">
                  <div className="flex gap-3 rounded-lg border border-border bg-card p-4 shadow-soft">
                    <img src={avatar} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover" />
                    <div className="space-y-2 text-sm leading-relaxed"><p>Olá. Sou a <strong>Sra. EstratégIA</strong>.</p><p>Vamos transformar suas dúvidas em decisões cuidadosas. Em {routeLabel(path)}, posso explicar indicadores, limites e próximos passos com referências normativas.</p></div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">{quick.map(qa => <Button key={qa.label} variant="outline" onClick={() => setQ(qa.prompt)} className="h-auto min-h-12 justify-start whitespace-normal px-3 py-2 text-left text-xs leading-snug">{qa.label}</Button>)}</div>
                </div>}
                {turns.map((turn, i) => <Message key={i} from={turn.role}>
                  <MessageContent className={turn.role === "user" ? "group-[.is-user]:bg-primary group-[.is-user]:text-primary-foreground" : "pr-3"}><MessageResponse>{turn.content}</MessageResponse></MessageContent>
                  {turn.sources?.map(source => <a key={source.n} href={source.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-primary underline">[{source.n}] {source.title}<ExternalLink className="h-3 w-3" /></a>)}
                </Message>)}
                {busy && <Shimmer className="text-sm">Consultando referências normativas…</Shimmer>}
                {err && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{err}</p>}
              </ConversationContent>
              <ConversationScrollButton />
            </Conversation>
            <div className="shrink-0 border-t border-border bg-card p-3">
              <PromptInput onSubmit={() => submit(q)}>
                <PromptInputTextarea ref={inputRef} value={q} onChange={e => setQ(e.target.value)} disabled={busy} aria-label="Pergunta à Sra. EstratégIA" placeholder="Pergunte à Sra. EstratégIA…" />
                <PromptInputFooter className="justify-end"><PromptInputSubmit status={busy ? "submitted" : "ready"} disabled={busy || !q.trim()} aria-label="Enviar pergunta" /></PromptInputFooter>
              </PromptInput>
              <p className="mt-2 text-[10px] text-muted-foreground">Orientação de apoio. Decisões e aprovação de evidências exigem revisão humana.</p>
            </div>
          </> : <div className="min-h-0 flex-1 overflow-y-auto p-5">
            {tab === "sources" ? <div className="space-y-4"><h3 className="font-display text-xl">Referências da conversa</h3>{turns.some(t => t.sources?.length) ? turns.flatMap(t => t.sources ?? []).filter((s, i, all) => all.findIndex(x => x.url === s.url) === i).map(s => <a key={s.url} href={s.url} target="_blank" rel="noreferrer" className="flex items-center justify-between border-b border-border py-3 text-sm text-primary">{s.title}<ExternalLink className="h-4 w-4" /></a>) : <p className="text-sm text-muted-foreground">As referências citadas nas respostas aparecerão aqui.</p>}<p className="text-xs text-muted-foreground">Uma referência normativa não comprova, por si só, conformidade da organização.</p></div> : <div className="space-y-5"><h3 className="font-display text-xl">{tab === "diagnosis" ? "Entender antes de decidir" : "Da decisão ao acompanhamento"}</h3>{(tab === "diagnosis" ? ["Interpretar indicadores", "Reconhecer limites", "Escolher a prioridade"] : ["Definir o compromisso", "Registrar responsável e prazo", "Verificar eficácia"]).map((label, i) => <div key={label} className="flex gap-4 border-b border-border py-4"><span className="font-display text-2xl text-primary">0{i + 1}</span><div className="min-w-0"><h4 className="font-semibold">{label}</h4><Button variant="link" className="h-auto px-0 py-2 whitespace-normal text-left" onClick={() => { setQ(`Explique como ${label.toLowerCase()} no contexto de ${routeLabel(path)}, sem inventar dados ou garantir conformidade.`); setTab("conversation"); }}>Aprofundar com a EstratégIA</Button></div></div>)}</div>}
          </div>}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
