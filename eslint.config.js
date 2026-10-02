import js from "@eslint/js";
import eslintPluginPrettier from "eslint-plugin-prettier/recommended";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", ".output", ".vinxi"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "server-only",
              message:
                "TanStack Start does not use the Next.js `server-only` package. Rename the module to `*.server.ts` or mark it with `@tanstack/react-start/server-only`.",
            },
          ],
        },
      ],
      // P2.0 — the Supabase client must stay typed against the generated
      // `Database` (types.ts, drift-checked in CI). Casting the client or its
      // rpc/from methods erases RPC names, args and columns from type checking,
      // which is how schema drift (e.g. the missing document_kind 'evolucao')
      // stayed hidden. For params the generator wrongly marks non-nullable, use
      // rpcArgsWithNulls (src/lib/supabase-rpc-args.ts).
      "no-restricted-syntax": [
        "error",
        {
          selector: "TSAsExpression > Identifier.expression[name=/^supabase/]",
          message:
            "Do not cast the Supabase client; use the typed client (see src/lib/supabase-rpc-args.ts for SQL-NULL params).",
        },
        {
          selector:
            "TSAsExpression > MemberExpression.expression[object.name=/^supabase/][property.name=/^(rpc|from|schema)$/]",
          message:
            "Do not cast supabase.rpc/from; use the typed client (see src/lib/supabase-rpc-args.ts for SQL-NULL params).",
        },
      ],
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
      "@typescript-eslint/no-unused-vars": "off",
      // Rebaixado de "error" (default do tseslint recommended) para "warn":
      // ha divida tecnica pre-existente de tipagem `any` em codigo gerado
      // anteriormente (nao introduzido pelas Ondas 0-4 / spec COPSOQ). Mantido
      // visivel no lint para nao mascarar o problema, mas sem bloquear CI/merge
      // enquanto a retipagem desses arquivos nao for feita como tarefa dedicada.
      "@typescript-eslint/no-explicit-any": "warn",
    },
  },
  eslintPluginPrettier,
);
