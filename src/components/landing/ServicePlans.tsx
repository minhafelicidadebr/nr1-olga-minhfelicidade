import { useState } from "react";
import { ArrowRight, Building2, Check, CircleHelp, Layers3, ShieldCheck, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PLANS } from "@/lib/saas/plans";
import { formatBRL, SERVICE_PLAN_STORIES, simulatePlanPrice, type PricingPeriod, type ServicePlanCode } from "@/lib/saas/services-pricing";

const FEATURE_ROWS = [
  { label: "Documentos de apoio (rascunhos)", key: "documents" },
  { label: "Assistente Sra. EstratégIA", key: "ai" },
  { label: "Benchmark setorial¹", key: "benchmark" },
  { label: "Visão executiva", key: "executiveDashboard" },
  { label: "API¹", key: "apiAccess" },
] as const;

const FAQ = [
  ["A assinatura inclui a consultoria?", "Não. A assinatura proposta corresponde ao acesso ao software, conforme limites do plano. Diagnóstico executivo, implantação, revisão técnica e serviços profissionais têm escopo e contratação separados."],
  ["Posso contratar e iniciar a coleta agora?", "A contratação automática ainda não está habilitada. O contato institucional permite avaliar escopo e condições. Uma campanha real depende das aprovações científicas, operacionais e de privacidade; escolher um plano não libera a coleta."],
  ["O desconto anual já é uma oferta vigente?", "Não. Os preços são ilustrativos e o desconto de 15% é uma hipótese para comparação. Valores, forma de pagamento, prazo, cancelamento e disponibilidade serão definidos em proposta formal."],
  ["Os documentos garantem conformidade com a NR-1?", "Não. São documentos de apoio e rascunhos sujeitos à revisão profissional. A avaliação da organização do trabalho, as medidas adotadas e a responsabilidade técnica não são substituídas pelo software ou pela IA."],
] as const;

