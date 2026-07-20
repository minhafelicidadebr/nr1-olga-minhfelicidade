// Catálogo de Controles Implantados — metadados de categoria + ícones para UI.
// O conteúdo (key, title, dimensões) vive em public.control_catalog no banco.

export const CONTROL_CATEGORIES = [
  {
    key: "governanca",
    label: "Governança",
    hint: "Políticas e instâncias formais",
    tone: "primary" as const,
  },
  {
    key: "comunicacao",
    label: "Comunicação",
    hint: "Diálogo e escuta organizacional",
    tone: "info" as const,
  },
  { key: "saude", label: "Saúde", hint: "Cuidado clínico e prevenção", tone: "success" as const },
  {
    key: "lideranca",
    label: "Liderança",
    hint: "Capacitação e avaliação de gestores",
    tone: "warning" as const,
  },
  {
    key: "desenvolvimento",
    label: "Desenvolvimento",
    hint: "Carreira, aprendizagem, propósito",
    tone: "secondary" as const,
  },
  {
    key: "organizacao",
    label: "Organização",
    hint: "Jornada, processos e dimensionamento",
    tone: "muted" as const,
  },
] as const;

export type ControlCategoryKey = (typeof CONTROL_CATEGORIES)[number]["key"];

export type CatalogControl = {
  id: string;
  key: string;
  category: ControlCategoryKey;
  title: string;
  description: string | null;
  dimensions: string[];
  control_level: string;
  sort_order: number;
};

export type OrgControl = {
  id: string;
  control_key: string | null;
  custom_label: string | null;
  custom_dimensions: string[];
  notes: string | null;
  adopted_at: string;
};

export type Divergence = {
  control_label: string;
  category: string;
  dimension: string;
  cycle_id: string;
  cycle_name: string;
  mean_score: number;
  risk_level: number;
  severity_msg: string;
};
