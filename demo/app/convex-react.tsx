// Stands in for "convex/react" and "convex/react-clerk": the same hooks, answered by the worker.
import { getFunctionName, type FunctionReference } from "convex/server";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { call, person, version } from "./backend";

export function useQuery(ref: FunctionReference<"query">, args?: Record<string, unknown> | "skip") {
  const name = getFunctionName(ref);
  const skip = args === "skip";
  const who = person.use();
  const key = `${who}:${name}:${JSON.stringify(skip ? null : (args ?? {}))}`;
  const v = version.use();
  const [state, setState] = useState<{ key: string; value?: unknown; error?: Error }>();
  useEffect(() => {
    if (skip) return;
    let live = true;
    call("query", name, args)
      .then((value) => live && setState({ key, value }))
      .catch((error) => live && setState({ key, error }));
    return () => {
      live = false;
    };
    // `args` is captured through `key`.
  }, [key, v, skip, name]);
  if (skip || !state || state.key !== key) return undefined;
  if (state.error) throw state.error;
  return state.value;
}

export function useMutation(ref: FunctionReference<"mutation">) {
  const name = getFunctionName(ref);
  return useCallback(
    async (args?: Record<string, unknown>) => {
      const value = await call("mutation", name, args);
      version.set(version.get() + 1);
      return value;
    },
    [name],
  );
}

export class ConvexReactClient {
  constructor(readonly url?: string) {}
}
export function ConvexProviderWithClerk({ children }: { children: ReactNode; client?: unknown; useAuth?: unknown }) {
  return <>{children}</>;
}
export function Authenticated({ children }: { children: ReactNode }) {
  return person.use() ? <>{children}</> : null;
}
export function Unauthenticated({ children }: { children: ReactNode }) {
  return person.use() ? null : <>{children}</>;
}
export function AuthLoading() {
  return null;
}
