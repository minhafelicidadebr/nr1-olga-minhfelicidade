-- ============================================================================
-- P2.2 — synthetic VIEWER user in Aurora (authenticated E2E seed)
-- ----------------------------------------------------------------------------
-- The RC1 seed has owner/manager but no viewer. The authenticated Playwright
-- suite needs a real viewer to prove read-only behaviour under RLS. This adds
-- ONE viewer to the synthetic Aurora org, following seed_synthetic_rc1 exactly
-- (same password, GoTrue '' token columns, generated identities.email).
--
-- Run AFTER `supabase db reset --local` (i.e. after the seed), so the gate and
-- the Aurora org already exist. It is NOT a migration: as a migration it would
-- run before the seed, Aurora would not exist and the gate would be off, so it
-- would skip. Executed only by the E2E CI job (and locally for E2E). Additive,
-- idempotent, synthetic-guarded. Never applied remotely.
-- ============================================================================

DO $viewer$
DECLARE
  org_aurora   uuid := '00000000-0000-4000-8000-00005a000001';
  u_viewer     uuid := '00000000-0000-4000-8000-00005a100003';
  v_real_orgs  int;
  v_is_synth   boolean;
BEGIN
  -- Guard: only on a synthetic environment with no REAL tenant.
  SELECT public.gate_enabled('synthetic_environment') INTO v_is_synth;
  SELECT count(*)::int INTO v_real_orgs
    FROM public.organizations WHERE data_classification = 'REAL';
  IF NOT COALESCE(v_is_synth, false) OR v_real_orgs > 0 THEN
    RAISE NOTICE 'e2e viewer seed skipped: not a synthetic-only base.';
    RETURN;
  END IF;

  -- Aurora must already exist (seed ran). If not, skip quietly.
  IF NOT EXISTS (SELECT 1 FROM public.organizations WHERE id = org_aurora) THEN
    RAISE NOTICE 'e2e viewer seed skipped: Aurora org not present.';
    RETURN;
  END IF;

  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password,
    email_confirmed_at, created_at, updated_at,
    raw_app_meta_data, raw_user_meta_data,
    confirmation_token, recovery_token, email_change,
    email_change_token_new, email_change_token_current,
    phone_change, phone_change_token, reauthentication_token
  )
  VALUES (
    '00000000-0000-0000-0000-000000000000', u_viewer, 'authenticated', 'authenticated',
    'viewer.aurora@demo.invalid',
    extensions.crypt('demo-synthetic-2026', extensions.gen_salt('bf')),
    now(), now(), now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', 'Vera Lima (fictícia)', 'data_classification', 'SYNTHETIC'),
    '', '', '', '', '', '', '', ''
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO auth.identities
    (id, user_id, provider_id, provider, identity_data,
     last_sign_in_at, created_at, updated_at)
  SELECT gen_random_uuid(), u_viewer, u_viewer::text, 'email',
         jsonb_build_object('sub', u_viewer::text, 'email', 'viewer.aurora@demo.invalid',
                            'email_verified', true),
         now(), now(), now()
  WHERE NOT EXISTS (
    SELECT 1 FROM auth.identities i WHERE i.user_id = u_viewer AND i.provider = 'email');

  -- persona drives NAV visibility; role drives action_write capability. The
  -- persona CHECK allows only sst/manager/collaborator (collaborator is signed
  -- out by the layout). Use persona 'manager' so this user can REACH /actions
  -- and /cockpit, while role 'viewer' keeps them WITHOUT action_write — which
  -- is exactly the read-only capability path the E2E must exercise on the
  -- action surface itself.
  INSERT INTO public.profiles (id, organization_id, full_name, persona, sector)
  VALUES (u_viewer, org_aurora, 'Vera Lima (fictícia)', 'manager', 'Administrativo')
  ON CONFLICT (id) DO UPDATE
    SET organization_id = EXCLUDED.organization_id,
        persona         = EXCLUDED.persona,
        sector          = EXCLUDED.sector;

  INSERT INTO public.user_roles (user_id, organization_id, role)
  VALUES (u_viewer, org_aurora, 'viewer')
  ON CONFLICT (user_id, organization_id, role) DO NOTHING;
END $viewer$;
