
-- Extend organizations with onboarding fields
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS sector text,
  ADD COLUMN IF NOT EXISTS headcount integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sectors text[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN IF NOT EXISTS invite_code text UNIQUE,
  ADD COLUMN IF NOT EXISTS instrument cycle_instrument NOT NULL DEFAULT 'copsoq_medium'::cycle_instrument;

-- Add COPSOQ III Brasil to instrument enum (if missing)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum
    WHERE enumlabel = 'copsoq_iii_brasil'
      AND enumtypid = 'public.cycle_instrument'::regtype
  ) THEN
    ALTER TYPE public.cycle_instrument ADD VALUE 'copsoq_iii_brasil';
  END IF;
END$$;

-- Profile: persona + sector
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS persona text CHECK (persona IN ('sst','manager','collaborator')),
  ADD COLUMN IF NOT EXISTS sector text;

-- Generate invite_code on insert
CREATE OR REPLACE FUNCTION public.generate_invite_code()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.invite_code IS NULL THEN
    NEW.invite_code := upper(substr(encode(gen_random_bytes(6),'hex'),1,8));
  END IF;
  RETURN NEW;
END$$;

DROP TRIGGER IF EXISTS trg_org_invite_code ON public.organizations;
CREATE TRIGGER trg_org_invite_code
  BEFORE INSERT ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.generate_invite_code();

-- Backfill existing orgs without code
UPDATE public.organizations
SET invite_code = upper(substr(encode(gen_random_bytes(6),'hex'),1,8))
WHERE invite_code IS NULL;

-- Lookup org publicly by invite code (returns minimal info)
CREATE OR REPLACE FUNCTION public.find_org_by_invite_code(_code text)
RETURNS TABLE(id uuid, name text, sectors text[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT id, name, sectors FROM public.organizations
  WHERE upper(invite_code) = upper(_code) LIMIT 1;
$$;

-- Join organization by invite code (manager or collaborator)
CREATE OR REPLACE FUNCTION public.join_org_by_invite_code(
  _code text, _persona text, _sector text
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_org uuid;
  v_uid uuid := auth.uid();
  v_role app_role;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'auth_required'; END IF;
  IF _persona NOT IN ('manager','collaborator') THEN
    RAISE EXCEPTION 'invalid_persona';
  END IF;

  SELECT id INTO v_org FROM public.organizations
   WHERE upper(invite_code) = upper(_code) LIMIT 1;
  IF v_org IS NULL THEN RAISE EXCEPTION 'invalid_code'; END IF;

  UPDATE public.profiles
     SET organization_id = v_org,
         persona = _persona,
         sector = _sector,
         updated_at = now()
   WHERE id = v_uid;

  v_role := CASE _persona WHEN 'manager' THEN 'manager'::app_role
                          ELSE 'viewer'::app_role END;

  INSERT INTO public.user_roles(user_id, organization_id, role)
  VALUES (v_uid, v_org, v_role)
  ON CONFLICT (user_id, organization_id, role) DO NOTHING;

  RETURN v_org;
END$$;

-- Ensure unique constraint for ON CONFLICT above
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'user_roles_user_org_role_uniq'
  ) THEN
    ALTER TABLE public.user_roles
      ADD CONSTRAINT user_roles_user_org_role_uniq
      UNIQUE (user_id, organization_id, role);
  END IF;
END$$;
