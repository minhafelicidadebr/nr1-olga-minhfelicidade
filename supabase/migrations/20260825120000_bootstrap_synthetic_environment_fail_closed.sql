-- ============================================================================
-- BOOTSTRAP DO AMBIENTE SINTÉTICO — atômico e fail-closed
-- ============================================================================
-- DEFEITO CORRIGIDO (identificado em revisão de pré-publicação, 25/08/2026)
--
-- O `supabase/seed.sql` da Wave A executava duas instruções independentes:
--
--     UPDATE public.runtime_gates SET enabled = true
--      WHERE key = 'synthetic_environment';          -- (1) muda estado
--     SELECT public.seed_synthetic_rc1();            -- (2) valida e semeia
--
-- A trava de segurança ("abortar se existir organização REAL") vive DENTRO de
-- (2). Ou seja, a mudança de estado acontecia ANTES da validação. Num executor
-- que não envolva o arquivo inteiro em transação — ou que não pare no primeiro
-- erro — (1) poderia sobreviver ao aborto de (2), deixando o gate
-- `synthetic_environment` LIGADO num backend real. Consequência: a partir dali
-- TODA organização criada nasceria SYNTHETIC/DEMO, inclusive de cliente
-- pagante, com documentos marcados como demonstração e billing pago bloqueado.
--
-- A proteção não pode depender da ordem textual de duas instruções nem do
-- comportamento transacional do executor de seed.
--
-- CORREÇÃO
--   Uma única função, uma única instrução, ordem invertida e atomicidade
--   explícita:
--     1. PREFLIGHT primeiro — nenhuma escrita antes de validar;
--     2. mudança do gate e seed dentro de um bloco com EXCEPTION handler, que
--        é uma subtransação: qualquer erro reverte o bloco inteiro (incluindo
--        o UPDATE do gate) e a causa original é re-levantada;
--     3. `seed.sql` passa a ter UMA instrução: `SELECT
--        public.bootstrap_synthetic_environment();`
--
--   Assim a atomicidade é provada pela própria função, e não presumida do
--   runner. Regressão coberta por
--   `supabase/tests/database/12_synthetic_seed_fail_closed.test.sql`.
--
-- ACL: sem GRANT para anon/authenticated. `service_role` pode executar — é o
-- caminho de bootstrap/reseed operacional da demonstração, ainda sujeito ao
-- preflight.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.bootstrap_synthetic_environment()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_real_orgs   integer;
  v_gate_before boolean;
  v_seed        jsonb;
BEGIN
  -- ── PASSO 1: PREFLIGHT — nenhuma escrita antes desta validação ───────────
  SELECT count(*)::int INTO v_real_orgs
    FROM public.organizations
   WHERE data_classification = 'REAL';

  IF v_real_orgs > 0 THEN
    RAISE EXCEPTION
      'synthetic_bootstrap_blocked: % organizacao(oes) REAL neste banco. O ambiente sintetico NAO e declarado e o gate synthetic_environment NAO e alterado.',
      v_real_orgs
      USING ERRCODE = 'P0001';
  END IF;

  SELECT enabled INTO v_gate_before
    FROM public.runtime_gates
   WHERE key = 'synthetic_environment';

  IF v_gate_before IS NULL THEN
    RAISE EXCEPTION
      'synthetic_bootstrap_blocked: gate synthetic_environment inexistente; migration 20260824130000 nao aplicada.'
      USING ERRCODE = 'P0001';
  END IF;

  -- ── PASSO 2: mudança de estado + seed, atômicos ──────────────────────────
  -- Este bloco BEGIN/EXCEPTION é uma subtransação. Se `seed_synthetic_rc1()`
  -- falhar por QUALQUER motivo, o UPDATE do gate feito aqui é revertido antes
  -- de a exceção propagar. O estado anterior do gate é preservado.
  BEGIN
    UPDATE public.runtime_gates
       SET enabled = true
     WHERE key = 'synthetic_environment';

    v_seed := public.seed_synthetic_rc1();
  EXCEPTION WHEN OTHERS THEN
    -- Subtransação revertida (gate volta ao valor anterior); causa original
    -- re-levantada sem mascaramento.
    RAISE;
  END;

  RETURN jsonb_build_object(
    'bootstrapped',        true,
    'gate_enabled_before', v_gate_before,
    'gate_enabled_after',  true,
    'real_orgs_found',     v_real_orgs,
    'seed',                v_seed
  );
END $$;

REVOKE ALL ON FUNCTION public.bootstrap_synthetic_environment() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bootstrap_synthetic_environment() TO service_role;

COMMENT ON FUNCTION public.bootstrap_synthetic_environment() IS
  'Declara o banco como ambiente de demonstracao e semeia os tenants sinteticos. Atomico e fail-closed: valida ausencia de organizacao REAL ANTES de qualquer escrita, e reverte o gate se o seed falhar. Sem GRANT para anon/authenticated.';
