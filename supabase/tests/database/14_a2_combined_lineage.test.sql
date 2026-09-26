-- ============================================================================
-- Wave A.2 · 14 — LINHAGEM COMBINADA (origin/main + Wave A + A.1 + A.2)
-- ----------------------------------------------------------------------------
-- Este arquivo prova o achado central da Wave A.2 e sua correção.
--
-- DEFEITO NA LINHAGEM DO LOVABLE (migrations 20260812202238 / 20260812202312,
-- agora parte da cadeia factual): elas revogam EXECUTE de `anon, authenticated`
-- nos HELPERS DE POLICY — `current_org()`, `has_role()`, `has_any_role()`,
-- `gate_enabled()` — e a allowlist de GRANT da segunda NÃO os reconcede.
--
-- Expressões de policy de RLS são avaliadas com os privilégios do CHAMADOR.
-- Sem EXECUTE nesses helpers, `authenticated` recebe
-- `permission denied for function current_org` em toda tabela cuja policy os
-- chama — ou seja, o aplicativo autenticado não funciona. Reproduzido
-- localmente e confirmado por preflight remoto read-only: no backend Lovable
-- as quatro estão com `authenticated EXECUTE = false`.
--
-- CORREÇÃO: `20260824120000` roda DEPOIS (24/08 > 12/08) e reconcede as quatro
-- a `authenticated`, mantendo-as fechadas para `anon`. A distinção que importa:
--     EXECUTE necessário para a RLS funcionar
--   ≠ RPC deliberadamente exposta na interface pública.
--
-- BLOCO A — helpers de policy executáveis por authenticated
-- BLOCO B — helpers de policy NEGADOS para anon
-- BLOCO C — RLS de ponta a ponta sem permission denied
-- BLOCO D — superfície anon de negócio inalterada (4 RPCs)
-- BLOCO E — storage documents deny-by-default, provado por comportamento
--
-- PRÉ-REQUISITO: banco reconstruído com `supabase db reset --local`.
-- ============================================================================
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(25);

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO A: helpers de policy executáveis por authenticated (5 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
SELECT ok(has_function_privilege('authenticated', 'public.current_org()', 'EXECUTE'),
  'authenticated EXECUTA current_org (helper de policy)');
SELECT ok(has_function_privilege('authenticated', 'public.has_role(uuid,uuid,public.app_role)', 'EXECUTE'),
  'authenticated EXECUTA has_role (helper de policy)');
SELECT ok(has_function_privilege('authenticated', 'public.has_any_role(uuid,uuid,public.app_role[])', 'EXECUTE'),
  'authenticated EXECUTA has_any_role (helper de policy)');
SELECT ok(has_function_privilege('authenticated', 'public.gate_enabled(text)', 'EXECUTE'),
  'authenticated EXECUTA gate_enabled (helper de policy)');

-- Asserção genérica: nenhuma função citada em policy fica sem EXECUTE para
-- authenticated. É a rede que pega qualquer regressão futura desta classe,
-- inclusive em policies que ainda não existem.
SELECT is(
  (SELECT count(*)::int
     FROM pg_policies pol
     JOIN pg_proc p ON p.pronamespace = 'public'::regnamespace
    WHERE pol.schemaname = 'public'
      AND (COALESCE(pol.qual,'') || ' ' || COALESCE(pol.with_check,'')) LIKE '%' || p.proname || '(%'
      AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')),
  0,
  'ZERO funcoes citadas em policy sem EXECUTE para authenticated'
);

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO B: helpers de policy negados para anon (4 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
-- Reconceder a authenticated não pode ter reaberto a superfície anônima.
SELECT ok(NOT has_function_privilege('anon', 'public.current_org()', 'EXECUTE'),
  'anon NAO executa current_org');
SELECT ok(NOT has_function_privilege('anon', 'public.has_role(uuid,uuid,public.app_role)', 'EXECUTE'),
  'anon NAO executa has_role');
SELECT ok(NOT has_function_privilege('anon', 'public.has_any_role(uuid,uuid,public.app_role[])', 'EXECUTE'),
  'anon NAO executa has_any_role');
SELECT ok(NOT has_function_privilege('anon', 'public.gate_enabled(text)', 'EXECUTE'),
  'anon NAO executa gate_enabled');

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO C: RLS de ponta a ponta sem permission denied (7 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
-- Prova COMPORTAMENTAL, não de catálogo: o defeito se manifestava exatamente
-- aqui, com `permission denied for function current_org`. `lives_ok` falha se
-- qualquer erro for levantado.
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-00005a100001","role":"authenticated"}';

SELECT lives_ok('SELECT count(*) FROM public.organizations',
  'SELECT em organizations NAO falha por permission denied de funcao');
SELECT lives_ok('SELECT count(*) FROM public.profiles',
  'SELECT em profiles NAO falha por permission denied de funcao');
SELECT lives_ok('SELECT count(*) FROM public.units',
  'SELECT em units NAO falha por permission denied de funcao');
SELECT lives_ok('SELECT count(*) FROM public.cycles',
  'SELECT em cycles NAO falha por permission denied de funcao');
SELECT lives_ok('SELECT count(*) FROM public.gro_responsibilities',
  'SELECT em gro_responsibilities NAO falha por permission denied de funcao');
SELECT lives_ok('SELECT count(*) FROM public.preliminary_risks',
  'SELECT em preliminary_risks NAO falha por permission denied de funcao');

-- E a policy continua ISOLANDO, não apenas "não falhando": o owner de Aurora
-- vê exatamente a própria organização.
SELECT is((SELECT count(*)::int FROM public.organizations), 1,
  'o membro ve exatamente 1 organizacao (isolamento preservado, nao so ausencia de erro)');
RESET ROLE;

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO D: superfície anon de negócio com submissão canônica (1 asserção)
-- ═══════════════════════════════════════════════════════════════════════════
-- Funções de extensão (pgvector vive em public) e trigger functions ficam fora
-- do universo, como na allowlist da Wave A. A quinta RPC é o caminho público
-- sintético e governado de submissão do COPSOQ II-Br SHORT.
-- REAL-PILOT-ACTIVATION: sexta RPC publica, mesmo padrao de autenticacao por
-- token de convite que submit_canonical_response; ver nota espelhada em 10.
-- SCIENTIFIC_REVIEW_LINKS (SRL-1): setima e oitava RPCs publicas — token
-- bearer hash-only para o link de revisao cientifica externa; ver nota
-- espelhada em 10_execute_allowlist.test.sql.
SELECT is(
  (SELECT array_agg(DISTINCT p.proname::text ORDER BY p.proname::text)
     FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace
      AND p.prokind = 'f'
      AND p.prorettype <> 'trigger'::regtype
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
      AND has_function_privilege('anon', p.oid, 'EXECUTE')),
  ARRAY['find_org_by_invite_code','invitation_lookup','scientific_review_lookup',
        'submit_canonical_response','submit_lead','submit_real_pilot_response',
        'submit_response','submit_scientific_review']::text[],
  'superficie anon de negocio contem exatamente as 8 RPCs governadas'
);

-- ═══════════════════════════════════════════════════════════════════════════
-- BLOCO E: storage documents deny-by-default (7 asserções)
-- ═══════════════════════════════════════════════════════════════════════════
SELECT ok(
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'storage.objects'::regclass),
  'RLS esta habilitado em storage.objects (sem policy = negado)'
);

SELECT ok(
  NOT EXISTS (SELECT 1 FROM pg_policies
               WHERE schemaname='storage' AND tablename='objects'
                 AND policyname = 'docs_update_managers'),
  'policy docs_update_managers foi removida (decisao deny-by-default)'
);
SELECT ok(
  NOT EXISTS (SELECT 1 FROM pg_policies
               WHERE schemaname='storage' AND tablename='objects'
                 AND policyname = 'docs_delete_managers'),
  'policy docs_delete_managers foi removida (decisao deny-by-default)'
);
SELECT is(
  (SELECT count(*)::int FROM pg_policies
    WHERE schemaname='storage' AND tablename='objects'
      AND policyname IN ('docs_read_org_members','docs_write_managers')),
  2,
  'policies de SELECT e INSERT do bucket documents permanecem intactas'
);

-- Prova COMPORTAMENTAL: objeto criado no bucket, na pasta da org sintética
-- Aurora, cujo usuário É owner. Mesmo sendo owner, não altera nem apaga.
--
-- Os dois verbos falham de formas DIFERENTES, e o teste reflete isso em vez de
-- assumir simetria:
--   UPDATE — a RLS filtra a linha (sem policy de UPDATE não há linha visível
--            para atualizar). Não levanta erro; afeta 0 linhas.
--   DELETE — além da RLS, o próprio storage do Supabase tem trigger que proíbe
--            deleção direta nas tabelas de storage ("Use the Storage API
--            instead"). Levanta exceção.
INSERT INTO storage.objects (bucket_id, name)
VALUES ('documents',
        '00000000-0000-4000-8000-00005a000001/evidencia-imutavel.pdf');

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-00005a100001","role":"authenticated"}';

UPDATE storage.objects
   SET name = '00000000-0000-4000-8000-00005a000001/sequestrado.pdf'
 WHERE bucket_id = 'documents';

SELECT throws_ok(
  $$DELETE FROM storage.objects WHERE bucket_id = 'documents'$$,
  NULL, NULL,
  'owner autenticado NAO consegue apagar objeto do bucket documents'
);
RESET ROLE;

SELECT is(
  (SELECT count(*)::int FROM storage.objects
    WHERE name = '00000000-0000-4000-8000-00005a000001/sequestrado.pdf'),
  0,
  'owner autenticado NAO consegue alterar objeto do bucket documents'
);
SELECT is(
  (SELECT count(*)::int FROM storage.objects
    WHERE name = '00000000-0000-4000-8000-00005a000001/evidencia-imutavel.pdf'),
  1,
  'o objeto original permanece intacto apos UPDATE e DELETE (evidencia preservada)'
);

-- O caminho legítimo continua aberto: managers leem os objetos da própria org.
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" =
  '{"sub":"00000000-0000-4000-8000-00005a100001","role":"authenticated"}';
SELECT is(
  (SELECT count(*)::int FROM storage.objects WHERE bucket_id = 'documents'),
  1,
  'leitura do objeto pela propria organizacao continua funcionando'
);
RESET ROLE;

SELECT finish();
ROLLBACK;
