// Shared signup helpers for the three persona flows.
import { supabase } from "@/integrations/supabase/client";

export type Persona = "sst" | "manager" | "collaborator";

export async function signUpUser(opts: {
  email: string;
  password: string;
  fullName: string;
  persona: Persona;
  sector?: string;
}) {
  const redirectTo = `${window.location.origin}/dashboard`;
  const { data, error } = await supabase.auth.signUp({
    email: opts.email,
    password: opts.password,
    options: {
      emailRedirectTo: redirectTo,
      data: {
        full_name: opts.fullName,
        persona: opts.persona,
        sector: opts.sector ?? null,
      },
    },
  });
  if (error) throw error;
  return data;
}

export async function setPersonaProfile(persona: Persona, sector?: string) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  await supabase
    .from("profiles")
    .update({ persona, sector: sector ?? null })
    .eq("id", user.id);
}

export async function createOrgForSST(opts: {
  name: string;
  cnpj?: string;
  sector?: string;
  instrument: "copsoq_short" | "copsoq_medium" | "copsoq_long" | "copsoq_iii_brasil";
  headcount?: number;
  sectors?: string[];
}) {
  const { data, error } = await supabase.rpc("create_sst_organization", {
    _name: opts.name,
    _cnpj: opts.cnpj || undefined,
    _sector: opts.sector || undefined,
    _instrument: opts.instrument,
    _headcount: opts.headcount ?? undefined,
    _sectors: opts.sectors?.length ? opts.sectors : undefined,
  });
  const org = data?.[0];
  if (error || !org) throw error ?? new Error("Falha ao criar empresa.");
  return org;
}

export async function joinOrgByCode(
  code: string,
  persona: "manager" | "collaborator",
  sector?: string,
) {
  const { data, error } = await supabase.rpc("join_org_by_invite_code", {
    _code: code,
    _persona: persona,
    _sector: sector ?? "",
  });
  if (error) {
    if (/invalid_code/.test(error.message)) throw new Error("Código de empresa inválido.");
    throw error;
  }
  return data as string;
}

const PENDING_KEY = "felicidade_pending_provision";

export type PendingProvision =
  | {
      kind: "org";
      name: string;
      cnpj?: string;
      sector?: string;
      instrument: "copsoq_short" | "copsoq_medium" | "copsoq_long" | "copsoq_iii_brasil";
      headcount?: number;
      sectors?: string[];
    }
  | { kind: "join"; code: string; persona: "manager" | "collaborator"; sector?: string };

export function setPendingProvision(p: PendingProvision) {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify(p));
  } catch {
    /* noop */
  }
}
export function readPendingProvision(): PendingProvision | null {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    return raw ? (JSON.parse(raw) as PendingProvision) : null;
  } catch {
    return null;
  }
}
export function clearPendingProvision() {
  try {
    localStorage.removeItem(PENDING_KEY);
  } catch {
    /* noop */
  }
}

export async function provisionPendingIfAny(): Promise<{ created: boolean; inviteCode?: string }> {
  const pending = readPendingProvision();
  if (!pending) return { created: false };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { created: false };
  const { data: profile } = await supabase
    .from("profiles")
    .select("organization_id")
    .eq("id", user.id)
    .maybeSingle();
  if (profile?.organization_id) {
    clearPendingProvision();
    return { created: false };
  }

  try {
    if (pending.kind === "org") {
      const org = await createOrgForSST({
        name: pending.name,
        cnpj: pending.cnpj,
        sector: pending.sector,
        instrument: pending.instrument,
        headcount: pending.headcount,
        sectors: pending.sectors,
      });
      clearPendingProvision();
      return { created: true, inviteCode: org.invite_code ?? undefined };
    } else {
      await joinOrgByCode(pending.code, pending.persona, pending.sector);
      clearPendingProvision();
      return { created: true };
    }
  } catch {
    return { created: false };
  }
}

export function translateAuthError(msg: string) {
  if (/invalid login credentials/i.test(msg)) return "Credenciais inválidas.";
  if (/already registered|user already/i.test(msg))
    return "Este e-mail já possui conta. Faça login.";
  if (/weak password/i.test(msg)) return "Senha fraca. Use ao menos 8 caracteres.";
  if (/row-level security|42501/i.test(msg))
    return "Não foi possível criar a empresa por regra de segurança. Tente novamente.";
  if (/organization_name_required/i.test(msg)) return "Informe o nome da empresa.";
  if (/auth_required|Sessão ausente/i.test(msg))
    return "Sua sessão não foi confirmada. Faça login e tente novamente.";
  if (/email not confirmed/i.test(msg)) return "Confirme seu e-mail antes de entrar.";
  if (/invalid.*email|email.*invalid|unable to validate email/i.test(msg))
    return "E-mail inválido. Verifique o endereço digitado.";
  if (/password.*(at least|characters|short)|should be at least/i.test(msg))
    return "A senha deve ter no mínimo 8 caracteres.";
  if (/pwned|leaked|compromised|known to be weak/i.test(msg))
    return "Esta senha aparece em vazamentos conhecidos. Escolha outra.";
  if (/rate limit|too many|security purposes/i.test(msg))
    return "Muitas tentativas. Aguarde alguns instantes e tente novamente.";
  if (/signups? not allowed|signup.*disabled/i.test(msg)) return "Cadastros estão temporariamente desativados.";
  if (/failed to fetch|network/i.test(msg)) return "Falha de conexão. Verifique sua internet.";
  if (/user not found/i.test(msg)) return "Usuário não encontrado.";
  if (/[a-z]/i.test(msg) && !/[ãçéêíóõúâ]/i.test(msg))
    return "Não foi possível concluir. Verifique os dados e tente novamente.";
  return msg;
}