export function ServicePlans({ onSelect }: { onSelect: (code: ServicePlanCode, period: PricingPeriod) => void }) {
  const [period, setPeriod] = useState<PricingPeriod>("monthly");
  const [size, setSize] = useState("200");
  const suggested: ServicePlanCode = size === "200" ? "essencial" : size === "1000" ? "profissional" : "enterprise";

  return (
    <section id="planos" className="scroll-mt-20 border-b border-border bg-secondary/40 py-16 sm:py-24">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">Plataforma SaaS · proposta de evolução</p>
            <h2 className="mt-3 max-w-2xl font-display text-4xl font-semibold leading-tight sm:text-5xl">Escolha a capacidade.<br />Construa a continuidade.</h2>
            <p className="mt-5 max-w-2xl leading-7 text-muted-foreground">Serviços ajudam a estruturar a decisão. A plataforma proposta apoia a rotina. Compare o porte e os recursos, sem contratar mais do que sua operação precisa.</p>
          </div>
          <div className="border-l-2 border-gold pl-5">
            <div className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="size-5 text-primary" /> Clareza antes do compromisso</div>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">Preços ilustrativos. Contratação automática ainda indisponível. Consultoria e responsabilidade técnica não estão incluídas.</p>
          </div>
        </div>

        <div className="mt-10 flex flex-col justify-between gap-6 border-y border-border py-5 md:flex-row md:items-center">
          <div className="flex flex-wrap items-center gap-3">
            <label htmlFor="service-company-size" className="flex items-center gap-2 text-sm font-medium"><Building2 className="size-4 text-primary" /> Porte da organização</label>
            <select id="service-company-size" value={size} onChange={(event) => setSize(event.target.value)} className="h-11 max-w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <option value="200">Até 200 colaboradores</option>
              <option value="1000">201 a 1.000 colaboradores</option>
              <option value="enterprise">Mais de 1.000 colaboradores</option>
            </select>
          </div>
          <div role="group" aria-label="Periodicidade da simulação" className="flex w-fit max-w-full items-center gap-1 rounded-md border border-border bg-card p-1">
            <Button variant={period === "monthly" ? "default" : "ghost"} aria-pressed={period === "monthly"} onClick={() => setPeriod("monthly")}>Mensal</Button>
            <Button variant={period === "annual" ? "default" : "ghost"} aria-pressed={period === "annual"} onClick={() => setPeriod("annual")}>Anual <span className="text-xs">−15%*</span></Button>
          </div>
        </div>
        <p className="mt-3 text-xs leading-5 text-muted-foreground">*Simulação de desconto anual proposto, não uma oferta vigente. O porte orienta a comparação; unidades, ciclos e escopo também precisam ser avaliados.</p>

        <div className="mt-8 grid gap-5 lg:grid-cols-3" aria-live="polite">
          {SERVICE_PLAN_STORIES.map((story) => {
            const plan = PLANS[story.code];
            const price = simulatePlanPrice(story.code, period);
            const matches = suggested === story.code;
            return (
              <article key={story.code} className={`group relative flex flex-col overflow-hidden rounded-2xl border p-6 transition-all duration-300 hover:-translate-y-1 motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:p-7 ${matches ? "border-gold/60 bg-primary text-primary-foreground shadow-gold" : "border-border bg-card hover:border-primary/40 hover:shadow-soft"}`}>
                <span aria-hidden className={`absolute inset-x-0 top-0 h-1 ${matches ? "bg-gradient-to-r from-gold via-gold/70 to-gold" : "bg-gradient-to-r from-primary/60 to-primary/10"}`} />
                <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
                  <span className={`text-xs font-medium uppercase tracking-wider ${matches ? "text-primary-foreground/75" : "text-muted-foreground"}`}>{story.cue}</span>
                  {matches && <span className="inline-flex items-center gap-1 rounded-full bg-gold px-2.5 py-1 text-xs font-semibold text-gold-foreground"><Sparkles className="size-3.5" /> Porte compatível</span>}
                </div>
                <h3 className="mt-5 font-display text-3xl font-semibold">{plan.name}</h3>
                <p className={`mt-2 min-h-12 text-sm font-medium leading-6 ${matches ? "text-gold" : "text-primary"}`}>{story.result}</p>
                <div className={`mt-6 min-h-32 rounded-xl p-5 ${matches ? "bg-primary-foreground/10 ring-1 ring-primary-foreground/15" : "bg-secondary/60"}`}>
                  {story.code === "enterprise" ? <><p className="font-display text-3xl font-semibold">Sob proposta</p><p className={`mt-3 text-xs leading-5 ${matches ? "text-primary-foreground/70" : "text-muted-foreground"}`}>Escopo e investimento definidos em conversa institucional.</p></> : <>
                    <p className="font-display text-4xl font-semibold tabular-nums">{formatBRL(price.monthlyEquivalentCents)}<span className={`ml-1 font-sans text-sm font-normal ${matches ? "text-primary-foreground/70" : "text-muted-foreground"}`}>/mês</span></p>
                    <p className={`mt-2 text-xs ${matches ? "text-primary-foreground/70" : "text-muted-foreground"}`}>{period === "annual" ? "Equivalente mensal · simulação anual" : "Referência mensal ilustrativa"}</p>
                    {period === "annual" && <p className={`mt-2 text-xs leading-5 ${matches ? "text-gold" : "text-primary"}`}>Total de 12 meses: {formatBRL(price.annualTotalCents)}<br />Economia simulada: {formatBRL(price.annualSavingsCents)}</p>}
                  </>}
                </div>
                <p className={`mt-5 min-h-18 text-sm leading-6 ${matches ? "text-primary-foreground/80" : "text-muted-foreground"}`}>{story.description}</p>
                <ul className="my-6 space-y-3 text-sm">
                  {[
                    story.code === "enterprise" ? "Capacidade definida em contrato" : `Até ${plan.limits.maxHeadcount.toLocaleString("pt-BR")} colaboradores`,
                    story.code === "enterprise" ? "Estrutura multiunidade sob avaliação" : `${plan.limits.maxEstablishments} unidades · ${plan.limits.maxActiveCycles} ciclos ativos`,
                    "Documentos de apoio + assistente IA",
                    ...(plan.features.executiveDashboard ? ["Visão executiva prevista no plano"] : []),
                  ].map((item) => <li key={item} className="flex items-start gap-2.5"><span className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full ${matches ? "bg-gold text-gold-foreground" : "bg-primary/10 text-primary"}`}><Check className="size-3" /></span><span>{item}</span></li>)}
                </ul>
                <Button asChild className={`mt-auto h-12 w-full ${matches ? "bg-gold text-gold-foreground hover:bg-gold/90" : ""}`} variant={matches ? "default" : "outline"}><a href="#contato" onClick={() => onSelect(story.code, period)}>Avaliar {plan.name} <ArrowRight className="transition-transform group-hover:translate-x-1" /></a></Button>
                <p className={`mt-3 text-center text-xs ${matches ? "text-primary-foreground/65" : "text-muted-foreground"}`}>Solicitação institucional · sem pagamento agora</p>
              </article>
            );
          })}
        </div>

        <details className="group mt-8 border-y border-border py-5">
          <summary className="flex cursor-pointer items-center justify-between gap-3 text-sm font-semibold text-primary"><span className="flex items-center gap-2"><Layers3 className="size-4" /> Comparar recursos e limites</span><span aria-hidden className="group-open:hidden">+</span><span aria-hidden className="hidden group-open:block">−</span></summary>
          <div className="mt-5 overflow-x-auto rounded-md border border-border bg-card" role="region" aria-label="Tabela de comparação dos planos" tabIndex={0}>
            <table className="w-full min-w-[560px] text-left text-sm">
              <caption className="sr-only">Recursos previstos no catálogo. Disponibilidade sujeita à liberação operacional.</caption>
              <thead className="bg-secondary"><tr><th scope="col" className="p-4">Recursos previstos</th>{SERVICE_PLAN_STORIES.map((story) => <th key={story.code} scope="col" className="p-4">{PLANS[story.code].name}</th>)}</tr></thead>
              <tbody>{FEATURE_ROWS.map((row) => <tr key={row.key} className="border-t border-border"><th scope="row" className="p-4 font-normal">{row.label}</th>{SERVICE_PLAN_STORIES.map((story) => <td key={story.code} className="p-4">{PLANS[story.code].features[row.key] ? "Previsto" : "Não incluído"}</td>)}</tr>)}</tbody>
            </table>
          </div>
          <p className="mt-3 text-xs leading-5 text-muted-foreground">¹Benchmark e API sujeitos à disponibilidade. Recursos previstos não significam liberação para uso real; coleta e operação exigem aprovações próprias.</p>
        </details>

        <div className="mt-12 grid gap-8 lg:grid-cols-[0.7fr_1.3fr]">
          <div><p className="text-xs font-semibold uppercase tracking-widest text-primary">Decisão informada</p><h3 className="mt-3 font-display text-3xl font-semibold">Menos dúvidas.<br />Mais clareza no escopo.</h3><p className="mt-4 text-sm leading-6 text-muted-foreground">Uma boa escolha começa por entender o que está incluído — e o que continua exigindo acompanhamento profissional.</p></div>
          <div>{FAQ.map(([question, answer]) => <details key={question} className="group border-b border-border py-5 first:border-t"><summary className="flex cursor-pointer items-start justify-between gap-4 text-sm font-semibold"><span>{question}</span><CircleHelp className="size-4 shrink-0 text-primary" /></summary><p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground">{answer}</p></details>)}</div>
        </div>
      </div>
    </section>
  );
}