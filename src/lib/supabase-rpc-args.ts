import type { Database } from "@/integrations/supabase/types";

type PublicFunctions = Database["public"]["Functions"];
type RpcName = keyof PublicFunctions;
type RpcArgs<F extends RpcName> = PublicFunctions[F]["Args"];

/**
 * `supabase gen types` declares every RPC parameter that has no SQL DEFAULT as
 * non-nullable (e.g. `_notes: string`), even when the function body explicitly
 * accepts SQL NULL (e.g. `_organization_id` for a platform-level document).
 *
 * This widens ONLY the listed parameter names to `| null`. The RPC name, every
 * other parameter and all value types stay checked against the generated
 * `Database` type — unlike the previous `supabase.rpc as unknown as RpcCaller`
 * casts, which erased the RPC name and arguments entirely. The single
 * assertion below is the only place where that generator limitation is bridged.
 */
export function rpcArgsWithNulls<F extends RpcName, K extends keyof RpcArgs<F>>(
  _fn: F,
  _nullable: readonly K[],
  args: Omit<RpcArgs<F>, K> & { [P in K]: RpcArgs<F>[P] | null },
): RpcArgs<F> {
  return args as RpcArgs<F>;
}
