CREATE OR REPLACE FUNCTION public.generate_invite_code()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'extensions'
AS $function$
BEGIN
  IF NEW.invite_code IS NULL THEN
    NEW.invite_code := upper(substr(encode(extensions.gen_random_bytes(6),'hex'),1,8));
  END IF;
  RETURN NEW;
END$function$;

DROP TRIGGER IF EXISTS organizations_invite_code ON public.organizations;
CREATE TRIGGER organizations_invite_code
BEFORE INSERT ON public.organizations
FOR EACH ROW EXECUTE FUNCTION public.generate_invite_code();