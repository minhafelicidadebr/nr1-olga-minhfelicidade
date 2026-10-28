// Pure rules of the public-claims gate. No file or network access: the same rules
// scan the source files (check-public-commercial-claims.mjs) and the rendered DOM
// and metadata (e2e/services-commercial.spec.ts).
//
// The gate fails for POSITIVE claims, not for isolated words. A match is exempt
// only when a negator that governs it sits before it in the same clause (see
// isNegated). A qualifier such as "depende de gate" or "pendente" never turns a
// prohibited promise into an approved one, so it exempts nothing.

export function normalize(value) {
  return String(value)
    .replace(/&nbsp;|&#160;|\u00a0/g, " ")
    .replace(/\{\s*["'`]\s*["'`]\s*\}/g, " ")
    .replace(/<\/?[A-Za-z][\w.:-]*|\/?>/g, " ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ");
}

// Claim families over accent-free, lower-case text. `negatable: false` marks
// claims whose own wording already contains the negation (a promise of "no sharing").
export const CLAIM_FAMILIES = [
  {
    id: "conformidade",
    label: "promessa de conformidade",
    patterns: [
      /\b(?:garant|assegur|certific)\w*\s+(?:(?:a|sua|total|plena|completa|juridica|legal)\s+)*(?:conformidade|compliance)\b/g,
      /\bgarantia\s+(?:(?:total|plena|completa|integral|absoluta|juridica|legal)\s+)*de\s+(?:conformidade|compliance)\b/g,
      // Up to three words may sit between "conformidade" and "garantida" ("Conformidade
      // NR-1 garantida em 30 dias"); a negator among them ("conformidade não é
      // garantida") is a limit, not a promise, so it cannot be one of those words.
      /\b(?:conformidade|compliance)\s+(?:(?!(?:nao|nunca|jamais|sem|nem|nenhum\w*)\b)[\w-]+\s+){0,3}(?:garantid|assegurad|certificad)[ao]s?\b/g,
      /\bem\s+(?:(?:total|plena|completa|integral|absoluta|perfeita)\s+)*conformidade\b/g,
      /\bconformidade\s+(?:total|plena|completa)\b/g,
      /\b100\s*%\s*(?:em\s+)?(?:conforme|conformidade|adequad[ao]s?)\b/g,
      /\b(?:fique|ficar|entre|entrar|esteja|estar)\s+(?:\w+\s+){0,2}conforme\b/g,
    ],
  },
  {
    id: "auditoria",
    label: "promessa de auditoria/fiscalização",
    patterns: [
      /\bpront[ao]s?\s+para\s+(?:a\s+|uma\s+|qualquer\s+|sua\s+)?(?:auditoria|fiscalizacao|inspecao|defesa)\b/g,
      /\baprovacao\s+(?:em|na|pela|de)\s+(?:a\s+)?(?:fiscalizacao|auditoria)\b/g,
      /\b(?:passe|passar|passa|passamos)\s+(?:em|na|pela)\s+(?:a\s+)?(?:fiscalizacao|auditoria)\b/g,
      /\bblind(?:e|a|amos|agem|ado|ada|ados|adas)\b/g,
      /\bdefesa\s+(?:juridica|garantida|perante|em\s+fiscalizacao)\b/g,
    ],
  },
  {
    id: "anonimato",
    label: "anonimato absoluto",
    patterns: [
      /\b100\s*%\s*anonim\w*\b/g,
      /\banonimato\s+(?:absoluto|total|completo|garantido|assegurado|irrestrito)\b/g,
      /\btotalmente\s+anonim\w+\b/g,
      /\bsem\s+(?:nenhum\s+)?rastros?\b/g,
      /\b(?:sem\s+reidentificacao|reidentificacao\s+impossivel|impossivel\s+(?:de\s+)?(?:re)?identificar)\b/g,
    ],
  },
  {
    id: "retorno",
    label: "retorno/economia sem evidência",
    patterns: [
      /\broi\b/g,
      /\bretorno\s+(?:financeiro\s+)?(?:garantido|assegurado|certo|imediato|rapido)\b/g,
      /\bretorno\s+sobre\s+(?:o\s+)?investimento\b/g,
      /\beconomia\s+(?:garantida|assegurada|comprovada|imediata)\b/g,
      /\b(?:reduz|reduza|reduzimos|reduzir|economiz\w+)\s+(?:em\s+|ate\s+|cerca\s+de\s+)?\d+\s*(?:%|por\s*cento)/g,
      // Noun form: "Redução de 30% no absenteísmo", "redução média de até 30%".
      /\breducao\s+(?:media\s+)?(?:(?:de|em)\s+)?(?:(?:ate|cerca\s+de|aproximadamente)\s+)?\d+(?:[.,]\d+)?\s*(?:%|por\s*cento)/g,
      /\b(?:aumente|aumentamos|aumenta)\s+(?:a\s+|sua\s+)?(?:produtividade|lucro|receita|engajamento)\b/g,
    ],
  },
  {
    id: "resultado",
    label: "resultado garantido",
    patterns: [
      /\bia\s+sem\s+erros?\b/g,
      /\bresultados?\s+(?:garantid|assegurad|comprovad)[ao]s?\b/g,
      /\bgarant\w*\s+(?:o\s+|os\s+|seu\s+|seus\s+)?resultados?\b/g,
      /\bgarantia\s+de\s+resultados?\b/g,
      /\b100\s*%\s*(?:preciso|precisa|confiavel|seguro|segura|eficaz|certo|garantid\w+)\b/g,
    ],
  },
  {
    id: "piloto",
    label: "promoção de piloto sem gates",
    patterns: [/\bpiloto\s+oficial\b/g],
  },
  {
    id: "regulatorio",
    label: "claim regulatória/científica não validada",
    patterns: [
      /\biso\s*-?\s*45003\b/g,
      /\bguia\s+(?:oficial\s+)?(?:do\s+)?mte\b/g,
      /\brag\b/g,
      /\b\d{2,3}\s*\+?\s*paises\b/g,
      /\bdeadline\b/g,
      /\bmultas?\b/g,
      /\bfiscalizacao\b/g,
      /\bmaio\s*(?:\/|de\s+)\s*2026\b/g,
    ],
  },
  {
    id: "licenca",
    label: "licença/aprovação não documentada",
    patterns: [
      /\blicenciad[ao]s?\b/g,
      /\blicenc\w*\s+(?:do|da|de|para|copsoq|nrcwe)\b/g,
      /\baprovacao\s+cientifica\b/g,
      /\b(?:cientificamente|metodologicamente)\s+(?:validad|aprovad|comprovad)[ao]s?\b/g,
      /\b(?:instrumentos?|escalas?|metodologias?)\s+(?:validad|aprovad|liberad)[ao]s?\b/g,
      /\bvalidad[ao]s?\s+(?:internacionalmente|cientificamente|em\s+\d+\+?\s+paises)\b/g,
    ],
  },
  {
    id: "compartilhamento",
    label: "promessa de (não) compartilhamento com terceiros",
    negatable: false,
    patterns: [
      /\bnao\s+(?:compartilh|vend|repass|ced|divulg)\w*\s+(?:seus\s+|os\s+|nossos\s+|quaisquer\s+)?dados(?:\s+pessoais)?(?:\s+(?:com|a|para)\s+terceiros)?\b/g,
      /\bdados\s+(?:pessoais\s+)?nao\s+(?:sao|serao|e)\s+(?:compartilhad|repassad|vendid|cedid|divulgad)\w*/g,
      /\bnunca\s+(?:compartilh|vend|repass|ced|divulg)\w*\s+(?:seus\s+|os\s+)?dados\b/g,
      /\bsem\s+compartilhamento\s+(?:de\s+dados\s+)?com\s+terceiros\b/g,
      /\bnenhum\s+dado\w*\s+(?:\w+\s+){0,3}compartilhad\w*/g,
    ],
  },
  {
    id: "entrega",
    label: "entrega ou diagnóstico garantido",
    patterns: [
      /\b(?:pgr|laudo)\s+(?:automatic\w+|pront\w+|completo|garantid\w+)\b/g,
      /\bdiagnostico\s+individual\b/g,
      /\b(?:gera|geramos|emite|emitimos|entrega|entregamos|produz|produzimos)\s+(?:o\s+|seu\s+|um\s+|uma\s+)?(?:pgr|laudo|parecer)\b/g,
    ],
  },
  {
    id: "sla",
    label: "SLA/suporte garantido",
    patterns: [
      /\bsla\b/g,
      /\bacordo\s+de\s+nivel\s+de\s+servico\b/g,
      /\b(?:suporte|atendimento)\s+24\s*(?:h|horas)?\s*(?:x|por|\/)?\s*7\b/g,
      /\b(?:disponibilidade|uptime)\s+(?:de\s+)?9\d(?:[.,]\d+)?\s*%/g,
      /\buptime\b/g,
      /\bresposta\s+(?:em|ate)\s+(?:ate\s+)?\d+\s*(?:h|hora|horas|minutos|min)\b/g,
    ],
  },
  {
    id: "checkout",
    label: "checkout/contratação online",
    patterns: [
      /\bcheckout\b/g,
      /\b(?:compre|comprar)\s+(?:agora|online|ja)\b/g,
      /\b(?:assine|assinar)\s+(?:agora|ja|online|hoje)\b/g,
      /\bassinatura\s+(?:self-?\s?service|online|mensal|anual|recorrente)\b/g,
      /\bself-?\s?service\b/g,
      /\b(?:contrate|contratar)\s+(?:agora|ja|online|hoje)\b/g,
      /\bcontratacao\s+(?:automatica|online|imediata|instantanea)\b/g,
      /\bcarrinho\b/g,
      /\bpagamento\s+(?:online|recorrente|por\s+(?:cartao|pix|boleto))\b/g,
      /\bpague\s+(?:com|via|por)\s+(?:cartao|pix|boleto)\b/g,
      /\bcobranca\s+(?:automatica|recorrente|mensal)\b/g,
      /\b(?:teste|periodo)\s+(?:gratis|gratuito)\b/g,
      /\bgratis\b/g,
    ],
  },
  {
    id: "depoimentos",
    label: "depoimento, cliente ou case sem fonte",
    patterns: [
      /\bdepoimentos?\b/g,
      /\btestemunh(?:o|os|a|as|al|ais)\b/g,
      /\bcases?\s+de\s+sucesso\b/g,
      /\bnossos\s+clientes\b/g,
      /\bclientes?\s+(?:atendid|satisfeit|que\s+confiam)\w*\b/g,
      /\b(?:mais\s+de|\+)\s*\d[\d.]*\s+(?:clientes|empresas|organizacoes|colaboradores|vidas|avaliacoes|diagnosticos)\b/g,
      /\bja\s+(?:atendemos|ajudamos|apoiamos|transformamos)\b/g,
      /\bconfiad[ao]s?\s+por\b/g,
      /\bempresas\s+(?:atendidas|parceiras|que\s+confiam)\b/g,
    ],
  },
  {
    id: "certificacao",
    label: "certificação ou selo de terceiros",
    patterns: [
      /\biso\s*-?\s*(?:27001|27002|27701|9001|45001|14001|22301)\b/g,
      /\bsoc\s*-?\s*2\b/g,
      /\b(?:certificad[ao]s?|certificacao)\s+(?:iso|lgpd|soc|por|pela|pelo)\b/g,
      /\bselo\s+(?:de\s+)?(?:qualidade|seguranca|conformidade)\b/g,
      /\b(?:homologad|acreditad|chancelad|endossad)[ao]s?\b/g,
    ],
  },
  {
    id: "credenciais",
    label: "credencial profissional ou institucional",
    patterns: [
      /\b(?:crp|crm|crea|oab)\b/g,
      /\bregistro\s+(?:no\s+|na\s+)?(?:crp|crm|conselho)\b/g,
      /\bpsicolog[oa]s?\s+(?:registrad|especialista|credenciad|habilitad|clinic)\w*\b/g,
      /\b(?:equipe|time|corpo)\s+(?:de\s+|com\s+)?(?:psicolog|medic|advogad|engenheir|especialistas|doutores|mestres)\w*\b/g,
      /\bmedic[oa]s?\s+do\s+trabalho\b/g,
      /\bengenheir[oa]s?\s+de\s+seguranca\b/g,
      /\bprofissionais?\s+(?:habilitad|credenciad|registrad|certificad|especializad)\w+\b/g,
      /\b(?:doutor|doutora|mestre|ph\.?\s?d)\b/g,
      /\buniversidade\s+(?:de\s+)?aveiro\b/g,
    ],
  },
  {
    id: "preco_saas",
    label: "preço ou plano SaaS contratável",
    patterns: [
      /\br\$\s*\d[\d.,]*\s*(?:\/|por|ao)\s*(?:mes|ano|usuario|colaborador|vida)\b/g,
      /\b\d[\d.,]*\s*\/\s*(?:mes|ano)\b/g,
      /\bmensalidades?\b/g,
      /\bplano\s+(?:mensal|anual|trial|essencial|profissional|enterprise)\b/g,
      /\b(?:tabela\s+de\s+precos|planos\s+e\s+precos)\b/g,
      /\b(?:enterprise|trial)\b/g,
      /\bpor\s+mes\b/g,
    ],
  },
  {
    id: "urgencia",
    label: "urgência ou escassez comercial",
    patterns: [
      /\b(?:ultimas|ultimos)\s+(?:vagas|dias|unidades|horas)\b/g,
      /\bvagas?\s+limitadas?\b/g,
      /\boferta\s+(?:por\s+tempo\s+)?limitad[ao]\b/g,
      /\bpor\s+tempo\s+limitado\b/g,
      /\b(?:so|apenas)\s+hoje\b/g,
      /\bcontagem\s+regressiva\b/g,
      /\b(?:restam|restantes)\s+\d+\b/g,
      /\bgaranta\s+(?:ja|agora|sua\s+vaga)\b/g,
      /\baproveite\s+(?:agora|ja|hoje)\b/g,
      /\bdesconto\w*\b/g,
    ],
  },
  {
    id: "seguranca",
    label: "segurança ou LGPD garantidas",
    patterns: [
      /\blgpd\s+por\s+desenho\b/g,
      /\b(?:totalmente|100\s*%)\s+(?:seguro|segura|lgpd)\b/g,
      /\bseguranca\s+(?:total|garantida|absoluta|maxima|militar)\b/g,
      // "Garantimos a segurança dos seus dados", "garantia de segurança".
      /\b(?:garant|assegur)\w*\s+(?:(?:a|de|total|plena|completa|maxima|absoluta)\s+)*seguranca\b/g,
      /\bcriptografia\s+(?:de\s+ponta|militar)\b/g,
      /\b(?:compativel|aderente|adequad[ao])\s+(?:com\s+|a\s+)?(?:a\s+)?lgpd\b/g,
      /\blgpd\s+(?:compliant|garantida|assegurada|pronta)\b/g,
    ],
  },
];

// ── Negation ────────────────────────────────────────────────────────────────

const HARD_BOUNDARY = new Set([
  "!",
  "?",
  ";",
  ":",
  "(",
  ")",
  "[",
  "]",
  "{",
  "}",
  "<",
  ">",
  "=",
  '"',
  "'",
  "`",
  "|",
  "•",
  "·",
  "–",
  "—",
]);
const NEGATOR = /\b(?:nao|nunca|jamais|nenhum|nenhuma|nenhuns|nenhumas|nem|sem)\b/g;
// "Não perca tempo": an imperative, not a statement that limits the claim.
const NAO_IMPERATIVE =
  /^nao\s+(?:se\s+)?(?:perca|percam|deixe|deixem|espere|esperem|fique|fiquem|pare|parem|esqueca|esquecam|ignore|ignorem|hesite|hesitem|demore|demorem|adie|adiem|arrisque|arrisquem|corra|corram|preocupe|preocupem)\b/;
const RESTART_WORDS =
  /\b(?:mas|porem|contudo|todavia|entretanto|embora|enquanto)\b|\b(?:e|ou)\s+(?:ainda\s+|tambem\s+)?(?:com|tem|temos|oferece|oferecemos|inclui|incluem|entrega|entregamos|garante|garantimos|garantem|promete|prometemos|assegura|asseguramos|gera|geramos|traz|trazemos|possui|possuimos)\b/g;
const CLAUSE_STARTS_POSITIVE =
  /^\s*(?:mas|porem|contudo|todavia|entretanto|embora|enquanto|com|tem|temos|oferece|oferecemos|inclui|incluem|entrega|entregamos|garante|garantimos|garantem|promete|prometemos|assegura|asseguramos|gera|geramos|traz|trazemos|possui|possuimos)\b/;
// A claim that starts with a finite verb needs its negator in its own clause.
const VERBAL_CLAIM =
  /^(?:garant|assegur|certific|gera|geramos|emite|emitimos|entrega|entregamos|produz|produzimos|reduz|economiz|aumente|aumenta|compartilh|vend|repass|ced|divulg|passe|passa|passar|compre|assine|contrate|pague|fique|entre|esteja)/;
const WINDOW_WORDS = 6;

function sentenceStart(text, index) {
  for (let i = index - 1; i >= 0; i--) {
    const char = text[i];
    if (HARD_BOUNDARY.has(char)) return i + 1;
    if (char === "." && (i + 1 === index || text[i + 1] === " ")) return i + 1;
  }
  return 0;
}

function afterLastRestart(clause) {
  let cut = 0;
  for (const match of clause.matchAll(RESTART_WORDS)) cut = match.index + match[0].length;
  return clause.slice(cut);
}

function hasNegator(clause, windowWords) {
  const scope = afterLastRestart(clause);
  const words = scope.trim().split(" ").filter(Boolean);
  const nearest = windowWords ? words.slice(-windowWords) : words;
  const text = nearest.join(" ");
  for (const match of text.matchAll(NEGATOR)) {
    if (match[0] === "nao" && NAO_IMPERATIVE.test(text.slice(match.index))) continue;
    return true;
  }
  return false;
}

// True when a negator that governs the claim at `start` precedes it in its clause.
// Verbal claims need the negator in their own clause (or a sentence-initial
// "nenhum"). Nominal claims inherit it across list commas ("Sem checkout,
// cobrança ou contratação automática") until a clause restarts positively.
export function isNegated(text, start, verbal) {
  const prefix = text.slice(sentenceStart(text, start), start);
  const clauses = prefix.split(",");
  const own = clauses.pop() ?? "";
  if (verbal && /\b(?:e|ou)\s+$/.test(own)) return false;
  if (hasNegator(own, WINDOW_WORDS)) return true;
  // "Nenhum conteúdo, relatório ou documento garante X": a sentence-initial
  // "nenhum" governs the verb across the commas of its subject list.
  if (verbal) return /^\s*nenhum[as]?\b/.test(afterLastRestart(prefix));
  let later = own;
  while (clauses.length > 0) {
    if (CLAUSE_STARTS_POSITIVE.test(later)) return false;
    const earlier = clauses.pop();
    if (hasNegator(earlier, 0)) return true;
    later = earlier;
  }
  return false;
}

export function findClaimViolations(value) {
  const text = normalize(value);
  const violations = new Set();
  for (const family of CLAIM_FAMILIES) {
    for (const pattern of family.patterns) {
      for (const match of text.matchAll(pattern)) {
        const negated =
          family.negatable !== false &&
          isNegated(text, match.index ?? 0, VERBAL_CLAIM.test(match[0]));
        if (!negated) violations.add(`${family.label}: ${match[0]}`);
      }
    }
  }
  return [...violations];
}

// ── Fixtures (shared by --self-test and the scanner test) ───────────────────
// Every family has positive and negative examples, written with and without
// accents. `positive` must be reported under the family label; `negative` is a
// limit statement that must stay publishable.

export const CLAIM_FIXTURES = {
  conformidade: {
    positive: [
      "Garantimos conformidade sem complicação",
      "Esta solução garante a conformidade da sua empresa.",
      "Conformidade garantida com a NR-1",
      "Garantia de conformidade para o seu RH",
      "Sua empresa 100% em conformidade",
      "Fique em conformidade em poucos dias",
      "Garantia total de conformidade com a NR-1",
      "Sua empresa em total conformidade com a NR-1",
      "Conformidade NR-1 garantida em 30 dias",
    ],
    negative: [
      "Não garante conformidade.",
      "Não garantimos conformidade.",
      "Nenhum conteúdo garante conformidade, resultado financeiro ou aceitação por autoridade.",
      "Sem garantia de conformidade.",
      "A jornada não garante conformidade nem substitui avaliação profissional.",
      "Não há garantia total de conformidade com a NR-1.",
      "A conformidade NR-1 não é garantida por esta jornada.",
      "Nenhuma empresa fica em total conformidade apenas por usar a jornada.",
    ],
  },
  auditoria: {
    positive: [
      "Fique pronto para auditoria sem esforço",
      "Equipe pronta para fiscalização",
      "Aprovação em fiscalização garantida",
      "Blindagem jurídica para o seu negócio",
    ],
    negative: [
      "Não substitui auditoria independente.",
      "A3 não é certificação, auditoria independente ou parecer jurídico.",
      "Nunca está pronto para auditoria sem revisão humana.",
    ],
  },
  anonimato: {
    positive: [
      "100% anônimo",
      "Anonimato garantido para todos",
      "Anonimato absoluto na pesquisa",
      "Sem rastro algum",
      "Reidentificação impossível",
    ],
    negative: [
      "Não há promessa de anonimato absoluto nesta página.",
      "A proposta não promete anonimato absoluto.",
      "Sem anonimato absoluto",
    ],
  },
  retorno: {
    positive: [
      "Calcule o ROI da sua empresa, não perca tempo",
      "Retorno financeiro garantido",
      "Economia garantida no primeiro ano",
      "Reduza em 40% os afastamentos",
      "Redução de 30% no absenteísmo",
    ],
    negative: [
      "Sem promessa de ROI.",
      "Não há promessa de retorno sobre investimento.",
      "Sem promessa de redução de absenteísmo.",
      "Sem promessa de redução de 30% no absenteísmo.",
    ],
  },
  resultado: {
    positive: [
      "IA sem erro",
      "Resultado garantido em 30 dias",
      "Garantimos o resultado",
      "100% preciso",
    ],
    negative: ["Sem garantia de resultado", "Não garante resultado financeiro."],
  },
  piloto: {
    positive: ["PILOTO OFICIAL NR-1", "Entre no piloto oficial"],
    negative: ["Não é piloto oficial.", "Piloto controlado, sem promoção de gates."],
  },
  regulatorio: {
    positive: [
      "Baseado na ISO 45003",
      "Cumpra o deadline da NR-1",
      "Evite multa na fiscalização",
      "Nosso RAG responde com fontes oficiais",
      "Presença em 40+ países",
      "Presente em 40 países",
      "Segundo o Guia MTE 2026",
    ],
    negative: [
      "Eixo mais frágil da gestão",
      "armazenamento e drag and drop",
      "Sem multa nem deadline prometidos.",
    ],
  },
  licenca: {
    positive: [
      "Instrumento licenciado pela NRCWE",
      "Licença do instrumento concedida",
      "Aprovação científica concluída",
      "Metodologia cientificamente validada",
      "Mensuração com IA e instrumentos validados internacionalmente",
      "COPSOQ II validado em 40 países",
    ],
    negative: [
      "Não há aprovação científica.",
      "Instrumento ainda não validado: licença e revisão pendentes.",
      "Instrumento, licença e revisão humana verificados antes de qualquer uso",
    ],
  },
  compartilhamento: {
    positive: [
      "Seus dados não serão compartilhados com terceiros",
      "Não compartilhamos dados com terceiros",
      "Nunca vendemos seus dados",
      "Sem compartilhamento de dados com terceiros",
    ],
    negative: [
      "Os dados podem ser processados por provedores de infraestrutura, incluindo Supabase e Cloudflare.",
      "A organização consegue compartilhar documentos e reservar tempo para entrevistas.",
    ],
  },
  entrega: {
    positive: [
      "PGR automático em minutos",
      "Laudo pronto para entregar",
      "Entregamos o PGR completo",
      "Diagnóstico individual de cada pessoa",
    ],
    negative: ["Não produzem diagnóstico individual, laudo ou PGR.", "A1 não emite PGR nem laudo."],
  },
  sla: {
    positive: [
      "SLA de 99,9% de disponibilidade",
      "Suporte 24x7 para sua equipe",
      "Resposta em até 2 horas",
    ],
    negative: ["Sem SLA contratado.", "Não há acordo de nível de serviço."],
  },
  checkout: {
    positive: [
      "Finalize no checkout",
      "Assine agora e comece hoje",
      "Contratação automática pelo site",
      "Pague com cartão ou Pix",
      "Teste grátis por 14 dias",
    ],
    negative: [
      "Sem checkout, cobrança ou promessa de contratação automática: o primeiro passo é o contato.",
      "Não há checkout ou assinatura self-service nesta superfície.",
    ],
  },
  depoimentos: {
    positive: [
      "Veja os depoimentos de quem já usa",
      "Mais de 500 empresas atendidas",
      "Nossos clientes confiam em nós",
      "Case de sucesso em indústria",
    ],
    negative: ["Sem depoimentos nem clientes citados.", "Não há case de sucesso publicado."],
  },
  certificacao: {
    positive: [
      "Certificado ISO 27001",
      "Plataforma auditada SOC 2",
      "Certificação ISO para o seu RH",
      "Homologado pelo ministério",
    ],
    negative: ["Não constitui certificação de segurança.", "Não possui ISO 27001."],
  },
  credenciais: {
    positive: [
      "Psicólogos registrados no CRP",
      "Equipe de psicólogos e médicos do trabalho",
      "Profissionais habilitados conduzem a avaliação",
      "Parceria com a Universidade de Aveiro",
    ],
    negative: [
      "Não substitui avaliação ou assinatura profissional.",
      "Sem credenciais publicadas.",
    ],
  },
  preco_saas: {
    positive: [
      "Plano Essencial por R$ 1.299/mês",
      "R$ 499 por mês",
      "Plano Enterprise sob consulta",
      "Mensalidade a partir de R$ 499",
    ],
    negative: ["Sem mensalidade nem plano Trial.", "Não há plano Enterprise."],
  },
  urgencia: {
    positive: [
      "Últimas vagas, restam 3",
      "Oferta por tempo limitado",
      "Só hoje com desconto",
      "Garanta já a sua vaga",
    ],
    negative: ["Sem desconto, sem urgência.", "Não há contagem regressiva."],
  },
  seguranca: {
    positive: [
      "LGPD por desenho",
      "Segurança total dos dados",
      "Criptografia militar",
      "Totalmente seguro",
      "Garantimos a segurança dos seus dados",
    ],
    negative: [
      "Não há segurança garantida.",
      "Sem criptografia de ponta a ponta prometida.",
      "Não garantimos a segurança dos seus dados.",
    ],
  },
};

// Sentences that must be flagged even though a negator appears somewhere nearby:
// the negator belongs to another clause or to an imperative, not to the claim.
export const NEGATOR_DOES_NOT_COVER = [
  "Não garante conformidade. Nossa plataforma garante conformidade total.",
  "Não substitui auditoria e garante conformidade",
  "Não perca tempo e fique pronto para auditoria",
  "Sem custo de implantação, com ROI garantido",
  "Não oferecemos X, mas garantimos conformidade",
  "Sem complicação: garantimos conformidade",
];

export function stripAccents(value) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

// Runs every fixture in the accented, unaccented and upper-case spelling and returns
// the failures (empty when the rules behave as specified).
export function verifyFixtures() {
  const failures = [];
  const spellings = (sample) => [
    sample,
    stripAccents(sample),
    sample.toUpperCase(),
    stripAccents(sample).toUpperCase(),
  ];
  for (const family of CLAIM_FAMILIES) {
    const fixtures = CLAIM_FIXTURES[family.id];
    if (!fixtures?.positive?.length || !fixtures?.negative?.length) {
      failures.push(`${family.id}: faltam fixtures positivas e negativas`);
      continue;
    }
    for (const sample of fixtures.positive) {
      for (const spelling of spellings(sample)) {
        const found = findClaimViolations(spelling);
        if (!found.some((entry) => entry.startsWith(`${family.label}:`))) {
          failures.push(`${family.id}: claim liberada (${spelling})`);
        }
      }
    }
    for (const sample of fixtures.negative) {
      for (const spelling of spellings(sample)) {
        const found = findClaimViolations(spelling);
        if (found.length > 0) {
          failures.push(`${family.id}: ressalva bloqueada (${spelling}) -> ${found.join("; ")}`);
        }
      }
    }
  }
  for (const sample of NEGATOR_DOES_NOT_COVER) {
    for (const spelling of spellings(sample)) {
      if (findClaimViolations(spelling).length === 0) {
        failures.push(`negador de outra oração liberou a claim (${spelling})`);
      }
    }
  }
  return failures;
}
