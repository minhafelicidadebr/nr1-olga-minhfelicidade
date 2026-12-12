import type { PilotRuntimeState } from "@/lib/pilot-runtime-state";

/** UI preflight only; authorization and transitions remain enforced by the database. */
export function canActivateRealCycle(state: PilotRuntimeState | undefined, confirmed: boolean) {
  return !!state && confirmed && state.runtime_state === "PILOT_READY" &&
    state.cycle_status === "open" && state.activation_status === "approved" &&
    state.retention_policy_present && state.instrument_status === "production_approved" &&
    state.usage_scope === "real_worker_approved" &&
    state.blocking_reasons.every((reason) => reason === "ACTIVATION_REQUIRED");
}

export function hasReviewEvidence(reference: string, confirmed: boolean) {
  return confirmed && reference.trim().length > 0;
}

export type GovernanceDraftInput = {
  organization: string;
  cnpj: string;
  cycle: string;
  contact: string;
  version: string;
  legalBasis: string;
  retention: string;
};
export type GovernanceDraftKind = "consent" | "privacy_notice" | "communication";

export function buildGovernanceDraft(kind: GovernanceDraftKind, input: GovernanceDraftInput): string {
  const field = (value: string, label: string) => value.trim() || `[PREENCHER: ${label}]`;
  const common = `MINUTA PARA REVISÃO — NÃO PUBLICADA\nEmpresa: ${field(input.organization, "razão social")}\nCNPJ: ${field(input.cnpj, "CNPJ")}\nCiclo: ${field(input.cycle, "nome do ciclo")}\nVersão: ${field(input.version, "versão")}\nCanal de privacidade: ${field(input.contact, "contato do encarregado")}\n`;
  const purpose = "Finalidade: apoiar a avaliação de fatores psicossociais relacionados ao trabalho e o planejamento de medidas preventivas. O questionário não é diagnóstico médico e seus resultados não equivalem automaticamente à classificação final de risco do GRO/PGR.";
  const protection = "Os resultados gerenciais devem ser apresentados de forma agregada, com supressão de grupos abaixo de cinco respostas. Esse limite reduz riscos de identificação, mas não garante anonimato absoluto. Não inclua nomes ou dados de saúde identificáveis em textos livres.";
  const governance = `Base legal a validar pelo encarregado/jurídico: ${field(input.legalBasis, "base legal aplicável, inclusive para dados sensíveis")}.\nPrazo e critérios de retenção a validar: ${field(input.retention, "prazo, finalidade e exceções de guarda")}. O aceite de participação não substitui a definição da base legal nem autoriza usos incompatíveis.`;
  const review = "Antes de publicar: revisar finalidade, categorias de dados, acesso autorizado, operadores e compartilhamentos, direitos dos titulares, retenção e canal de atendimento. Registrar a versão integral aprovada e sua referência na plataforma. Esta minuta não constitui parecer jurídico, certificação ou garantia de conformidade.";
  if (kind === "communication") return `${common}\nCOMUNICADO AOS TRABALHADORES\n\n${purpose}\n\nA participação é voluntária, sem punição pela recusa. Reserve tempo durante a jornada, conforme organização da empresa. A abertura e o encerramento serão informados pela equipe responsável; acesse apenas o link oficial do ciclo após a liberação.\n\n${protection}\n\nDúvidas e solicitações: utilize o canal acima. A empresa deverá realizar devolutiva agregada e comunicar o plano de melhorias.\n\n${review}`;
  if (kind === "consent") return `${common}\nTERMO DE PARTICIPAÇÃO E CONSENTIMENTO — MINUTA\n\n${purpose}\n\nA participação é voluntária. Você pode recusar ou interromper antes do envio, sem punição. Leia também o aviso de privacidade aprovado. Em respostas sem identificação direta, a localização e exclusão de uma resposta individual após o envio podem não ser possíveis; consulte o encarregado sobre os limites e direitos aplicáveis.\n\n${protection}\n\n${governance}\n\nDeclaração proposta: li as informações e compreendi a finalidade, os limites de confidencialidade e o caráter voluntário da participação.\n\n${review}`;
  return `${common}\nAVISO DE PRIVACIDADE — MINUTA\n\n${purpose}\n\nDados previstos: respostas ao instrumento, informações de setor/grupo e registros técnicos necessários à operação e segurança. Confirmar as categorias efetivamente utilizadas no ciclo antes da publicação.\n\n${protection}\n\n${governance}\n\nAcesso e compartilhamento: documentar quem atua como controlador e operador, quais pessoas autorizadas acessam cada categoria de dados e quais fornecedores participam do tratamento. Não declarar acesso ou exclusão automáticos sem verificação operacional.\n\nDireitos: utilize o canal de privacidade para solicitar informações, acesso, correção e demais direitos aplicáveis, observados a base legal, as obrigações de guarda e os limites de identificação das respostas.\n\n${review}`;
}
