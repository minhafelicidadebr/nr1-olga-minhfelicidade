// SRQ-20 — Self-Reporting Questionnaire (WHO/MNH/PSF/94.8, 1994)
// PT-BR validada por Mari & Williams (1986). 20 itens dicotômicos Sim/Não.
// Cutoff ≥ 7 itens "Sim" = suspeita de Transtorno Mental Comum (TMC).
// Item 17 = ideação suicida → fluxo de cuidado obrigatório.

export type SrqItem = {
  n: number; // 1..20
  text: string;
  sensitive?: boolean; // item 17
};

export const SRQ20_ITEMS: SrqItem[] = [
  { n: 1, text: "Tem dores de cabeça frequentes?" },
  { n: 2, text: "Tem falta de apetite?" },
  { n: 3, text: "Dorme mal?" },
  { n: 4, text: "Assusta-se com facilidade?" },
  { n: 5, text: "Tem tremores nas mãos?" },
  { n: 6, text: "Sente-se nervoso(a), tenso(a) ou preocupado(a)?" },
  { n: 7, text: "Tem má digestão?" },
  { n: 8, text: "Tem dificuldade de pensar com clareza?" },
  { n: 9, text: "Tem se sentido triste ultimamente?" },
  { n: 10, text: "Tem chorado mais do que de costume?" },
  { n: 11, text: "Encontra dificuldades para realizar com satisfação suas atividades diárias?" },
  { n: 12, text: "Tem dificuldades para tomar decisões?" },
  { n: 13, text: "Tem dificuldades no serviço (seu trabalho é penoso, causa sofrimento)?" },
  { n: 14, text: "É incapaz de desempenhar um papel útil em sua vida?" },
  { n: 15, text: "Tem perdido o interesse pelas coisas?" },
  { n: 16, text: "Você se sente uma pessoa inútil, sem préstimo?" },
  { n: 17, text: "Tem tido a ideia de acabar com a vida?", sensitive: true },
  { n: 18, text: "Sente-se cansado(a) o tempo todo?" },
  { n: 19, text: "Tem sensações desagradáveis no estômago?" },
  { n: 20, text: "Você se cansa com facilidade?" },
];

export const SRQ20_CITATION =
  "SRQ-20 — Self-Reporting Questionnaire (Harding et al., 1980; WHO/MNH/PSF/94.8, 1994). Versão brasileira validada por Mari & Williams (1986).";

// Crisis support channels shown when item 17 is "Sim".
export const CARE_CHANNELS = [
  {
    name: "CVV — Centro de Valorização da Vida",
    contact: "188 (ligação gratuita 24h) · cvv.org.br/chat",
    desc: "Apoio emocional anônimo.",
  },
  { name: "SAMU", contact: "192", desc: "Emergência médica 24h." },
  {
    name: "CAPS — Centro de Atenção Psicossocial",
    contact: "Procure o CAPS do seu município (SUS, gratuito)",
    desc: "Atendimento psicológico e psiquiátrico.",
  },
  {
    name: "SESMT / RH da empresa",
    contact: "Pelos canais internos da sua organização",
    desc: "Apoio confidencial no trabalho.",
  },
];

export type Srq20Answers = Record<string, 0 | 1>;

export function answersToScore(a: Srq20Answers) {
  let positive = 0;
  for (let i = 1; i <= 20; i++) if (a[`srq_${i}`] === 1) positive++;
  return { positive, suspected: positive >= 7 };
}
