CREATE OR REPLACE FUNCTION public.create_sst_organization(
  _name text,
  _cnpj text DEFAULT NULL,
  _sector text DEFAULT NULL,
  _instrument public.cycle_instrument DEFAULT 'copsoq_short'
)
RETURNS TABLE(id uuid, invite_code text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_org_id uuid;
  v_invite_code text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'auth_required';
  END IF;

  IF NULLIF(trim(_name), '') IS NULL THEN
    RAISE EXCEPTION 'organization_name_required';
  END IF;

  INSERT INTO public.organizations (name, cnpj, sector, instrument)
  VALUES (
    trim(_name),
    NULLIF(regexp_replace(COALESCE(_cnpj, ''), '[^0-9]', '', 'g'), ''),
    NULLIF(trim(COALESCE(_sector, '')), ''),
    _instrument
  )
  RETURNING organizations.id, organizations.invite_code
  INTO v_org_id, v_invite_code;

  UPDATE public.profiles
     SET organization_id = v_org_id,
         persona = 'sst',
         sector = NULLIF(trim(COALESCE(_sector, '')), ''),
         updated_at = now()
   WHERE profiles.id = v_uid;

  IF NOT FOUND THEN
    INSERT INTO public.profiles (id, full_name, organization_id, persona, sector)
    VALUES (v_uid, NULL, v_org_id, 'sst', NULLIF(trim(COALESCE(_sector, '')), ''));
  END IF;

  INSERT INTO public.user_roles (user_id, organization_id, role)
  VALUES (v_uid, v_org_id, 'owner')
  ON CONFLICT (user_id, organization_id, role) DO NOTHING;

  RETURN QUERY SELECT v_org_id, v_invite_code;
END;
$function$;