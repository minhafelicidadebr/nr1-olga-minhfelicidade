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
}) {
  const { data: org, error } = await supabase
    .from("organizations")
    .insert({
      name: opts.name,
      cnpj: opts.cnpj || null,
      sector: opts.sector || null,
      instrument: opts.instrument,
    })
    .select("id, invite_code")
    .single();
  if (error || !org) throw error ?? new Error("Falha ao criar organização.");

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Sessão ausente.");

  await supabase.from("profiles").update({ organization_id: org.id, persona: "sst" }).eq("id", user.id);
  await supabase
    .from("user_roles")
    .insert({ user_id: user.id, organization_id: org.id, role: "owner" });

  return org;
}

export async function joinOrgByCode(code: string, persona: "manager" | "collaborator", sector?: string) {
  const { data, error } = await supabase.rpc("join_org_by_invite_code", {
    _code: code,
    _persona: persona,
    _sector: sector ?? null,
  });
  if (error) {
    if (/invalid_code/.test(error.message)) throw new Error("Código de empresa inválido.");
    throw error;
  }
  return data as string;
}

export function translateAuthError(msg: string) {
  if (/invalid login credentials/i.test(msg)) return "Credenciais inválidas.";
  if (/already registered|user already/i.test(msg)) return "Este e-mail já possui conta. Faça login.";
  if (/weak password/i.test(msg)) return "Senha fraca. Use ao menos 8 caracteres.";
  return msg;
}
