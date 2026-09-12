import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { ArrowRight, BrainCircuit, MessageCircleMore, ShieldCheck, X } from "lucide-react";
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
  { label: "Prontidão NR-1", prompt: "Como avaliar se minha empresa está pronta para gerir riscos psicossociais na NR-1?" },
  { label: "COPSOQ II", prompt: "Como o COPSOQ II entra em um diagnóstico psicossocial auditável?" },
  { label: "Conselho e ROI", prompt: "Como apresentar ao conselho o valor e o retorno de um programa de governança psicossocial?" },
  { label: "Próximo passo", prompt: "Qual seria o primeiro passo seguro para uma empresa iniciar esse trabalho?" },
];
const FOLLOW_UPS = [
  { label: "Como começar em 30 dias", prompt: "Como seria um plano realista de 30 dias para começar esse trabalho na minha empresa?" },
  { label: "O que levar ao conselho", prompt: "O que eu deveria levar ao conselho na primeira apresentação sobre riscos psicossociais?" },
  { label: "Riscos de não agir", prompt: "Quais são os riscos concretos de não estruturar isso agora, sem exagero e sem promessa?" },
  { label: "Como protege a privacidade", prompt: "Como a privacidade dos trabalhadores é protegida no diagnóstico psicossocial?" },
];
const SUMMARY_PROMPT =
  "Faça um resumo executivo desta conversa: contexto percebido, prioridades, riscos e próximos passos sugeridos, em tópicos, pronto para levar a uma reunião de diretoria.";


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
  "saúde", "hospital", "indústria", "industria", "logística", "logistica", "varejo", "financeiro",
  "banco", "tecnologia", "educação", "educacao", "construção", "construcao", "energia",
  "agronegócio", "agronegocio", "telecom", "transporte", "call center", "mineração", "mineracao",
];

