-- ============================================================================
-- Onda 2E · 09 — PROFILE TENANT IMMUTABILITY (Security Hotfix)
-- ============================================================================
-- Prova que authenticated NÃO pode alterar organization_id nem id em
-- profiles, mesmo sendo o dono da linha (profile_update_self permite a
-- LINHA, mas a column-level GRANT restringe as COLUNAS).
--
-- Este teste DEVE FALHAR antes da migration 30 (que aplica o REVOKE + GRANT
-- column-level) e DEVE PASSAR depois.
-- ============================================================================
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(16);

-- ── Fixtures ────────────────────────────────────────────────────────────────
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-8000-0000000a1001', 'user-a@test.local'),
  ('00000000-0000-4000-8000-0000000b1001', 'user-b@test.local');

INSERT INTO public.organizations (id, name) VALUES
  ('00000000-0000-4000-8000-0000000a0001', 'Org A'),
  ('00000000-0000-4000-8000-0000000b0001', 'Org B');

-- Vincular profiles às orgs (trigger handle_new_user já criou a linha).
UPDATE public.profiles SET organization_id = '00000000-0000-4000-8000-0000000a0001'
  WHERE id = '00000000-0000-4000-8000-0000000a1001';
UPDATE public.profiles SET organization_id = '00000000-0000-4000-8000-0000000b0001'
  WHERE id = '00000000-0000-4000-8000-0000000b1001';

-- ── GRANT dentro da transação para que o teste prove COLUNAS, não GRANT
-- ausente de tabela. SELECT sempre necessário para a sessão funcionar.
GRANT SELECT ON public.profiles TO authenticated;
GRANT SELECT ON public.organizations TO authenticated;
-- UPDATE column-level: reproduz a migration 30.
GRANT UPDATE (persona, sector) ON public.profiles TO authenticated;

-- ══════════════════════════════════════════════════════════════════════════════
-- BLOCO A: Fluxo legítimo funciona (persona + sector)
-- ══════════════════════════════════════════════════════════════════════════════
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-0000000a1001","role":"authenticated"}';

UPDATE public.profiles SET persona = 'sst', sector = 'Tecnologia'
 WHERE id = '00000000-0000-4000-8000-0000000a1001';

SELECT is(
  (SELECT persona FROM public.profiles WHERE id = '00000000-0000-4000-8000-0000000a1001'),
  'sst',
  'authenticated PODE atualizar persona do proprio profile'
);
SELECT is(
  (SELECT sector FROM public.profiles WHERE id = '00000000-0000-4000-8000-0000000a1001'),
  'Tecnologia',
  'authenticated PODE atualizar sector do proprio profile'
);
RESET ROLE;

-- ══════════════════════════════════════════════════════════════════════════════
-- BLOCO B: organization_id é IMUTÁVEL para authenticated
-- ══════════════════════════════════════════════════════════════════════════════
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-0000000a1001","role":"authenticated"}';

-- Tentativa direta de mudar organization_id para org B.
SELECT throws_ok(
  $$UPDATE public.profiles
    SET organization_id = '00000000-0000-4000-8000-0000000b0001'
    WHERE id = '00000000-0000-4000-8000-0000000a1001'$$,
  '42501',
  NULL,
  'UPDATE de organization_id e bloqueado (permission denied on column)'
);
RESET ROLE;

-- Confirmar que organization_id permaneceu inalterado.
SELECT is(
  (SELECT organization_id FROM public.profiles
    WHERE id = '00000000-0000-4000-8000-0000000a1001'),
  '00000000-0000-4000-8000-0000000a0001'::uuid,
  'organization_id permanece Org A apos tentativa adversarial'
);

-- ══════════════════════════════════════════════════════════════════════════════
-- BLOCO C: id é IMUTÁVEL para authenticated
-- ══════════════════════════════════════════════════════════════════════════════
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-0000000a1001","role":"authenticated"}';

SELECT throws_ok(
  $$UPDATE public.profiles
    SET id = '00000000-0000-4000-8000-0000000a1099'
    WHERE id = '00000000-0000-4000-8000-0000000a1001'$$,
  '42501',
  NULL,
  'UPDATE de id e bloqueado (permission denied on column)'
);
RESET ROLE;

-- ══════════════════════════════════════════════════════════════════════════════
-- BLOCO D: current_org() permanece correto após tentativa
-- ══════════════════════════════════════════════════════════════════════════════
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-0000000a1001","role":"authenticated"}';

SELECT is(
  public.current_org(),
  '00000000-0000-4000-8000-0000000a0001'::uuid,
  'current_org() retorna Org A apos tentativa adversarial'
);
RESET ROLE;

