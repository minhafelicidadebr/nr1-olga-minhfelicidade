-- ============================================================================
-- SEED SINTÉTICO DETERMINÍSTICO — fundação mínima do RC1
-- ============================================================================
-- ESCOPO DELIBERADAMENTE MÍNIMO (Wave A).
-- Objetivo: provar a arquitetura sintética de ponta a ponta no banco —
-- tenant sintético, organização, unidades/setores, ciclo, usuários/perfis e
-- isolamento entre dois tenants. NÃO é a demonstração comercial completa
-- (respostas COPSOQ, scoring, k-anon, riscos, ações, documentos e retest são
-- das Waves B/C/D e serão construídos sobre estes mesmos tenants).
--
-- GARANTIAS DE SEGURANÇA DO SEED (fail-closed, verificáveis):
--   G1. Executável apenas por postgres/service_role. Zero GRANT para
--       anon/authenticated.
--   G2. Exige o gate `synthetic_environment` LIGADO. Num backend real o gate
--       está desligado e a função aborta.
--   G3. Aborta se existir QUALQUER organização REAL no banco. Isto impede,
--       por construção, semear demonstração dentro de uma base com tenants
--       reais — inclusive por engano operacional.
--   G4. Zero dado real: CNPJ nulo, e-mails em domínio reservado `.invalid`
--       (RFC 2606), nomes de pessoas fictícios, nenhum CPF.
--   G5. Idempotente: UUIDs fixos + ON CONFLICT. Reexecutar não duplica.
--
-- IDs determinísticos (prefixo 5y = synthetic):
--   Aurora Logística  org 00000000-0000-4000-8000-00005y000001
--   Horizonte Saúde   org 00000000-0000-4000-8000-00005y000002
--   (na prática os dígitos hexadecimais reais estão abaixo; o comentário usa
--    5y apenas como mnemônico da família)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.seed_synthetic_rc1()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  -- ── Organizações ──────────────────────────────────────────────────────────
  org_aurora    uuid := '00000000-0000-4000-8000-00005a000001';
  org_horizonte uuid := '00000000-0000-4000-8000-00005b000001';
  -- ── Usuários ──────────────────────────────────────────────────────────────
  u_aurora_owner    uuid := '00000000-0000-4000-8000-00005a100001';
  u_aurora_manager  uuid := '00000000-0000-4000-8000-00005a100002';
  u_horizonte_owner uuid := '00000000-0000-4000-8000-00005b100001';
  v_real_orgs int;
