"use client";

import { RedirectToSignIn } from "@clerk/nextjs";
import { AuthLoading, Authenticated, Unauthenticated } from "convex/react";
import Dashboard from "@/components/Dashboard";

export default function AppPage() {
  return (
    <>
      <AuthLoading>
        <main className="container">
          <p className="muted">Loading…</p>
        </main>
      </AuthLoading>
      <Unauthenticated>
        <RedirectToSignIn />
      </Unauthenticated>
      <Authenticated>
        <Dashboard />
      </Authenticated>
    </>
  );
}