-- ══════════════════════════════════════════════════════════════════════════════
-- BLOCO E: Usuário A não acessa dados da Org B (isolamento preservado)
-- ══════════════════════════════════════════════════════════════════════════════
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-0000000a1001","role":"authenticated"}';

SELECT is(
  (SELECT count(*)::int FROM public.organizations
    WHERE id = '00000000-0000-4000-8000-0000000b0001'),
  0,
  'usuario A NAO ve organizacao B (isolamento preservado)'
);
RESET ROLE;

-- ══════════════════════════════════════════════════════════════════════════════
-- BLOCO F: Colunas específicas que NÃO podem ser atualizadas
-- ══════════════════════════════════════════════════════════════════════════════
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-0000000a1001","role":"authenticated"}';

SELECT throws_ok(
  $$UPDATE public.profiles SET full_name = 'HIJACK'
    WHERE id = '00000000-0000-4000-8000-0000000a1001'$$,
  '42501', NULL,
  'UPDATE de full_name e bloqueado (column-level grant nao inclui)'
);

SELECT throws_ok(
  $$UPDATE public.profiles SET locale = 'en-US'
    WHERE id = '00000000-0000-4000-8000-0000000a1001'$$,
  '42501', NULL,
  'UPDATE de locale e bloqueado (column-level grant nao inclui)'
);

SELECT throws_ok(
  $$UPDATE public.profiles SET created_at = now()
    WHERE id = '00000000-0000-4000-8000-0000000a1001'$$,
  '42501', NULL,
  'UPDATE de created_at e bloqueado (column-level grant nao inclui)'
);

SELECT throws_ok(
  $$UPDATE public.profiles SET updated_at = now()
    WHERE id = '00000000-0000-4000-8000-0000000a1001'$$,
  '42501', NULL,
  'UPDATE de updated_at e bloqueado (column-level grant nao inclui)'
);
RESET ROLE;

-- ══════════════════════════════════════════════════════════════════════════════
-- BLOCO G: Regressão — se alguém conceder UPDATE de tabela inteira, falha
-- ══════════════════════════════════════════════════════════════════════════════
-- Este teste detecta GRANT UPDATE ON profiles TO authenticated (sem coluna).
-- column_privileges registra colunas individuais; table_privileges registra
-- tabela inteira. Se table-level UPDATE existir, o hardening foi desfeito.
SELECT ok(
  NOT EXISTS (
    SELECT 1 FROM information_schema.role_table_grants
     WHERE table_schema = 'public'
       AND table_name = 'profiles'
       AND grantee = 'authenticated'
       AND privilege_type = 'UPDATE'
  ),
  'profiles NAO tem GRANT UPDATE de tabela inteira (somente column-level)'
);

-- Confirma que column-level UPDATE existe somente para persona e sector.
SELECT is(
  (SELECT array_agg(column_name::text ORDER BY column_name::text)
     FROM information_schema.column_privileges
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND grantee = 'authenticated'
      AND privilege_type = 'UPDATE'),
  ARRAY['persona', 'sector']::text[],
  'UPDATE column-level concedido EXATAMENTE em persona e sector'
);

-- Prova explícita de ausência nas colunas de identidade (defesa em profundidade).
SELECT ok(
  NOT EXISTS (
    SELECT 1 FROM information_schema.column_privileges
     WHERE table_schema = 'public'
       AND table_name = 'profiles'
       AND grantee = 'authenticated'
       AND privilege_type = 'UPDATE'
       AND column_name = 'organization_id'
  ),
  'organization_id NAO esta na allowlist de UPDATE column-level'
);

SELECT ok(
  NOT EXISTS (
    SELECT 1 FROM information_schema.column_privileges
     WHERE table_schema = 'public'
       AND table_name = 'profiles'
       AND grantee = 'authenticated'
       AND privilege_type = 'UPDATE'
       AND column_name = 'id'
  ),
  'id NAO esta na allowlist de UPDATE column-level'
);

-- ══════════════════════════════════════════════════════════════════════════════
-- BLOCO H: authenticated do user B também não pode roubar tenant de A
-- ══════════════════════════════════════════════════════════════════════════════
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-0000000b1001","role":"authenticated"}';

SELECT throws_ok(
  $$UPDATE public.profiles
    SET organization_id = '00000000-0000-4000-8000-0000000a0001'
    WHERE id = '00000000-0000-4000-8000-0000000b1001'$$,
  '42501', NULL,
  'usuario B tambem NAO pode alterar organization_id (simetria)'
);
RESET ROLE;

SELECT finish();
ROLLBACK;
