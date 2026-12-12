import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, FileText, ShieldCheck } from "lucide-react";
import { SERVICES } from "@/lib/services-catalog";
import { buildGovernanceDraft, type GovernanceDraftKind } from "@/lib/real-client-operation";

const execution = {
  A1: { owner: "Diretoria + SST", evidence: "Diagnóstico e prioridades validados", to: "/dashboard" },
  A2: { owner: "SST + encarregado + jurídico", evidence: "Papéis, privacidade e prontidão revisados", to: "/pilot-activation" },
  A3: { owner: "Comercial + jurídico + segurança", evidence: "Escopo contratado e evidências de segurança", to: "/documents" },
  B1: { owner: "SST + comunicação", evidence: "Coleta autorizada e devolutiva agregada", to: "/cycles" },
  B2: { owner: "Profissional habilitado", evidence: "AEP, revisão de risco e inventário", to: "/risk-review" },
  B3: { owner: "Gestores + SST", evidence: "Medidas, responsáveis e eficácia comprovada", to: "/actions" },
  B4: { owner: "Diretoria + SST", evidence: "Reavaliação e revisão do plano", to: "/controls" },
} as const;

export function RealClientOperationKit({ organization, cnpj, cycle }: {
  organization: string; cnpj: string; cycle: string;
}) {
  const [kind, setKind] = useState<GovernanceDraftKind>("consent");
  const [contact, setContact] = useState("");
  const [version, setVersion] = useState("");
  const [legalBasis, setLegalBasis] = useState("");
  const [retention, setRetention] = useState("");
  const draft = buildGovernanceDraft(kind, { organization, cnpj, cycle, contact, version, legalBasis, retention });
  return (
    <section aria-labelledby="operation-title" className="mt-6 overflow-hidden rounded-2xl border border-primary/20 bg-card shadow-soft">
      <div className="bg-ink px-5 py-6 text-white sm:px-7">
        <p className="text-xs uppercase tracking-widest text-gold">Instituto · operação assistida</p>
        <h2 id="operation-title" className="mt-2 font-display text-2xl font-semibold">Do primeiro diagnóstico à melhoria contínua</h2>
        <p className="mt-2 max-w-3xl text-sm text-white/80">Execute os serviços com responsáveis e evidências reais. Este roteiro orienta o trabalho; não declara etapas concluídas nem substitui a análise técnica.</p>
      </div>
      <div className="space-y-5 p-5 sm:p-7">
        <div className="flex gap-3 rounded-xl bg-primary/5 p-4 text-sm">
          <ShieldCheck className="h-5 w-5 shrink-0 text-primary" />
          <p>Primeiro confirme o escopo contratado e os responsáveis. Os serviços A1–A3 não exigem respostas de trabalhadores. B1 só começa após liberação explícita do ciclo; B2–B4 exigem análise e acompanhamento humano.</p>
        </div>
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[700px] text-left text-sm">
            <caption className="sr-only">Roteiro operacional dos sete serviços NR-1</caption>
            <thead className="bg-secondary text-muted-foreground"><tr><th className="p-3">Serviço e prazo de referência</th><th className="p-3">Responsável</th><th className="p-3">Evidência para avançar</th><th className="p-3">Acesso</th></tr></thead>
            <tbody>{SERVICES.map((service) => {
              const item = execution[service.code as keyof typeof execution];
              if (!item) return null;
              return <tr key={service.id} className="border-t border-border align-top"><th scope="row" className="p-3 font-medium"><span className="mr-2 text-primary">{service.code}</span>{service.title}<span className="mt-1 block text-xs font-normal text-muted-foreground">{service.duration}</span></th><td className="p-3">{item.owner}</td><td className="p-3">{item.evidence}</td><td className="p-3"><Link to={item.to} aria-label={`Abrir área de apoio a ${service.code}`} className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-2 text-primary transition-colors hover:bg-primary/5">Abrir<ArrowUpRight className="h-4 w-4" /></Link></td></tr>;
            })}</tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">Prazos orientativos do catálogo, não compromissos automáticos. Planeje marcos 30/60/90 dias conforme o contrato. A emissão de arquivos não comprova, sozinha, conformidade ou eficácia.</p>
        <details className="group rounded-xl border border-gold/30 bg-gold/5 p-4">
          <summary className="cursor-pointer font-semibold"><FileText className="mr-2 inline h-5 w-5 text-primary" />Preparar minutas de privacidade e comunicação</summary>
          <div className="mt-4 space-y-4">
            <p className="text-sm text-muted-foreground">Textos de apoio para revisão, sem publicação automática. Complete os dados, copie o texto e submeta ao encarregado/jurídico. Depois registre a referência da versão integral aprovada na etapa 3.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm">Minuta<select value={kind} onChange={(e) => setKind(e.target.value as GovernanceDraftKind)} className="mt-1 w-full rounded-lg border border-border bg-background p-2"><option value="consent">Termo de participação e consentimento</option><option value="privacy_notice">Aviso de privacidade</option><option value="communication">Comunicado aos trabalhadores</option></select></label>
              <label className="text-sm">Versão da minuta<input value={version} onChange={(e) => setVersion(e.target.value)} className="mt-1 w-full rounded-lg border border-border bg-background p-2" /></label>
              <label className="text-sm">Canal do encarregado<input value={contact} onChange={(e) => setContact(e.target.value)} className="mt-1 w-full rounded-lg border border-border bg-background p-2" /></label>
              <label className="text-sm">Base legal para revisão<input value={legalBasis} onChange={(e) => setLegalBasis(e.target.value)} className="mt-1 w-full rounded-lg border border-border bg-background p-2" /></label>
              <label className="text-sm sm:col-span-2">Prazo e critérios de retenção para revisão<input value={retention} onChange={(e) => setRetention(e.target.value)} className="mt-1 w-full rounded-lg border border-border bg-background p-2" /></label>
            </div>
            <label className="block text-sm">Texto da minuta para copiar<textarea readOnly value={draft} rows={14} className="mt-2 w-full rounded-xl border border-border bg-background p-3 text-sm leading-relaxed" /></label>
            <p className="text-xs text-muted-foreground">Os campos desta preparação são temporários. A versão aprovada deve ser mantida no repositório documental da organização e ter sua referência registrada na plataforma.</p>
          </div>
        </details>
      </div>
    </section>
  );
}
