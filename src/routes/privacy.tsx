import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [{ title: "Política de Privacidade · Instituto Felicidade Para Todos" }],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <p className="text-xs font-semibold uppercase tracking-widest text-amber-700">
        Documento preliminar · sujeito a revisão jurídica e do DPO
      </p>
      <h1 className="mt-2 font-display text-3xl font-semibold text-foreground">
        Política de Privacidade
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Última atualização: 18/07/2026 · Versão 0.1 (rascunho)
      </p>

      <div className="mt-8 space-y-6 text-sm leading-relaxed text-foreground">
        <section>
          <h2 className="font-display text-lg font-semibold">1. Dados tratados nesta etapa</h2>
          <p className="mt-2">
            Em modo de demonstração, tratamos apenas dados de cadastro de contas administrativas
            (nome, e-mail, organização).{" "}
            <strong>Não coletamos respostas reais de trabalhadores.</strong> Os fluxos de coleta
            operam com dados sintéticos.
          </p>
        </section>
        <section>
          <h2 className="font-display text-lg font-semibold">2. Sobre o termo "anônimo"</h2>
          <p className="mt-2">
            A arquitetura de anti-correlação (separação entre canal de convite e armazenamento de
            resposta) ainda está em desenvolvimento. Por isso, evitamos afirmar anonimato absoluto.
            As respostas são tratadas como
            <strong> confidenciais</strong> e reportadas apenas de forma <strong>agregada</strong>,
            com célula mínima (k-anonimato ≥ 5).
          </p>
        </section>
        <section>
          <h2 className="font-display text-lg font-semibold">3. Controlador e operador</h2>
          <p className="mt-2">
            Os papéis de controlador e operador (LGPD), bases legais, prazos de retenção e o canal
            do encarregado (DPO) serão formalizados antes de qualquer operação com dados reais.
          </p>
        </section>
        <section>
          <h2 className="font-display text-lg font-semibold">4. Direitos do titular</h2>
          <p className="mt-2">
            Acesso, correção, portabilidade e eliminação nos termos da LGPD. Solicitações:{" "}
            <a className="text-primary hover:underline" href="mailto:dpo@felicidadeparatodos.org">
              dpo@felicidadeparatodos.org
            </a>
            .
          </p>
        </section>
      </div>

      <div className="mt-10">
        <Link to="/" className="text-sm text-primary hover:underline">
          ← Voltar ao início
        </Link>
      </div>
    </main>
  );
}
