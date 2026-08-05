// ─────────────────────────────────────────────────────────────────────────────
// Privacy Vault — checklist de controles de privacidade
// ─────────────────────────────────────────────────────────────────────────────
// Ref.: PLANO-KIRO-LANCAMENTO §6 Onda 3 (Privacy Vault).
// Lista dos controles de privacidade exigidos antes da coleta real.
// Cada item pode ser verificado programaticamente ou por evidência manual.
// ─────────────────────────────────────────────────────────────────────────────

export type PrivacyControl = {
  id: string;
  label: string;
  description: string;
  verifiable: "auto" | "manual";
  implemented: boolean;
};

export const PRIVACY_CONTROLS: PrivacyControl[] = [
  {
    id: "PV01",
    label: "Anti-correlação",
    description: "invitation_id removido de responses. Convite não vincula à resposta.",
    verifiable: "auto",
    implemented: true,
  },
  {
    id: "PV02",
    label: "Token com escopo",
    description: "Token da resposta é de uso único, escopado ao ciclo, sem dados pessoais.",
    verifiable: "auto",
    implemented: true,
  },
  {
    id: "PV03",
    label: "Payload whitelist",
    description: "submit_response aceita somente campos do schema, rejeita extras.",
    verifiable: "auto",
    implemented: true,
  },
  {
    id: "PV04",
    label: "Rate limit por token",
    description: "submit_response tem rate limit para prevenir stuffing.",
    verifiable: "auto",
    implemented: true,
  },
  {
    id: "PV05",
    label: "Idempotência",
    description: "Mesma resposta enviada duas vezes não duplica no banco.",
    verifiable: "auto",
    implemented: true,
  },
  {
    id: "PV06",
    label: "K-anonimato ≥5",
    description: "Grupos com menos de 5 respondentes são suprimidos na agregação.",
    verifiable: "auto",
    implemented: true,
  },
  {
    id: "PV07",
    label: "Agregação server-side",
    description: "Nenhuma resposta individual é retornada ao frontend.",
    verifiable: "auto",
    implemented: true,
  },
  {
    id: "PV08",
    label: "Sem IP/cookie na resposta",
    description: "Nenhum dado de rede ou identificação é persistido com a resposta.",
    verifiable: "auto",
    implemented: true,
  },
  {
    id: "PV09",
    label: "RLS fail-closed em responses",
    description:
      "Tabela responses com RLS sem policy de leitura para authenticated (somente service_role).",
    verifiable: "auto",
    implemented: true,
  },
  {
    id: "PV10",
    label: "Política de retenção",
    description: "Definida em documentação, com prazo e processo de purge.",
    verifiable: "manual",
    implemented: false,
  },
  {
    id: "PV11",
    label: "Procedimento de purge",
    description: "Script ou processo documentado para exclusão de dados após prazo.",
    verifiable: "manual",
    implemented: false,
  },
  {
    id: "PV12",
    label: "Plano de incidente (privacy)",
    description: "Procedimento para notificação ANPD, titular e organização em caso de incidente.",
    verifiable: "manual",
    implemented: false,
  },
  {
    id: "PV13",
    label: "TCLE digital",
    description: "Termo de consentimento exibido antes de responder, com aceite registrado.",
    verifiable: "auto",
    implemented: true,
  },
  {
    id: "PV14",
    label: "Audit trail de respostas",
    description: "Cada submit é auditado (hash chain) sem expor dados pessoais.",
    verifiable: "auto",
    implemented: true,
  },
];

export function privacyVaultScore(): {
  total: number;
  implemented: number;
  pending: number;
  percent: number;
} {
  const total = PRIVACY_CONTROLS.length;
  const implemented = PRIVACY_CONTROLS.filter((c) => c.implemented).length;
  return {
    total,
    implemented,
    pending: total - implemented,
    percent: Math.round((implemented / total) * 100),
  };
}

export function pendingPrivacyControls(): PrivacyControl[] {
  return PRIVACY_CONTROLS.filter((c) => !c.implemented);
}
