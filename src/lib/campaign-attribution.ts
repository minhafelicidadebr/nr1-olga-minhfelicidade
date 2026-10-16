export type CampaignSearch = {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
};

type CampaignInput = string | URLSearchParams | Readonly<Record<string, unknown>>;

const CAMPAIGN_KEYS = ["utm_source", "utm_medium", "utm_campaign"] as const;
const MAX_VALUE_LENGTH = 64;

function sanitize(value: unknown): string | undefined {
  if (typeof value !== "string" || /[\r\n]/.test(value)) return undefined;
  const clean = value.trim();
  if (!clean || clean.length > MAX_VALUE_LENGTH || !/^[A-Za-z0-9_ .-]+$/.test(clean)) {
    return undefined;
  }
  return clean;
}

export function parseCampaignQuery(raw: CampaignInput): CampaignSearch {
  const result: CampaignSearch = {};

  if (typeof raw === "string" || raw instanceof URLSearchParams) {
    const params =
      typeof raw === "string" ? new URLSearchParams(raw.startsWith("?") ? raw.slice(1) : raw) : raw;
    for (const key of CAMPAIGN_KEYS) {
      const values = params.getAll(key);
      if (values.length !== 1) continue;
      const value = sanitize(values[0]);
      if (value) result[key] = value;
    }
    return result;
  }

  for (const key of CAMPAIGN_KEYS) {
    const value = raw[key];
    if (Array.isArray(value)) continue;
    const sanitized = sanitize(value);
    if (sanitized) result[key] = sanitized;
  }
  return result;
}

export function campaignQueryString(search: CampaignSearch): string {
  const params = new URLSearchParams();
  for (const key of CAMPAIGN_KEYS) {
    const value = search[key];
    if (value) params.set(key, value);
  }
  return params.toString();
}
