-- ============================================================================
-- SEED LOCAL — ambiente de demonstração sintética
-- ============================================================================
-- Aplicado automaticamente por `supabase db reset` (local).
--
-- ATENÇÃO OPERACIONAL
--   Este arquivo declara o banco como AMBIENTE DE DEMONSTRAÇÃO ligando o gate
--   `synthetic_environment`. A partir daí, TODA organização criada neste banco
--   nasce SYNTHETIC/DEMO — inclusive por signup normal.
--
--   Nunca aplicar em backend com tenant real. A própria função de seed aborta
--   se encontrar qualquer organização com data_classification = 'REAL', mas a
--   primeira linha de defesa é operacional: `db reset` só é executado local.
-- ============================================================================

UPDATE public.runtime_gates
   SET enabled = true
 WHERE key = 'synthetic_environment';

SELECT public.seed_synthetic_rc1();
