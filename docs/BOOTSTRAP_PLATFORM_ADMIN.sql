-- ============================================================================
-- BOOTSTRAP DO PLATFORM ADMIN
-- ============================================================================
-- Execute este SQL UMA VEZ no SQL Editor do Lovable Cloud.
-- Ele adiciona seu usuário à allowlist de platform_admins, liberando o
-- backoffice de leads (/leads) e futuras funcionalidades de super-admin.
-- ============================================================================

INSERT INTO public.platform_admins (user_id, note)
SELECT id, 'bootstrap: Carlos Jacobino (founder) — 23/07/2026'
FROM auth.users
WHERE email = 'minhafelicidadebr@gmail.com'
ON CONFLICT (user_id) DO NOTHING;

-- Verificação (rode após o INSERT para confirmar):
-- SELECT * FROM public.platform_admins;
