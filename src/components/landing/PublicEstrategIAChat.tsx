import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import {
  ArrowRight,
  BarChart3,
  BrainCircuit,
  Building2,
  CheckCircle2,
  ClipboardList,
  Gauge,
  ListChecks,
  MessageCircleMore,
  MessageSquareText,
  ShieldCheck,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import estrategiaAvatar from "@/assets/estrategia-avatar.png";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
} from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { WaitlistForm } from "@/components/WaitlistForm";
import { Button } from "@/components/ui/button";
import { ESTRATEGIA_OPEN_EVENT } from "@/components/landing/ConversionKit";

const STORAGE_KEY = "ifpt-public-estrategia-visitor";
const QUICK_PROMPTS = [
  {
    label: "Prontidão NR-1",
    prompt: "Como avaliar se minha empresa está pronta para gerir riscos psicossociais na NR-1?",
  },
  {
    label: "COPSOQ II",
    prompt: "Como o COPSOQ II entra em um diagnóstico psicossocial auditável?",
  },
  {
    label: "Conselho e ROI",
    prompt:
      "Como apresentar ao conselho o valor e o retorno de um programa de governança psicossocial?",
  },
  {
    label: "Próximo passo",
    prompt: "Qual seria o primeiro passo seguro para uma empresa iniciar esse trabalho?",
  },
];
const FOLLOW_UPS = [
  {
    label: "Como começar em 30 dias",
    prompt: "Como seria um plano realista de 30 dias para começar esse trabalho na minha empresa?",
  },
  {
    label: "O que levar ao conselho",
    prompt:
      "O que eu deveria levar ao conselho na primeira apresentação sobre riscos psicossociais?",
  },
  {
    label: "Riscos de não agir",
    prompt:
      "Quais são os riscos concretos de não estruturar isso agora, sem exagero e sem promessa?",
  },
  {
    label: "Como protege a privacidade",
    prompt: "Como a privacidade dos trabalhadores é protegida no diagnóstico psicossocial?",
  },
];
const SUMMARY_PROMPT =
  "Faça um resumo executivo desta conversa: contexto percebido, prioridades, riscos e próximos passos sugeridos, em tópicos, pronto para levar a uma reunião de diretoria.";

type ChatTab = "conversation" | "diagnosis" | "plan" | "contact";

const CHAT_TABS = [
  { id: "conversation", label: "Conversa", icon: MessageSquareText },
  { id: "diagnosis", label: "Diagnóstico", icon: Gauge },
  { id: "plan", label: "Plano", icon: ListChecks },
  { id: "contact", label: "Contato", icon: Building2 },
] as const;

function getVisitorToken() {
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored && /^[a-f0-9-]{36}$/i.test(stored)) return stored;
  const created = window.crypto.randomUUID();
  window.localStorage.setItem(STORAGE_KEY, created);
  return created;
}

function messageText(message: UIMessage) {
  return message.parts
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("");
}

const SECTORS = [
  "saúde",
  "hospital",
  "indústria",
  "industria",
  "logística",
  "logistica",
  "varejo",
  "financeiro",
  "banco",
  "tecnologia",
  "educação",
  "educacao",
  "construção",
  "construcao",
  "energia",
  "agronegócio",
  "agronegocio",
  "telecom",
  "transporte",
  "call center",
  "mineração",
  "mineracao",
];

function extractLeadData(userText: string) {
  const email = userText.match(/[\w.+-]+@[\w-]+\.[\w.-]{2,}/)?.[0] ?? "";
  const headMatch =
    userText.match(
      /(\d[\d.\s]{2,7})\s*(?:colaboradores|funcion[áa]rios|empregados|pessoas|trabalhadores)/i,
    ) ?? userText.match(/(?:somos|temos)\s*(?:cerca de\s*)?(\d[\d.\s]{2,7})/i);
  const headcount = headMatch ? headMatch[1].replace(/[.\s]/g, "") : "";
  const orgMatch =
    userText.match(
      /(?:empresa|organiza[çc][ãa]o|companhia)\s*(?:é|e|se chama|:)?\s*([A-ZÁÉÍÓÚÂÊÔÃÕÇ][\w&.\- ]{2,40})/,
    ) ?? userText.match(/(?:sou|trabalho)\s+(?:da|na|do|no)\s+([A-ZÁÉÍÓÚÂÊÔÃÕÇ][\w&.\- ]{2,40})/);
  const org = orgMatch ? orgMatch[1].trim().replace(/[.,;]$/, "") : "";
  const lower = userText.toLowerCase();
  const sector = SECTORS.find((item) => lower.includes(item)) ?? "";
  return {
    email,
    org,
    headcount,
    sector: sector ? sector.charAt(0).toUpperCase() + sector.slice(1) : "",
  };
}

