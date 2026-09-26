-- ============================================================================
-- TRACK S — terceiro tenant sintético (Nexa Digital)
-- ============================================================================
-- A Wave A semeou Aurora Logística e Horizonte Saúde. O Track S acrescenta
-- Nexa Digital, completando os três cenários determinísticos previstos no
-- Master Execution Document.
--
-- ESCOPO DELIBERADAMENTE LIMITADO A DOMÍNIO, NÃO A CIÊNCIA.
-- Cria organização, unidades, setores, ciclo, usuário e papel. NÃO cria
-- respostas, scores, dimensões, sinais psicossociais nem classificação de
-- risco. Fabricar resultado científico para preencher dashboard é exatamente
-- o que o contrato de execução proíbe — a geração verdadeira (respostas
-- sintéticas → submit real → scorer canônico → agregação k-anônima) é da
-- Wave B.
--
-- Por que um terceiro tenant: com dois, a matriz de isolamento prova apenas
-- A↛B e B↛A. Com três, prova também que um terceiro tenant coexistente não
-- vaza para nenhum dos dois nem os enxerga — que é a forma do problema num
-- SaaS multi-tenant real.
--
-- Mantém as três travas de `seed_synthetic_rc1()`: sem GRANT para
-- anon/authenticated, exige o gate `synthetic_environment`, e aborta se
-- existir qualquer organização REAL. Idempotente (UUIDs fixos + ON CONFLICT).
--
-- ZERO DADO REAL: CNPJ nulo, e-mails em domínio reservado `.invalid`
-- (RFC 2606), nomes de pessoas explicitamente fictícios, nenhum CPF.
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
  org_nexa      uuid := '00000000-0000-4000-8000-00005c000001';
  -- ── Usuários ──────────────────────────────────────────────────────────────
  u_aurora_owner    uuid := '00000000-0000-4000-8000-00005a100001';
  u_aurora_manager  uuid := '00000000-0000-4000-8000-00005a100002';
  u_horizonte_owner uuid := '00000000-0000-4000-8000-00005b100001';
  u_nexa_owner      uuid := '00000000-0000-4000-8000-00005c100001';
  v_real_orgs int;
