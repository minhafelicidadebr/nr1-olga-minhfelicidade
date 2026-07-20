-- ============================================================================
-- ONDA 1 (fecho) — BINDING CICLO ↔ VERSÃO DE INSTRUMENTO
-- ----------------------------------------------------------------------------
-- Ref.: .kiro/specs/copsoq-instrumento-canonico/design.md — "Esquema de banco
-- — diff aditivo" e "Decisão D2". Requirements 4.4, 5.4, 7.4.
--
-- Esta migration é 100% aditiva e não altera nenhum comportamento existente:
--   - `cycles.instrument` (enum `cycle_instrument`) permanece intocado. Todo
--     ciclo hoje existente continua com `instrument_version_id = NULL` e
--     seguirá o caminho legado (enum + whitelist hardcoded) em
--     `submit_response`, que só é estendido em migration futura (task 10).
--   - Um ciclo só passa a apontar para um manifesto governado do Instrument
--     Registry quando explicitamente vinculado por processo de curadoria.
--
-- Também cria duas funções de LEITURA (STABLE, SECURITY DEFINER) usadas por
-- `submit_response`/golden tests (task 9.4, futura) para resolver, a partir
-- de um `instrument_version_id`, a whitelist de itens e o status vigente da
-- versão — sem precisar dar SELECT direto nas tabelas de instrumento a quem
-- chama.
-- ============================================================================

-- ── cycles: coluna aditiva nullable + índice ────────────────────────────────
-- FK para instrument_versions com ON DELETE SET NULL: remover uma versão do
-- Registry nunca quebra um ciclo — ele volta a ficar "sem binding" (caminho
-- legado), nunca fica em estado inconsistente ou trava a exclusão.
ALTER TABLE public.cycles
  ADD COLUMN IF NOT EXISTS instrument_version_id uuid
    REFERENCES public.instrument_versions(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_cycles_instrument_version
  ON public.cycles(instrument_version_id);

-- ── Leitura: ids de item de uma versão (paridade banco↔manifesto) ──────────
-- Usada pelo golden test da task 9.4 e pelo `submit_response` estendido
-- (task 10) para derivar a whitelist governada de chaves de payload.
--
-- GRANT: apenas `authenticated`. `submit_response` é SECURITY DEFINER e
-- chamará esta função internamente — a checagem de privilégio de EXECUTE
-- para uma chamada de função dentro de outra função SECURITY DEFINER é feita
-- contra o dono/definer da função chamadora, não contra o role original que
-- invocou `submit_response` (ex.: `anon`). Ou seja, `anon` NÃO precisa de
-- GRANT EXECUTE aqui para que `submit_response` continue funcionando para
-- respondentes anônimos. `authenticated` cobre o uso direto (dashboard,
-- relatórios, testes de integração autenticados). Erra-se para o lado mais
-- restritivo: se algum uso futuro precisar chamar esta função diretamente
-- como `anon`, o GRANT deverá ser adicionado explicitamente naquele momento.
CREATE OR REPLACE FUNCTION public.instrument_version_item_ids(_version_id uuid)
RETURNS text[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT coalesce(array_agg(item_id), ARRAY[]::text[])
  FROM public.instrument_items
  WHERE version_id = _version_id;
$$;

GRANT EXECUTE ON FUNCTION public.instrument_version_item_ids(uuid) TO authenticated;

-- ── Leitura: status vigente de uma versão ───────────────────────────────────
-- Usada por `submit_response` (task 10) para rejeitar submissões quando a
-- versão vinculada ao ciclo deixou de estar `production_approved` após a
-- abertura do ciclo (Requirement 7.4).
--
-- GRANT: mesma justificativa acima — apenas `authenticated`. A chamada
-- interna feita por `submit_response` (SECURITY DEFINER) não depende de
-- `anon` ter EXECUTE nesta função.
CREATE OR REPLACE FUNCTION public.instrument_version_status(_version_id uuid)
RETURNS public.instrument_status
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT status FROM public.instrument_versions WHERE id = _version_id;
$$;

GRANT EXECUTE ON FUNCTION public.instrument_version_status(uuid) TO authenticated;