function extractLeadData(userText: string) {
  const email = userText.match(/[\w.+-]+@[\w-]+\.[\w.-]{2,}/)?.[0] ?? "";
  const headMatch =
    userText.match(/(\d[\d.\s]{2,7})\s*(?:colaboradores|funcion[áa]rios|empregados|pessoas|trabalhadores)/i) ??
    userText.match(/(?:somos|temos)\s*(?:cerca de\s*)?(\d[\d.\s]{2,7})/i);
  const headcount = headMatch ? headMatch[1].replace(/[.\s]/g, "") : "";
  const orgMatch =
    userText.match(/(?:empresa|organiza[çc][ãa]o|companhia)\s*(?:é|e|se chama|:)?\s*([A-ZÁÉÍÓÚÂÊÔÃÕÇ][\w&.\- ]{2,40})/) ??
    userText.match(/(?:sou|trabalho)\s+(?:da|na|do|no)\s+([A-ZÁÉÍÓÚÂÊÔÃÕÇ][\w&.\- ]{2,40})/);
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
          <span className="block text-[10px] font-normal text-ink-muted">Orientação NR-1 com IA</span>
        </span>
      </Button>

      {open && (
        <div className="fixed inset-0 z-[70] bg-ink/55 backdrop-blur-sm" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setOpen(false)}>
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Conversa com a Sra. EstratégIA"
            className="absolute inset-x-0 bottom-0 flex h-[min(88dvh,760px)] flex-col overflow-hidden rounded-t-2xl border border-ink-border bg-background shadow-elegant sm:inset-x-auto sm:bottom-5 sm:right-5 sm:h-[min(82dvh,760px)] sm:w-[440px] sm:rounded-2xl"
          >
            <header className="relative overflow-hidden bg-ink px-5 pb-4 pt-5 text-ink-foreground">
              <div className="absolute inset-0 hairline-grid opacity-25" aria-hidden />
              <div className="relative flex items-start gap-3">
                <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full border border-gold/50">
                  <img src={estrategiaAvatar} alt="Avatar da Sra. EstratégIA" className="h-full w-full object-cover" />
                  <span className="absolute bottom-0.5 right-0.5 h-2.5 w-2.5 rounded-full border-2 border-ink bg-brand-green" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-lg font-semibold">Sra. EstratégIA</h2>
                    <span className="rounded-full border border-brand-green/40 bg-brand-green/10 px-2 py-0.5 text-[9px] font-semibold uppercase text-brand-green">Online</span>
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">Consultora digital do Instituto para decisões NR-1.</p>
                </div>
                <Button type="button" size="icon" variant="ghost" onClick={() => setOpen(false)} className="text-ink-muted hover:bg-ink-2 hover:text-ink-foreground" aria-label="Fechar conversa">
                  <X />
                </Button>
              </div>
              <div className="relative mt-4 flex flex-wrap gap-1.5" aria-label="Temas disponíveis">
                {["NR-1", "COPSOQ II", "Governança", "Diagnóstico executivo"].map((tag) => (
                  <span key={tag} className="rounded-full border border-ink-border bg-ink-2/70 px-2.5 py-1 text-[10px] text-ink-muted">{tag}</span>
                ))}
              </div>
            </header>

            <Conversation className="min-h-0 bg-background">
              <ConversationContent className="gap-5 px-4 py-5">
                {!historyReady ? (
                  <Shimmer className="text-sm">Restaurando sua conversa…</Shimmer>
                ) : messages.length === 0 ? (
                  <div className="space-y-5">
                    <div className="flex gap-3">
                      <img src={estrategiaAvatar} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover" />
                      <div className="space-y-2 text-sm leading-relaxed text-foreground">
                        <p>Olá. Sou a <strong>Sra. EstratégIA</strong>.</p>
                        <p>Posso ajudar a transformar dúvidas sobre riscos psicossociais em um caminho claro para RH, SST e conselho — sem pressão comercial e sem coletar dados sensíveis.</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {QUICK_PROMPTS.map((item) => (
                        <Button key={item.label} type="button" variant="outline" onClick={() => submit(item.prompt)} className="h-auto min-h-12 justify-start whitespace-normal px-3 py-2 text-left text-xs leading-snug">
                          {item.label}
                        </Button>
                      ))}
                    </div>
                  </div>
                ) : (
                  messages.map((message) => (
                    <Message key={message.id} from={message.role}>
                      <MessageContent className={message.role === "user" ? "bg-primary text-primary-foreground" : "pr-3"}>
                        {message.parts.map((part, index) =>
                          part.type === "text" ? <MessageResponse key={`${message.id}-${index}`}>{part.text}</MessageResponse> : null,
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
                    <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Continuar por aqui</p>
                    <div className="flex flex-wrap gap-1.5">
                      {FOLLOW_UPS.map((item) => (
                        <button key={item.label} type="button" onClick={() => submit(item.prompt)} className="rounded-full border border-border bg-card px-3 py-1.5 text-[11px] font-medium text-foreground transition hover:border-primary/40 hover:bg-secondary">
                          {item.label}
                        </button>
                      ))}
                      {assistantTurns >= 2 && (
                        <button type="button" onClick={() => submit(SUMMARY_PROMPT)} className="rounded-full border border-gold/50 bg-gold/10 px-3 py-1.5 text-[11px] font-semibold text-foreground transition hover:bg-gold/20">
                          Gerar resumo executivo
                        </button>
                      )}
                    </div>
                  </div>
                )}
                {error && (
                  <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                    {error.message || "Não foi possível responder agora."}
                  </div>
                )}

                {contactAvailable && !showContact && (
                  <div className="border-l-2 border-gold pl-4">
                    <p className="text-sm font-semibold text-foreground">Quer transformar a orientação em um próximo passo?</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {detected.length > 0
                        ? `Já anotei: ${detected.join(", ")}. Levo esses dados para o pedido e você só confirma.`
                        : "Abra um contato institucional. A conversa continua disponível aqui."}
                    </p>
                    <Button type="button" onClick={() => setShowContact(true)} className="mt-3 bg-gold text-gold-foreground hover:bg-gold/90">
                      Solicitar conversa institucional <ArrowRight />
                    </Button>
                  </div>
                )}
                {showContact && (
                  <div className="rounded-lg border border-border bg-card p-4">
                    <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground"><MessageCircleMore className="h-4 w-4 text-primary" />Contato institucional</div>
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

              </ConversationContent>
              <ConversationScrollButton />
            </Conversation>

            <div className="border-t border-border bg-card p-3">
              <PromptInput onSubmit={(message) => submit(message.text)} className="rounded-xl border-border bg-background shadow-none">
                <PromptInputTextarea ref={textareaRef} value={input} onChange={(event) => setInput(event.target.value)} disabled={!historyReady || isBusy} placeholder="Conte o desafio da sua empresa…" className="min-h-20 text-sm" />
                <PromptInputFooter className="justify-between px-2 pb-2">
                  <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground"><ShieldCheck className="h-3 w-3" />Não envie dados pessoais ou de saúde</span>
                  <PromptInputSubmit status={status} onStop={stop} disabled={!input.trim() && !isBusy} className="rounded-lg" />
                </PromptInputFooter>
              </PromptInput>
              <Button type="button" variant="link" onClick={() => setShowContact(true)} className="mt-1 h-auto px-1 py-1 text-xs text-primary">
                Prefiro falar diretamente com o Instituto
              </Button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