BEGIN
  -- Trava 1: ambiente precisa estar declarado como sintético.
  IF NOT public.gate_enabled('synthetic_environment') THEN
    RAISE EXCEPTION 'synthetic_seed_blocked: gate synthetic_environment desligado. Este banco nao esta declarado como ambiente de demonstracao.'
      USING ERRCODE = 'P0001';
  END IF;

  -- Trava 2: nunca semear numa base que contenha tenant real.
  SELECT count(*)::int INTO v_real_orgs
    FROM public.organizations WHERE data_classification = 'REAL';
  IF v_real_orgs > 0 THEN
    RAISE EXCEPTION 'synthetic_seed_blocked: existem % organizacoes REAL neste banco. Seed sintetico nunca roda em base com tenant real.', v_real_orgs
      USING ERRCODE = 'P0001';
  END IF;

  -- ══ Usuários sintéticos ═════════════════════════════════════════════════
  -- Colunas de token do GoTrue precisam ser '' e não NULL, senão o login
  -- responde 500 ("converting NULL to string is unsupported").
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
    (u_horizonte_owner, 'owner.horizonte@demo.invalid', 'Carla Menezes (fictícia)'),
    (u_nexa_owner,      'owner.nexa@demo.invalid',      'Diego Farias (fictício)')
  ) AS s(uid, email, full_name)
  ON CONFLICT (id) DO NOTHING;

  -- auth.identities.email é coluna GERADA e não pode ser informada.
  INSERT INTO auth.identities
    (id, user_id, provider_id, provider, identity_data,
     last_sign_in_at, created_at, updated_at)
  SELECT gen_random_uuid(), u.id, u.id::text, 'email',
         jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
         now(), now(), now()
    FROM auth.users u
   WHERE u.id IN (u_aurora_owner, u_aurora_manager, u_horizonte_owner, u_nexa_owner)
     AND NOT EXISTS (
       SELECT 1 FROM auth.identities i
        WHERE i.user_id = u.id AND i.provider = 'email');

  -- ══ Organizações sintéticas ═════════════════════════════════════════════
  INSERT INTO public.organizations
    (id, name, cnpj, sector, headcount, sectors, plan, status,
     instrument, data_classification, environment_class)
  VALUES
    (org_aurora, 'Aurora Logística S.A. (demonstração sintética)', NULL, 'Transporte e logística',
     420, ARRAY['Expedição','Conferência','Frota','Armazém','Atendimento','Administrativo'],
     'trial', 'operational', 'copsoq_short', 'SYNTHETIC', 'DEMO'),
    (org_horizonte, 'Horizonte Saúde Integrada (demonstração sintética)', NULL, 'Serviços de saúde',
     260, ARRAY['Emergência','Internação','Ambulatório','Apoio diagnóstico','Recepção'],
     'trial', 'operational', 'copsoq_short', 'SYNTHETIC', 'DEMO'),
    (org_nexa, 'Nexa Digital (demonstração sintética)', NULL, 'Tecnologia da informação',
     140, ARRAY['Engenharia','Produto','Dados','Suporte','Comercial'],
     'trial', 'operational', 'copsoq_medium', 'SYNTHETIC', 'DEMO')
  ON CONFLICT (id) DO NOTHING;

  -- ══ Perfis ══════════════════════════════════════════════════════════════
  INSERT INTO public.profiles (id, organization_id, full_name, persona, sector) VALUES
    (u_aurora_owner,    org_aurora,    'Ana Ribeiro (fictícia)',   'sst',     'Administrativo'),
    (u_aurora_manager,  org_aurora,    'Bruno Alves (fictício)',   'manager', 'Expedição'),
    (u_horizonte_owner, org_horizonte, 'Carla Menezes (fictícia)', 'sst',     'Recepção'),
    (u_nexa_owner,      org_nexa,      'Diego Farias (fictício)',  'sst',     'Produto')
  ON CONFLICT (id) DO UPDATE
    SET organization_id = EXCLUDED.organization_id,
        persona         = EXCLUDED.persona,
        sector          = EXCLUDED.sector;

  -- ══ Papéis ══════════════════════════════════════════════════════════════
  INSERT INTO public.user_roles (user_id, organization_id, role) VALUES
    (u_aurora_owner,    org_aurora,    'owner'),
    (u_aurora_manager,  org_aurora,    'manager'),
    (u_horizonte_owner, org_horizonte, 'owner'),
    (u_nexa_owner,      org_nexa,      'owner')
  ON CONFLICT (user_id, organization_id, role) DO NOTHING;

  -- ══ Unidades / estabelecimentos ═════════════════════════════════════════
  INSERT INTO public.units (id, organization_id, name, headcount) VALUES
    ('00000000-0000-4000-8000-00005a200001', org_aurora, 'CD Guarulhos', 180),
    ('00000000-0000-4000-8000-00005a200002', org_aurora, 'CD Contagem',  140),
    ('00000000-0000-4000-8000-00005a200003', org_aurora, 'Sede São Paulo', 100),
    ('00000000-0000-4000-8000-00005b200001', org_horizonte, 'Hospital Central', 160),
    ('00000000-0000-4000-8000-00005b200002', org_horizonte, 'Clínica Norte',    100),
    ('00000000-0000-4000-8000-00005c200001', org_nexa, 'Squad Remoto Brasil', 90),
    ('00000000-0000-4000-8000-00005c200002', org_nexa, 'Escritório Híbrido',  50)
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
     now() - interval '15 days', now() + interval '15 days', u_horizonte_owner),
    ('00000000-0000-4000-8000-00005c300001', org_nexa,
     'Ciclo 2026.1 — Baseline', 'copsoq_medium', 'open',
     now() - interval '10 days', now() + interval '20 days', u_nexa_owner)
  ON CONFLICT (id) DO NOTHING;

  -- ══ Assinatura sandbox (preço zero) ═════════════════════════════════════
  INSERT INTO public.subscriptions (organization_id, plan_code, status) VALUES
    (org_aurora,    'trial', 'trial'),
    (org_horizonte, 'trial', 'trial'),
    (org_nexa,      'trial', 'trial')
  ON CONFLICT (organization_id) DO NOTHING;

  RETURN jsonb_build_object(
    'seeded', true,
    'data_classification', 'SYNTHETIC',
    'organizations', jsonb_build_array(org_aurora, org_horizonte, org_nexa),
    'users', jsonb_build_array(u_aurora_owner, u_aurora_manager,
                               u_horizonte_owner, u_nexa_owner),
    'units', (SELECT count(*) FROM public.units
               WHERE organization_id IN (org_aurora, org_horizonte, org_nexa)),
    'cycles', (SELECT count(*) FROM public.cycles
                WHERE organization_id IN (org_aurora, org_horizonte, org_nexa))
  );
END $$;

-- ACL inalterada (a Wave A já a definiu; reafirmada por ser CREATE OR REPLACE).
REVOKE ALL ON FUNCTION public.seed_synthetic_rc1() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.seed_synthetic_rc1() TO service_role;