export function PublicEstrategIAChat() {
  const [open, setOpen] = useState(false);
  const [visitorToken, setVisitorToken] = useState("");
  const [input, setInput] = useState("");
  const [historyReady, setHistoryReady] = useState(false);
  const [showContact, setShowContact] = useState(false);
  const [activeTab, setActiveTab] = useState<ChatTab>("conversation");
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/public/estrategia-chat",
        body: () => ({ visitorToken }),
      }),
    [visitorToken],
  );

  const { messages, sendMessage, status, error, stop, setMessages, clearError } = useChat({
    id: visitorToken || "public-estrategia",
    transport,
    onFinish: () => window.setTimeout(() => textareaRef.current?.focus(), 50),
  });

  const assistantTurns = messages.filter((message) => message.role === "assistant").length;
  const inviteDetected = messages.some(
    (message) =>
      message.role === "assistant" &&
      /contato institucional|próximo passo|proximo passo/i.test(messageText(message)),
  );
  const contactAvailable = assistantTurns >= 2 || inviteDetected;
  const isBusy = status === "submitted" || status === "streaming";
  const userText = messages
    .filter((message) => message.role === "user")
    .map((message) => messageText(message))
    .join("\n");
  const lead = useMemo(() => extractLeadData(userText), [userText]);
  const detected = [
    lead.org ? `empresa ${lead.org}` : "",
    lead.headcount ? `${lead.headcount} colaboradores` : "",
    lead.sector ? `setor ${lead.sector}` : "",
    lead.email ? "e-mail" : "",
  ].filter(Boolean);
  const smartTags = useMemo(() => {
    const lower = userText.toLowerCase();
    const tags = ["NR-1"];
    if (/copsoq|pesquisa|questionário|questionario/.test(lower)) tags.push("COPSOQ II");
    if (/privacidade|anonim|sigilo|lgpd/.test(lower)) tags.push("Privacidade");
    if (/conselho|diretoria|roi|retorno/.test(lower)) tags.push("Conselho e ROI");
    if (/governan|pgr|evidência|evidencia/.test(lower)) tags.push("Governança");
    if (lead.sector) tags.push(lead.sector);
    if (tags.length === 1) tags.push("Diagnóstico executivo", "Governança");
    return tags.slice(0, 4);
  }, [lead.sector, userText]);

  useEffect(() => {
    const token = getVisitorToken();
    setVisitorToken(token);
    fetch(`/api/public/estrategia-chat?visitorToken=${encodeURIComponent(token)}`)
      .then(async (response) => {
        if (!response.ok) throw new Error("history");
        return (await response.json()) as { messages?: UIMessage[] };
      })
      .then((data) => setMessages(Array.isArray(data.messages) ? data.messages : []))
      .catch(() => setMessages([]))
      .finally(() => setHistoryReady(true));
  }, [setMessages]);

  useEffect(() => {
    if (open && historyReady) window.setTimeout(() => textareaRef.current?.focus(), 80);
  }, [open, historyReady]);

  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<{ prompt?: string }>).detail;
      setOpen(true);
      if (detail?.prompt) setPendingPrompt(detail.prompt);
    };
    window.addEventListener(ESTRATEGIA_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(ESTRATEGIA_OPEN_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!pendingPrompt || !historyReady || !visitorToken || isBusy) return;
    const prompt = pendingPrompt;
    setPendingPrompt(null);
    void submit(prompt);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPrompt, historyReady, visitorToken, isBusy]);

  async function submit(text: string) {
    const clean = text.trim().slice(0, 2000);
    if (!clean || isBusy || !visitorToken) return;
    clearError();
    setInput("");
    await sendMessage({ text: clean });
    window.setTimeout(() => textareaRef.current?.focus(), 50);
  }

  return (
    <>
      <Button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-5 right-4 z-40 h-14 gap-3 rounded-full border border-gold/40 bg-ink px-4 text-ink-foreground shadow-elegant hover:bg-ink-2 sm:bottom-7 sm:right-7"
        aria-label="Conversar com a Sra. EstratégIA"
      >
        <span className="relative h-9 w-9 overflow-hidden rounded-full border border-gold/50">
          <img src={estrategiaAvatar} alt="" className="h-full w-full object-cover" />
          <span className="absolute bottom-0.5 right-0.5 h-2 w-2 rounded-full border border-ink bg-brand-green" />
        </span>
        <span className="hidden text-left sm:block">
          <span className="block text-xs font-semibold">Sra. EstratégIA</span>
          <span className="block text-[10px] font-normal text-ink-muted">
            Orientação NR-1 com IA
          </span>
        </span>
      </Button>

      {open && (
        <div
          className="fixed inset-0 z-[70] bg-ink/55 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(event) => event.target === event.currentTarget && setOpen(false)}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Conversa com a Sra. EstratégIA"
            className="absolute inset-x-0 bottom-0 flex h-[min(94dvh,880px)] flex-col overflow-hidden rounded-t-2xl border border-ink-border bg-background shadow-elegant md:inset-x-auto md:bottom-5 md:right-5 md:h-[min(90dvh,880px)] md:w-[min(760px,calc(100vw-40px))] md:rounded-2xl"
          >
            <header className="relative overflow-hidden bg-ink px-5 pb-4 pt-5 text-ink-foreground">
              <div className="absolute inset-0 hairline-grid opacity-25" aria-hidden />
              <div className="relative flex items-start gap-3">
                <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full border border-gold/50">
                  <img
                    src={estrategiaAvatar}
                    alt="Avatar da Sra. EstratégIA"
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute bottom-0.5 right-0.5 h-2.5 w-2.5 rounded-full border-2 border-ink bg-brand-green" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-lg font-semibold">Sra. EstratégIA</h2>
                    <span className="rounded-full border border-brand-green/40 bg-brand-green/10 px-2 py-0.5 text-[9px] font-semibold uppercase text-brand-green">
                      Online
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                    Consultora digital do Instituto para decisões NR-1.
                  </p>
                </div>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  onClick={() => setOpen(false)}
                  className="text-ink-muted hover:bg-ink-2 hover:text-ink-foreground"
                  aria-label="Fechar conversa"
                >
                  <X />
                </Button>
              </div>
              <div
                className="relative mt-4 flex flex-wrap gap-1.5"
                aria-label="Temas identificados"
              >
                {smartTags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-ink-border bg-ink-2/70 px-2.5 py-1 text-[10px] text-ink-muted"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </header>

            <nav
              className="grid grid-cols-4 border-b border-border bg-card px-2"
              aria-label="Seções da Sra. EstratégIA"
            >
              {CHAT_TABS.map((tab) => (
                <Button
                  key={tab.id}
                  type="button"
                  variant="ghost"
                  onClick={() => setActiveTab(tab.id)}
                  className={`h-14 rounded-none border-b-2 px-1 text-[11px] sm:text-xs ${activeTab === tab.id ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}
                >
                  <tab.icon className="h-4 w-4" />
                  {tab.label}
                </Button>
              ))}
            </nav>

            {activeTab === "conversation" && (
              <Conversation className="min-h-0 bg-background">
                <ConversationContent className="gap-5 px-4 py-5">
                  {!historyReady ? (
                    <Shimmer className="text-sm">Restaurando sua conversa…</Shimmer>
                  ) : messages.length === 0 ? (
                    <div className="space-y-5">
                      <div className="flex gap-3 rounded-xl border border-border bg-card p-4 shadow-soft">
                        <img
                          src={estrategiaAvatar}
                          alt=""
                          className="h-8 w-8 shrink-0 rounded-full object-cover"
                        />
                        <div className="space-y-2 text-sm leading-relaxed text-foreground">
                          <p>
                            Olá. Sou a <strong>Sra. EstratégIA</strong>.
                          </p>
                          <p>
                            Posso ajudar a transformar dúvidas sobre riscos psicossociais em um
                            caminho claro para RH, SST e conselho — sem pressão comercial e sem
                            coletar dados sensíveis.
                          </p>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {QUICK_PROMPTS.map((item) => (
                          <Button
                            key={item.label}
                            type="button"
                            variant="outline"
                            onClick={() => submit(item.prompt)}
                            className="h-auto min-h-12 justify-start whitespace-normal px-3 py-2 text-left text-xs leading-snug"
                          >
                            {item.label}
                          </Button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    messages.map((message) => (
                      <Message key={message.id} from={message.role}>
                        {message.role === "assistant" && (
                          <span className="text-[10px] font-semibold uppercase tracking-widest text-primary">
                            Orientação estratégica
                          </span>
                        )}
                        <MessageContent
                          className={
                            message.role === "user" ? "bg-primary text-primary-foreground" : "pr-3"
                          }
                        >
                          {message.parts.map((part, index) =>
                            part.type === "text" ? (
                              <MessageResponse key={`${message.id}-${index}`}>
                                {part.text}
                              </MessageResponse>
                            ) : null,
                          )}
                        </MessageContent>
                      </Message>
                    ))
                  )}
                  {status === "submitted" && (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <BrainCircuit className="h-4 w-4 text-primary" />
                      <Shimmer>Estruturando uma orientação para o seu contexto…</Shimmer>
                    </div>
                  )}
                  {!isBusy && assistantTurns > 0 && (
                    <div className="space-y-2">
                      <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                        Continuar por aqui
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {FOLLOW_UPS.map((item) => (
                          <button
                            key={item.label}
                            type="button"
                            onClick={() => submit(item.prompt)}
                            className="rounded-full border border-border bg-card px-3 py-1.5 text-[11px] font-medium text-foreground transition hover:border-primary/40 hover:bg-secondary"
                          >
                            {item.label}
                          </button>
                        ))}
                        {assistantTurns >= 2 && (
                          <button
                            type="button"
                            onClick={() => submit(SUMMARY_PROMPT)}
                            className="rounded-full border border-gold/50 bg-gold/10 px-3 py-1.5 text-[11px] font-semibold text-foreground transition hover:bg-gold/20"
                          >
                            Gerar resumo executivo
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                  {error && (
                    <div
                      role="alert"
                      className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive"
                    >
                      {error.message || "Não foi possível responder agora."}
                    </div>
                  )}

                  {contactAvailable && !showContact && (
                    <div className="border-l-2 border-gold pl-4">
                      <p className="text-sm font-semibold text-foreground">
                        Quer transformar a orientação em um próximo passo?
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {detected.length > 0
                          ? `Já anotei: ${detected.join(", ")}. Levo esses dados para o pedido e você só confirma.`
                          : "Abra um contato institucional. A conversa continua disponível aqui."}
                      </p>
                      <Button
                        type="button"
                        onClick={() => {
                          setShowContact(true);
                          setActiveTab("contact");
                        }}
                        className="mt-3 bg-gold text-gold-foreground hover:bg-gold/90"
                      >
                        Solicitar conversa institucional <ArrowRight />
                      </Button>
                    </div>
                  )}
                </ConversationContent>
                <ConversationScrollButton />
              </Conversation>
            )}

            {activeTab === "diagnosis" && (
              <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-widest text-primary">
                      Leitura do contexto
                    </p>
                    <h3 className="mt-1 font-display text-2xl font-semibold text-foreground">
                      Diagnóstico orientado
                    </h3>
                  </div>
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary/10 text-primary">
                    <BarChart3 className="h-5 w-5" />
                  </span>
                </div>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
                  Organizamos os sinais da conversa sem substituir avaliação técnica ou diagnóstico
                  ocupacional.
                </p>
                <div className="mt-6 grid gap-3 sm:grid-cols-3">
                  {[
                    {
                      title: "Contexto",
                      body: messages.length ? "Conversa iniciada" : "Aguardando relato",
                      done: messages.length > 0,
                    },
                    {
                      title: "Prioridades",
                      body: assistantTurns ? "Orientação disponível" : "Ainda não analisado",
                      done: assistantTurns > 0,
                    },
                    {
                      title: "Encaminhamento",
                      body: contactAvailable ? "Próximo passo liberado" : "Em construção",
                      done: contactAvailable,
                    },
                  ].map((item, index) => (
                    <div
                      key={item.title}
                      className="rounded-xl border border-border bg-card p-4 shadow-soft"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-muted-foreground">
                          0{index + 1}
                        </span>
                        {item.done ? (
                          <CheckCircle2 className="h-4 w-4 text-success" />
                        ) : (
                          <span className="h-2 w-2 rounded-full bg-muted-foreground/30" />
                        )}
                      </div>
                      <p className="mt-5 text-sm font-semibold text-foreground">{item.title}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{item.body}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-6 rounded-xl border border-border bg-surface-1 p-5">
                  <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                    Sinais reconhecidos
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {smartTags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-primary/20 bg-card px-3 py-1.5 text-xs font-medium text-foreground"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                  {detected.length > 0 && (
                    <p className="mt-4 text-sm text-muted-foreground">
                      Contexto institucional: {detected.join(" · ")}.
                    </p>
                  )}
                </div>
                <Button
                  type="button"
                  onClick={() => {
                    setActiveTab("conversation");
                    void submit(
                      "Ajude-me a fazer um diagnóstico inicial estruturado da prontidão NR-1 da minha empresa.",
                    );
                  }}
                  className="mt-5"
                >
                  Continuar diagnóstico <ArrowRight />
                </Button>
              </div>
            )}

            {activeTab === "plan" && (
              <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-primary">
                  Rota recomendada
                </p>
                <h3 className="mt-1 font-display text-2xl font-semibold text-foreground">
                  Da dúvida à ação auditável
                </h3>
                <div className="mt-6 space-y-3">
                  {[
                    {
                      icon: Gauge,
                      title: "Entender a prontidão",
                      body: "Mapear contexto, governança e pontos de atenção.",
                      prompt:
                        "Mapeie as perguntas essenciais para entender a prontidão NR-1 da minha empresa.",
                    },
                    {
                      icon: ClipboardList,
                      title: "Priorizar o ciclo",
                      body: "Definir escopo, participação e instrumento adequado.",
                      prompt:
                        "Estruture os primeiros passos de um ciclo COPSOQ II com governança e privacidade.",
                    },
                    {
                      icon: ShieldCheck,
                      title: "Formalizar evidências",
                      body: "Conectar decisões, plano de ação e documentação.",
                      prompt: SUMMARY_PROMPT,
                    },
                  ].map((step, index) => (
                    <div
                      key={step.title}
                      className="group flex items-center gap-4 rounded-xl border border-border bg-card p-4 transition hover:border-primary/30 hover:shadow-soft"
                    >
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                        <step.icon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                          Etapa {index + 1}
                        </p>
                        <p className="text-sm font-semibold text-foreground">{step.title}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">{step.body}</p>
                      </div>
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => {
                          setActiveTab("conversation");
                          void submit(step.prompt);
                        }}
                        aria-label={`Abrir ${step.title}`}
                      >
                        <ArrowRight />
                      </Button>
                    </div>
                  ))}
                </div>
                <div className="mt-6 grid grid-cols-3 overflow-hidden rounded-xl border border-border bg-surface-1 text-center">
                  {["Diagnóstico", "Decisão", "Evidência"].map((label, index) => (
                    <div key={label} className="border-r border-border px-2 py-4 last:border-r-0">
                      <span className="font-display text-xl font-semibold text-primary">
                        {index + 1}
                      </span>
                      <p className="mt-1 text-[10px] font-semibold uppercase text-muted-foreground">
                        {label}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === "contact" && (
              <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
                <div className="mb-5 flex items-start gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gold/15 text-gold-foreground">
                    <MessageCircleMore className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="font-display text-xl font-semibold text-foreground">
                      Solicitação institucional
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      Revise os dados reconhecidos na conversa. O contexto seguirá junto ao pedido.
                    </p>
                  </div>
                </div>
                <WaitlistForm
                  source="estrategia_chat"
                  serviceInterest="diagnostico-prontidao"
                  initialEmail={lead.email}
                  initialOrg={lead.org}
                  initialHeadcount={lead.headcount}
                  initialSector={lead.sector}
                  contextNote={messages
                    .filter((message) => message.role === "user")
                    .slice(-3)
                    .map((message) => messageText(message))
                    .join(" · ")}
                />
              </div>
            )}

            {activeTab === "conversation" && (
              <div className="border-t border-border bg-card p-3">
                <PromptInput
                  onSubmit={(message) => submit(message.text)}
                  className="rounded-xl border-border bg-background shadow-none"
                >
                  <PromptInputTextarea
                    ref={textareaRef}
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                    disabled={!historyReady || isBusy}
                    placeholder="Conte o desafio da sua empresa…"
                    className="min-h-20 text-sm"
                  />
                  <PromptInputFooter className="justify-between px-2 pb-2">
                    <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                      <ShieldCheck className="h-3 w-3" />
                      Não envie dados pessoais ou de saúde
                    </span>
                    <PromptInputSubmit
                      status={status}
                      onStop={stop}
                      disabled={!input.trim() && !isBusy}
                      className="rounded-lg"
                    />
                  </PromptInputFooter>
                </PromptInput>
                <Button
                  type="button"
                  variant="link"
                  onClick={() => {
                    setShowContact(true);
                    setActiveTab("contact");
                  }}
                  className="mt-1 h-auto px-1 py-1 text-xs text-primary"
                >
                  Prefiro falar diretamente com o Instituto
                </Button>
              </div>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
