-- ============================================================================
-- ONDA 4 — SAAS CONTROL PLANE (plans, subscriptions, events, entitlements)
-- ----------------------------------------------------------------------------
-- Ref.: PLANO §8 (Fundação SaaS) e §3.7. Billing (checkout/webhook/gateway) NÃO
-- é implementado aqui — depende de flag fail-closed e dos gates da Onda 6.
-- Esta camada modela catálogo, assinatura por organização, log de eventos e a
-- resolução de entitlements (fail-closed) usada pelo produto.
-- ============================================================================

DO $$ BEGIN
  CREATE TYPE public.subscription_status AS ENUM
    ('trial','active','past_due','paused','canceled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ── Catálogo de planos (espelha src/lib/saas/plans.ts) ──────────────────────
CREATE TABLE IF NOT EXISTS public.plans (
  code                text PRIMARY KEY,
  name                text NOT NULL,
  monthly_price_cents integer NOT NULL DEFAULT 0,
  limits              jsonb NOT NULL DEFAULT '{}'::jsonb,
  features            jsonb NOT NULL DEFAULT '{}'::jsonb,
  active              boolean NOT NULL DEFAULT true,
  created_at          timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.plans (code, name, monthly_price_cents, limits, features) VALUES
  ('trial','Trial (demo sintética)',0,
   '{"maxActiveCycles":1,"maxHeadcount":50,"maxEstablishments":1}'::jsonb,
   '{"documents":true,"ai":true,"benchmark":false,"executiveDashboard":false,"apiAccess":false}'::jsonb),
  ('essencial','Essencial',49900,
   '{"maxActiveCycles":3,"maxHeadcount":200,"maxEstablishments":2}'::jsonb,
   '{"documents":true,"ai":true,"benchmark":true,"executiveDashboard":false,"apiAccess":false}'::jsonb),
  ('profissional','Profissional',129900,
   '{"maxActiveCycles":10,"maxHeadcount":1000,"maxEstablishments":10}'::jsonb,
   '{"documents":true,"ai":true,"benchmark":true,"executiveDashboard":true,"apiAccess":false}'::jsonb),
  ('enterprise','Enterprise',0,
   '{"maxActiveCycles":1000,"maxHeadcount":100000,"maxEstablishments":1000}'::jsonb,
   '{"documents":true,"ai":true,"benchmark":true,"executiveDashboard":true,"apiAccess":true}'::jsonb)
ON CONFLICT (code) DO NOTHING;

-- ── Assinatura por organização ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id      uuid NOT NULL UNIQUE REFERENCES public.organizations(id) ON DELETE CASCADE,
  plan_code            text NOT NULL REFERENCES public.plans(code),
  status               public.subscription_status NOT NULL DEFAULT 'trial',
  current_period_start timestamptz NOT NULL DEFAULT now(),
  current_period_end   timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);

-- ── Log de eventos de assinatura (append-only) ──────────────────────────────
CREATE TABLE IF NOT EXISTS public.subscription_events (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id uuid REFERENCES public.subscriptions(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  event_type      text NOT NULL,
  data            jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sub_events_org ON public.subscription_events(organization_id, created_at DESC);

-- ── RLS ─────────────────────────────────────────────────────────────────────
ALTER TABLE public.plans               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS plans_read ON public.plans;
CREATE POLICY plans_read ON public.plans FOR SELECT TO authenticated USING (active = true);

DROP POLICY IF EXISTS subs_read ON public.subscriptions;
CREATE POLICY subs_read ON public.subscriptions
  FOR SELECT TO authenticated USING (organization_id = current_org());

DROP POLICY IF EXISTS sub_events_read ON public.subscription_events;
CREATE POLICY sub_events_read ON public.subscription_events
  FOR SELECT TO authenticated USING (organization_id = current_org());
-- Escrita em subscriptions/subscription_events só via funções SECURITY DEFINER.

-- ── Provisionamento: garante assinatura trial (fail-closed) ─────────────────
CREATE OR REPLACE FUNCTION public.provision_subscription(_org uuid, _plan text DEFAULT 'trial')
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_sub uuid;
  v_plan text := coalesce(_plan, 'trial');
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'auth_required'; END IF;
  -- Só owner/admin da org podem provisionar.
  IF NOT public.has_any_role(v_uid, _org, ARRAY['owner','admin']::app_role[]) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.plans WHERE code = v_plan AND active) THEN
    v_plan := 'trial';
  END IF;

  INSERT INTO public.subscriptions (organization_id, plan_code, status)
  VALUES (_org, v_plan, 'trial')
  ON CONFLICT (organization_id) DO UPDATE SET updated_at = now()
  RETURNING id INTO v_sub;

  INSERT INTO public.subscription_events (subscription_id, organization_id, event_type, data)
  VALUES (v_sub, _org, 'workspace_provisioned', jsonb_build_object('plan', v_plan));

  RETURN v_sub;
END $$;

GRANT EXECUTE ON FUNCTION public.provision_subscription(uuid, text) TO authenticated;

-- ── Entitlements efetivos (fail-closed) ─────────────────────────────────────
CREATE OR REPLACE FUNCTION public.current_entitlements()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_org uuid := current_org();
  v_sub record;
  v_plan record;
  v_authorized boolean;
BEGIN
  IF v_org IS NULL THEN
    RETURN jsonb_build_object('active', false, 'reason', 'no_org');
  END IF;

  SELECT * INTO v_sub FROM public.subscriptions WHERE organization_id = v_org;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('active', false, 'plan_code', 'trial', 'status', 'none',
                              'reason', 'no_subscription');
  END IF;

  SELECT * INTO v_plan FROM public.plans WHERE code = v_sub.plan_code;
  v_authorized := v_sub.status IN ('trial','active');

  RETURN jsonb_build_object(
    'plan_code', v_sub.plan_code,
    'status', v_sub.status,
    'active', v_authorized,
    'limits', CASE WHEN v_authorized THEN v_plan.limits ELSE '{"maxActiveCycles":0,"maxHeadcount":0,"maxEstablishments":0}'::jsonb END,
    'features', CASE WHEN v_authorized THEN v_plan.features ELSE '{"documents":false,"ai":false,"benchmark":false,"executiveDashboard":false,"apiAccess":false}'::jsonb END,
    'reason', CASE WHEN v_authorized THEN 'ok' ELSE 'subscription_' || v_sub.status END
  );
END $$;

GRANT EXECUTE ON FUNCTION public.current_entitlements() TO authenticated;
