-- ============================================================================
-- Wave A.1 · 13 — CONVERGÊNCIA DE PROMOÇÃO
-- ----------------------------------------------------------------------------
-- Prova os dois achados corrigidos pela migration 20260825130000 e o estado
-- deliberadamente NÃO convergido do storage.
--
--   BLOCO A — trigger único em organizations, e invite_code ainda funciona.
--   BLOCO B — risk_engine entregue DESLIGADO e compute_cycle_risk fail-closed.
--   BLOCO C — storage documents permanece deny-by-default (mais restritivo).
--
-- PRÉ-REQUISITO: banco reconstruído com `supabase db reset --local`.
-- ============================================================================
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(12);

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO A: trigger de invite_code é único (4 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
SELECT is(
  (SELECT array_agg(t.tgname::text ORDER BY t.tgname::text)
     FROM pg_trigger t
    WHERE t.tgrelid = 'public.organizations'::regclass
      AND NOT t.tgisinternal
      AND t.tgfoid = 'public.generate_invite_code'::regproc),
  ARRAY['organizations_invite_code']::text[],
  'organizations tem EXATAMENTE UM trigger de generate_invite_code (o canonico)'
);

SELECT ok(
  NOT EXISTS (
    SELECT 1 FROM pg_trigger
     WHERE tgrelid = 'public.organizations'::regclass
       AND tgname = 'trg_org_invite_code'),
  'trigger duplicado trg_org_invite_code foi removido'
);

-- Regressão funcional: remover o duplicado não pode ter quebrado a geração.
INSERT INTO public.organizations (id, name)
VALUES ('00000000-0000-4000-8000-0000000c1001', 'Org convergencia');

SELECT ok(
  (SELECT invite_code FROM public.organizations
    WHERE id = '00000000-0000-4000-8000-0000000c1001') IS NOT NULL,
  'invite_code continua sendo gerado no INSERT apos a remocao do duplicado'
);

SELECT matches(
  (SELECT invite_code FROM public.organizations
    WHERE id = '00000000-0000-4000-8000-0000000c1001'),
  '^[0-9A-F]{8}$',
  'invite_code gerado mantem o formato de 8 caracteres hex maiusculos'
);

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO B: risk_engine fail-closed (5 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
SELECT ok(
  EXISTS (SELECT 1 FROM public.runtime_gates WHERE key = 'risk_engine'),
  'gate risk_engine existe'
);

-- A asserção central: o estado ENTREGUE pela cadeia de migrations é false.
-- Se alguém religar o gate numa migration futura, este teste reprova.
SELECT is(
  (SELECT enabled FROM public.runtime_gates WHERE key = 'risk_engine'),
  false,
  'risk_engine e entregue DESLIGADO pela cadeia de migrations (fail-closed)'
);

SELECT ok(NOT public.gate_enabled('risk_engine'),
  'gate_enabled(risk_engine) retorna false');

-- Fixtures mínimas para exercitar compute_cycle_risk como usuário real.
INSERT INTO public.user_roles (user_id, organization_id, role) VALUES
  ('00000000-0000-4000-8000-00005a100001',
   '00000000-0000-4000-8000-0000000c1001', 'owner')
ON CONFLICT (user_id, organization_id, role) DO NOTHING;

INSERT INTO public.cycles (id, organization_id, name, instrument) VALUES
  ('00000000-0000-4000-8000-0000000c3001',
   '00000000-0000-4000-8000-0000000c1001', 'Ciclo convergencia', 'copsoq_short');

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-00005a100001","role":"authenticated"}';

SELECT throws_ok(
  $$SELECT public.compute_cycle_risk('00000000-0000-4000-8000-0000000c3001')$$,
  'P0001', NULL,
  'compute_cycle_risk ABORTA com o gate desligado (motor legado nao produz risco final)'
);
RESET ROLE;

SELECT is(
  (SELECT count(*)::int FROM public.risk_scores
    WHERE cycle_id = '00000000-0000-4000-8000-0000000c3001'),
  0,
  'nenhum risk_score foi produzido pelo motor legado'
);

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO C: storage documents permanece deny-by-default (3 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
-- Divergência deliberada em relação ao delta do Lovable: NÃO adicionamos
-- policies de UPDATE/DELETE. Sem policy e com RLS, a operação é negada — o
-- estado local é mais restritivo. Este teste impede que alguém "converja" para
-- o modelo mais permissivo sem decisão explícita.
SELECT is(
  (SELECT count(*)::int FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND cmd = 'UPDATE'
      AND (COALESCE(qual,'') || COALESCE(with_check,'')) LIKE '%documents%'),
  0,
  'storage.objects NAO tem policy de UPDATE para o bucket documents (deny-by-default)'
);

SELECT is(
  (SELECT count(*)::int FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND cmd = 'DELETE'
      AND (COALESCE(qual,'') || COALESCE(with_check,'')) LIKE '%documents%'),
  0,
  'storage.objects NAO tem policy de DELETE para o bucket documents (deny-by-default)'
);

-- E o que DEVE existir continua existindo (leitura e escrita governadas).
SELECT is(
  (SELECT count(*)::int FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname IN ('docs_read_org_members', 'docs_write_managers')),
  2,
  'policies de SELECT e INSERT do bucket documents permanecem presentes'
);

SELECT finish();
ROLLBACK;