BEGIN
  -- G2
  IF NOT public.gate_enabled('synthetic_environment') THEN
    RAISE EXCEPTION 'synthetic_seed_blocked: gate synthetic_environment desligado. Este banco nao esta declarado como ambiente de demonstracao.'
      USING ERRCODE = 'P0001';
  END IF;

  -- G3
  SELECT count(*)::int INTO v_real_orgs
    FROM public.organizations WHERE data_classification = 'REAL';
  IF v_real_orgs > 0 THEN
    RAISE EXCEPTION 'synthetic_seed_blocked: existem % organizacoes REAL neste banco. Seed sintetico nunca roda em base com tenant real.', v_real_orgs
      USING ERRCODE = 'P0001';
  END IF;

  -- ══ Usuários sintéticos ═════════════════════════════════════════════════
  -- Domínio .invalid (RFC 2606): nenhum e-mail real pode existir aqui.
  -- Senha determinística de demonstração; sem valor fora do ambiente sintético.
  -- NOTA TÉCNICA: as colunas de token do GoTrue devem ser '' e não NULL. O
  -- GoTrue faz Scan em `string` e falha com
  --   "converting NULL to string is unsupported" → 500 no /token
  -- Também é obrigatória a linha correspondente em auth.identities, senão o
  -- login por e-mail/senha não resolve o provider.
  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password,
    email_confirmed_at, created_at, updated_at,
    raw_app_meta_data, raw_user_meta_data,
    confirmation_token, recovery_token, email_change,
    email_change_token_new, email_change_token_current,
    phone_change, phone_change_token, reauthentication_token
  )
  SELECT
    '00000000-0000-0000-0000-000000000000', s.uid, 'authenticated', 'authenticated',
    s.email, extensions.crypt('demo-synthetic-2026', extensions.gen_salt('bf')),
    now(), now(), now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', s.full_name, 'data_classification', 'SYNTHETIC'),
    '', '', '', '', '', '', '', ''
  FROM (VALUES
    (u_aurora_owner,    'owner.aurora@demo.invalid',    'Ana Ribeiro (fictícia)'),
    (u_aurora_manager,  'gestor.aurora@demo.invalid',   'Bruno Alves (fictício)'),
    (u_horizonte_owner, 'owner.horizonte@demo.invalid', 'Carla Menezes (fictícia)')
  ) AS s(uid, email, full_name)
  ON CONFLICT (id) DO NOTHING;

  -- auth.identities.email é coluna GERADA (derivada de identity_data->>'email')
  -- e não pode ser informada no INSERT.
  INSERT INTO auth.identities
    (id, user_id, provider_id, provider, identity_data,
     last_sign_in_at, created_at, updated_at)
  SELECT gen_random_uuid(), u.id, u.id::text, 'email',
         jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
         now(), now(), now()
    FROM auth.users u
   WHERE u.id IN (u_aurora_owner, u_aurora_manager, u_horizonte_owner)
     AND NOT EXISTS (
       SELECT 1 FROM auth.identities i
        WHERE i.user_id = u.id AND i.provider = 'email');

  -- ══ Organizações sintéticas ═════════════════════════════════════════════
  -- data_classification explícito; o trigger de ambiente confirmaria SYNTHETIC
  -- de qualquer forma (defesa em profundidade, não redundância inútil).
  INSERT INTO public.organizations
    (id, name, cnpj, sector, headcount, sectors, plan, status,
     instrument, data_classification, environment_class)
  VALUES
    (org_aurora, 'Aurora Logística S.A. (demonstração sintética)', NULL, 'Transporte e logística',
     420, ARRAY['Expedição','Conferência','Frota','Armazém','Atendimento','Administrativo'],
     'trial', 'operational', 'copsoq_short', 'SYNTHETIC', 'DEMO'),
    (org_horizonte, 'Horizonte Saúde Integrada (demonstração sintética)', NULL, 'Serviços de saúde',
     260, ARRAY['Emergência','Internação','Ambulatório','Apoio diagnóstico','Recepção'],
     'trial', 'operational', 'copsoq_short', 'SYNTHETIC', 'DEMO')
  ON CONFLICT (id) DO NOTHING;

  -- ══ Perfis (o trigger handle_new_user já criou a linha) ═════════════════
  INSERT INTO public.profiles (id, organization_id, full_name, persona, sector) VALUES
    (u_aurora_owner,    org_aurora,    'Ana Ribeiro (fictícia)',   'sst',     'Administrativo'),
    (u_aurora_manager,  org_aurora,    'Bruno Alves (fictício)',   'manager', 'Expedição'),
    (u_horizonte_owner, org_horizonte, 'Carla Menezes (fictícia)', 'sst',     'Recepção')
  ON CONFLICT (id) DO UPDATE
    SET organization_id = EXCLUDED.organization_id,
        persona         = EXCLUDED.persona,
        sector          = EXCLUDED.sector;

  -- ══ Papéis ══════════════════════════════════════════════════════════════
  INSERT INTO public.user_roles (user_id, organization_id, role) VALUES
    (u_aurora_owner,    org_aurora,    'owner'),
    (u_aurora_manager,  org_aurora,    'manager'),
    (u_horizonte_owner, org_horizonte, 'owner')
  ON CONFLICT (user_id, organization_id, role) DO NOTHING;

  -- ══ Unidades / estabelecimentos ═════════════════════════════════════════
  INSERT INTO public.units (id, organization_id, name, headcount) VALUES
    ('00000000-0000-4000-8000-00005a200001', org_aurora, 'CD Guarulhos', 180),
    ('00000000-0000-4000-8000-00005a200002', org_aurora, 'CD Contagem',  140),
    ('00000000-0000-4000-8000-00005a200003', org_aurora, 'Sede São Paulo', 100),
    ('00000000-0000-4000-8000-00005b200001', org_horizonte, 'Hospital Central', 160),
    ('00000000-0000-4000-8000-00005b200002', org_horizonte, 'Clínica Norte',    100)
  ON CONFLICT (id) DO NOTHING;

  -- ══ Ciclos ══════════════════════════════════════════════════════════════
  INSERT INTO public.cycles
    (id, organization_id, name, instrument, status, opens_at, closes_at, created_by)
  VALUES
    ('00000000-0000-4000-8000-00005a300001', org_aurora,
     'Ciclo 2026.1 — Baseline', 'copsoq_short', 'open',
     now() - interval '20 days', now() + interval '10 days', u_aurora_owner),
    ('00000000-0000-4000-8000-00005b300001', org_horizonte,
     'Ciclo 2026.1 — Baseline', 'copsoq_short', 'open',
     now() - interval '15 days', now() + interval '15 days', u_horizonte_owner)
  ON CONFLICT (id) DO NOTHING;

  -- ══ Assinatura sandbox (preço zero) ═════════════════════════════════════
  INSERT INTO public.subscriptions (organization_id, plan_code, status) VALUES
    (org_aurora,    'trial', 'trial'),
    (org_horizonte, 'trial', 'trial')
  ON CONFLICT (organization_id) DO NOTHING;

  RETURN jsonb_build_object(
    'seeded', true,
    'data_classification', 'SYNTHETIC',
    'organizations', jsonb_build_array(org_aurora, org_horizonte),
    'users', jsonb_build_array(u_aurora_owner, u_aurora_manager, u_horizonte_owner),
    'units', (SELECT count(*) FROM public.units
               WHERE organization_id IN (org_aurora, org_horizonte)),
    'cycles', (SELECT count(*) FROM public.cycles
                WHERE organization_id IN (org_aurora, org_horizonte))
  );
END $$;

-- G1: nenhum cliente da API pode semear. service_role (backend confiável,
-- custódia de chave) pode — é o caminho do reseed operacional da demonstração,
-- ainda sujeito a G2 e G3.
REVOKE ALL ON FUNCTION public.seed_synthetic_rc1() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.seed_synthetic_rc1() TO service_role;

COMMENT ON FUNCTION public.seed_synthetic_rc1() IS
  'Seed determinístico de tenants sintéticos. Requer gate synthetic_environment e ausência de organizações REAL. Sem GRANT para anon/authenticated.';
