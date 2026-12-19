"use client";
// Stands in for "convex/react-clerk" in end-to-end builds.
import type { ReactNode } from "react";
import { E2EConvexProvider } from "./convex-react";

export function ConvexProviderWithClerk({ children }: { children: ReactNode; client?: unknown; useAuth?: unknown }) {
  return <E2EConvexProvider>{children}</E2EConvexProvider>;
}
