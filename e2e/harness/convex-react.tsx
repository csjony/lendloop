"use client";
/**
 * Stands in for "convex/react" in end-to-end builds (see next.config.ts). Queries and
 * mutations go over HTTP to e2e/harness/backend.ts, which runs the real Convex functions.
 * Queries refetch after every mutation and once a second, which stands in for Convex's
 * live updates across browsers.
 */
import { getFunctionName, type FunctionReference } from "convex/server";
import { ConvexError } from "convex/values";
import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { identitySnapshot, readIdentity, subscribeIdentity } from "./identity";

const BACKEND = process.env.NEXT_PUBLIC_E2E_BACKEND_URL ?? "http://localhost:3210";

let version = 0;
const listeners = new Set<() => void>();
function refresh() {
  version++;
  listeners.forEach((l) => l());
}
function subscribeVersion(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

async function call(kind: "query" | "mutation", name: string, args: unknown) {
  const res = await fetch(`${BACKEND}/call`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind, name, args: args ?? {}, identity: readIdentity() }),
  });
  const body = await res.json();
  if (res.ok) return body.value;
  if ("convexError" in body) throw new ConvexError(body.convexError);
  throw new Error(body.error);
}

/** Starts the once-a-second refresh. Rendered by the stand-in ConvexProviderWithClerk. */
export function E2EConvexProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    const id = setInterval(refresh, 1000);
    return () => clearInterval(id);
  }, []);
  return <>{children}</>;
}

export class ConvexReactClient {
  constructor(readonly url?: string) {}
}

export function useQuery(ref: FunctionReference<"query">, args?: Record<string, unknown> | "skip") {
  const name = getFunctionName(ref);
  const skip = args === "skip";
  const key = `${name}:${JSON.stringify(skip ? null : (args ?? {}))}`;
  const v = useSyncExternalStore(subscribeVersion, () => version, () => 0);
  const identity = useSyncExternalStore(subscribeIdentity, identitySnapshot, () => null);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, v, identity, skip, name]);

  if (skip || !state || state.key !== key) return undefined;
  if (state.error) throw state.error;
  return state.value;
}

export function useMutation(ref: FunctionReference<"mutation">) {
  const name = getFunctionName(ref);
  return useCallback(
    async (args?: Record<string, unknown>) => {
      const value = await call("mutation", name, args);
      refresh();
      return value;
    },
    [name],
  );
}

function useAuthState() {
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const identity = useSyncExternalStore(subscribeIdentity, identitySnapshot, () => null);
  return { isLoading: !hydrated, isAuthenticated: hydrated && identity !== null };
}

export function useConvexAuth() {
  return useAuthState();
}

export function Authenticated({ children }: { children: ReactNode }) {
  const { isLoading, isAuthenticated } = useAuthState();
  return !isLoading && isAuthenticated ? <>{children}</> : null;
}

export function Unauthenticated({ children }: { children: ReactNode }) {
  const { isLoading, isAuthenticated } = useAuthState();
  return !isLoading && !isAuthenticated ? <>{children}</> : null;
}

export function AuthLoading({ children }: { children: ReactNode }) {
  return useAuthState().isLoading ? <>{children}</> : null;
}
